package handlers

import (
	"crypto/rand"
	"database/sql"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"net/http"
	"net/smtp"
	"strings"

	"golang.org/x/crypto/bcrypt"

	"messenger-potuzhno/internal/config"
	"messenger-potuzhno/pkg/token"
)

type AuthHandler struct {
	DB  *sql.DB
	Cfg *config.Config
}

type registerReq struct {
	Username    string `json:"username"`
	DisplayName string `json:"display_name"`
	Email       string `json:"email"`
	Password    string `json:"password"`
}

type loginReq struct {
	Email    string `json:"email"`
	Password string `json:"password"`
}

type authResp struct {
	UserID      string `json:"user_id"`
	Username    string `json:"username"`
	DisplayName string `json:"display_name"`
	Email       string `json:"email"`
	AccessToken string `json:"access_token"`
	ExpiresIn   int    `json:"expires_in"`
}

func (h *AuthHandler) Register(w http.ResponseWriter, r *http.Request) {
	var req registerReq
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		jsonError(w, "invalid body", http.StatusBadRequest)
		return
	}
	if len(req.Username) < 3 || len(req.Username) > 32 {
		jsonError(w, "username must be 3-32 chars", http.StatusBadRequest)
		return
	}
	if req.Email == "" || !strings.Contains(req.Email, "@") {
		jsonError(w, "valid email required", http.StatusBadRequest)
		return
	}
	if len(req.Password) < 6 {
		jsonError(w, "password must be at least 6 chars", http.StatusBadRequest)
		return
	}

	hash, err := bcrypt.GenerateFromPassword([]byte(req.Password), bcrypt.DefaultCost)
	if err != nil {
		jsonError(w, "server error", http.StatusInternalServerError)
		return
	}

	var userID string
	err = h.DB.QueryRow(
		`INSERT INTO users (username, display_name, email, password_hash) VALUES ($1, $2, $3, $4) RETURNING id`,
		req.Username, req.DisplayName, req.Email, string(hash),
	).Scan(&userID)
	if err != nil {
		if strings.Contains(err.Error(), "unique") {
			jsonError(w, "username or email already taken", http.StatusConflict)
		} else {
			jsonError(w, "db error: "+err.Error(), http.StatusInternalServerError)
		}
		return
	}

	// Generate email verification token
	verifyToken := generateToken(32)
	h.DB.Exec(`INSERT INTO email_tokens (user_id, token) VALUES ($1, $2)`, userID, verifyToken)

	// Send verification email
	go h.sendVerificationEmail(req.Email, req.DisplayName, verifyToken)

	accessToken, _ := token.Generate(userID, h.Cfg.JWTSecret, h.Cfg.TokenTTLMins)

	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusCreated)
	json.NewEncoder(w).Encode(authResp{
		UserID:      userID,
		Username:    req.Username,
		DisplayName: req.DisplayName,
		Email:       req.Email,
		AccessToken: accessToken,
		ExpiresIn:   h.Cfg.TokenTTLMins * 60,
	})
}

func (h *AuthHandler) Login(w http.ResponseWriter, r *http.Request) {
	var req loginReq
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		jsonError(w, "invalid body", http.StatusBadRequest)
		return
	}

	var userID, username, displayName, email, passwordHash string
	err := h.DB.QueryRow(
		`SELECT id, username, display_name, email, COALESCE(password_hash, '') FROM users WHERE email = $1`,
		req.Email,
	).Scan(&userID, &username, &displayName, &email, &passwordHash)
	if err != nil {
		jsonError(w, "invalid email or password", http.StatusUnauthorized)
		return
	}

	if err := bcrypt.CompareHashAndPassword([]byte(passwordHash), []byte(req.Password)); err != nil {
		jsonError(w, "invalid email or password", http.StatusUnauthorized)
		return
	}

	// Update last_seen
	h.DB.Exec(`UPDATE users SET last_seen = now() WHERE id = $1`, userID)

	accessToken, _ := token.Generate(userID, h.Cfg.JWTSecret, h.Cfg.TokenTTLMins)

	http.SetCookie(w, &http.Cookie{
		Name:     "refresh_token",
		Value:    accessToken,
		HttpOnly: true,
		Secure:   false, // set true in production with TLS
		SameSite: http.SameSiteLaxMode,
		Path:     "/",
		MaxAge:   7 * 24 * 3600,
	})

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(authResp{
		UserID:      userID,
		Username:    username,
		DisplayName: displayName,
		Email:       email,
		AccessToken: accessToken,
		ExpiresIn:   h.Cfg.TokenTTLMins * 60,
	})
}

func (h *AuthHandler) VerifyEmail(w http.ResponseWriter, r *http.Request) {
	tkn := r.URL.Query().Get("token")
	if tkn == "" {
		http.Error(w, "missing token", http.StatusBadRequest)
		return
	}

	var userID string
	err := h.DB.QueryRow(
		`UPDATE email_tokens SET used = true WHERE token = $1 AND used = false AND expires_at > now() RETURNING user_id`,
		tkn,
	).Scan(&userID)
	if err != nil {
		http.Error(w, "invalid or expired token", http.StatusBadRequest)
		return
	}

	h.DB.Exec(`UPDATE users SET email_verified = true WHERE id = $1`, userID)

	// Redirect to app
	http.Redirect(w, r, h.Cfg.PublicURL+"/?verified=true", http.StatusFound)
}

func (h *AuthHandler) sendVerificationEmail(to, name, verifyToken string) {
	if h.Cfg.SMTPUser == "" {
		fmt.Printf("[EMAIL] Verification link for %s: %s/api/verify-email?token=%s\n", to, h.Cfg.PublicURL, verifyToken)
		return
	}

	link := fmt.Sprintf("%s/api/verify-email?token=%s", h.Cfg.PublicURL, verifyToken)
	subject := "Messenger Potuzhno — Verify Your Email"
	body := fmt.Sprintf(`<!DOCTYPE html>
<html><body style="font-family:Inter,sans-serif;background:#0a0a12;color:#eee;padding:40px">
<div style="max-width:500px;margin:0 auto;background:rgba(20,20,34,0.9);border-radius:16px;padding:32px;border:1px solid rgba(255,255,255,0.08)">
<h1 style="background:linear-gradient(135deg,#6c5ce7,#a29bfe);-webkit-background-clip:text;-webkit-text-fill-color:transparent;font-size:24px">🚀 Messenger Potuzhno</h1>
<p>Hi %s!</p>
<p>Click the button below to verify your email:</p>
<a href="%s" style="display:inline-block;padding:14px 32px;background:linear-gradient(135deg,#6c5ce7,#a29bfe);color:#fff;text-decoration:none;border-radius:8px;font-weight:600;margin:16px 0">Verify Email</a>
<p style="color:#888;font-size:13px">If you didn't create an account, ignore this email.</p>
</div></body></html>`, name, link)

	msg := fmt.Sprintf("From: %s\r\nTo: %s\r\nSubject: %s\r\nMIME-Version: 1.0\r\nContent-Type: text/html; charset=UTF-8\r\n\r\n%s",
		h.Cfg.SMTPFrom, to, subject, body)

	auth := smtp.PlainAuth("", h.Cfg.SMTPUser, h.Cfg.SMTPPass, h.Cfg.SMTPHost)
	err := smtp.SendMail(h.Cfg.SMTPHost+":"+h.Cfg.SMTPPort, auth, h.Cfg.SMTPFrom, []string{to}, []byte(msg))
	if err != nil {
		fmt.Printf("[EMAIL] Failed to send to %s: %v\n", to, err)
		fmt.Printf("[EMAIL] Verification link: %s\n", link)
	} else {
		fmt.Printf("[EMAIL] Sent verification to %s\n", to)
	}
}

func generateToken(length int) string {
	b := make([]byte, length)
	rand.Read(b)
	return hex.EncodeToString(b)
}

func jsonError(w http.ResponseWriter, msg string, code int) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(code)
	json.NewEncoder(w).Encode(map[string]string{"error": msg})
}

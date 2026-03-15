package handlers

import (
	"database/sql"
	"encoding/json"
	"net/http"

	"messenger-potuzhno/internal/middleware"

	"github.com/gorilla/mux"
)

type UserHandler struct {
	DB *sql.DB
}

// Search users by username
func (h *UserHandler) SearchUsers(w http.ResponseWriter, r *http.Request) {
	query := r.URL.Query().Get("q")
	if len(query) < 2 {
		jsonError(w, "query must be at least 2 chars", http.StatusBadRequest)
		return
	}
	currentUserID := middleware.GetUserID(r)

	rows, err := h.DB.Query(
		`SELECT id, username, display_name, COALESCE(avatar_url,''), email_verified 
		 FROM users WHERE username ILIKE $1 AND id != $2 LIMIT 20`,
		"%"+query+"%", currentUserID,
	)
	if err != nil {
		jsonError(w, "db error", http.StatusInternalServerError)
		return
	}
	defer rows.Close()

	type userResult struct {
		ID            string `json:"id"`
		Username      string `json:"username"`
		DisplayName   string `json:"display_name"`
		AvatarURL     string `json:"avatar_url,omitempty"`
		EmailVerified bool   `json:"email_verified"`
	}
	results := make([]userResult, 0)
	for rows.Next() {
		var u userResult
		rows.Scan(&u.ID, &u.Username, &u.DisplayName, &u.AvatarURL, &u.EmailVerified)
		results = append(results, u)
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(results)
}

// Add contact
func (h *UserHandler) AddContact(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r)
	contactID := mux.Vars(r)["userId"]

	// Check user exists
	var exists bool
	h.DB.QueryRow(`SELECT EXISTS(SELECT 1 FROM users WHERE id=$1)`, contactID).Scan(&exists)
	if !exists {
		jsonError(w, "user not found", http.StatusNotFound)
		return
	}

	// Add contact both ways
	h.DB.Exec(`INSERT INTO contacts (user_id, contact_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`, userID, contactID)
	h.DB.Exec(`INSERT INTO contacts (user_id, contact_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`, contactID, userID)

	// Create or find DM conversation
	var convID string
	err := h.DB.QueryRow(`
		SELECT cm1.conversation_id FROM conversation_members cm1
		JOIN conversation_members cm2 ON cm1.conversation_id = cm2.conversation_id
		JOIN conversations c ON c.id = cm1.conversation_id
		WHERE cm1.user_id = $1 AND cm2.user_id = $2 AND c.is_group = false
		LIMIT 1
	`, userID, contactID).Scan(&convID)

	if err != nil {
		// Create new conversation
		h.DB.QueryRow(`INSERT INTO conversations (is_group) VALUES (false) RETURNING id`).Scan(&convID)
		h.DB.Exec(`INSERT INTO conversation_members (conversation_id, user_id) VALUES ($1, $2)`, convID, userID)
		h.DB.Exec(`INSERT INTO conversation_members (conversation_id, user_id) VALUES ($1, $2)`, convID, contactID)
	}

	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusCreated)
	json.NewEncoder(w).Encode(map[string]string{"conversation_id": convID})
}

// Get contacts
func (h *UserHandler) GetContacts(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r)

	rows, err := h.DB.Query(`
		SELECT u.id, u.username, u.display_name, COALESCE(u.avatar_url,''), u.last_seen
		FROM contacts c JOIN users u ON u.id = c.contact_id
		WHERE c.user_id = $1 ORDER BY u.display_name
	`, userID)
	if err != nil {
		jsonError(w, "db error", http.StatusInternalServerError)
		return
	}
	defer rows.Close()

	type contactResp struct {
		ID          string  `json:"id"`
		Username    string  `json:"username"`
		DisplayName string  `json:"display_name"`
		AvatarURL   string  `json:"avatar_url,omitempty"`
		LastSeen    *string `json:"last_seen,omitempty"`
	}
	contacts := make([]contactResp, 0)
	for rows.Next() {
		var c contactResp
		var ls sql.NullString
		rows.Scan(&c.ID, &c.Username, &c.DisplayName, &c.AvatarURL, &ls)
		if ls.Valid {
			c.LastSeen = &ls.String
		}
		contacts = append(contacts, c)
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(contacts)
}

// Get user's conversations
func (h *UserHandler) GetConversations(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r)

	rows, err := h.DB.Query(`
		SELECT c.id, COALESCE(c.title,''), c.is_group, c.created_at
		FROM conversations c
		JOIN conversation_members cm ON cm.conversation_id = c.id
		WHERE cm.user_id = $1
		ORDER BY c.created_at DESC
	`, userID)
	if err != nil {
		jsonError(w, "db error", http.StatusInternalServerError)
		return
	}
	defer rows.Close()

	type convResp struct {
		ID      string `json:"id"`
		Title   string `json:"title"`
		IsGroup bool   `json:"is_group"`
		// For DMs: include the other user info
		Peer    *struct {
			ID          string `json:"id"`
			Username    string `json:"username"`
			DisplayName string `json:"display_name"`
		} `json:"peer,omitempty"`
	}
	convs := make([]convResp, 0)
	for rows.Next() {
		var cv convResp
		var created string
		rows.Scan(&cv.ID, &cv.Title, &cv.IsGroup, &created)

		// For DMs, get peer info
		if !cv.IsGroup {
			var peerID, peerUsername, peerDisplay string
			h.DB.QueryRow(`
				SELECT u.id, u.username, u.display_name FROM conversation_members cm
				JOIN users u ON u.id = cm.user_id
				WHERE cm.conversation_id = $1 AND cm.user_id != $2 LIMIT 1
			`, cv.ID, userID).Scan(&peerID, &peerUsername, &peerDisplay)
			if peerID != "" {
				cv.Peer = &struct {
					ID          string `json:"id"`
					Username    string `json:"username"`
					DisplayName string `json:"display_name"`
				}{peerID, peerUsername, peerDisplay}
				cv.Title = peerDisplay
			}
		}
		convs = append(convs, cv)
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(convs)
}

// Get current user profile
func (h *UserHandler) GetProfile(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r)

	type profile struct {
		ID            string `json:"id"`
		Username      string `json:"username"`
		DisplayName   string `json:"display_name"`
		Email         string `json:"email"`
		EmailVerified bool   `json:"email_verified"`
		AvatarURL     string `json:"avatar_url"`
	}
	var p profile
	err := h.DB.QueryRow(
		`SELECT id, username, display_name, COALESCE(email,''), email_verified, COALESCE(avatar_url,'') FROM users WHERE id=$1`, userID,
	).Scan(&p.ID, &p.Username, &p.DisplayName, &p.Email, &p.EmailVerified, &p.AvatarURL)
	if err != nil {
		jsonError(w, "user not found", http.StatusNotFound)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(p)
}

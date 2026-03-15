package main

import (
	"database/sql"
	"log"
	"net/http"
	"os"
	"os/signal"
	"syscall"

	"messenger-potuzhno/internal/config"
	"messenger-potuzhno/internal/handlers"
	"messenger-potuzhno/internal/middleware"
	"messenger-potuzhno/internal/ws"
	"messenger-potuzhno/pkg/token"

	"github.com/gorilla/mux"
	_ "github.com/lib/pq"
)

func main() {
	cfg := config.Load()

	db, err := sql.Open("postgres", cfg.DatabaseURL)
	if err != nil {
		log.Fatalf("DB connection failed: %v", err)
	}
	defer db.Close()
	if err := db.Ping(); err != nil {
		log.Fatalf("DB ping failed: %v", err)
	}
	log.Println("✓ Connected to PostgreSQL")

	// Create upload dir
	os.MkdirAll(cfg.UploadDir, 0755)

	hub := ws.NewHub()
	go hub.Run()

	// Handlers
	authH := &handlers.AuthHandler{DB: db, Cfg: cfg}
	userH := &handlers.UserHandler{DB: db}
	deviceH := &handlers.DeviceHandler{DB: db}
	msgH := &handlers.MessageHandler{DB: db}
	fileH := &handlers.FileHandler{DB: db, Cfg: cfg}

	r := mux.NewRouter()
	r.Use(middleware.SecureHeaders)
	r.Use(middleware.CORS(cfg.CORSOrigins))

	// Public routes
	r.HandleFunc("/api/register", authH.Register).Methods("POST", "OPTIONS")
	r.HandleFunc("/api/login", authH.Login).Methods("POST", "OPTIONS")
	r.HandleFunc("/api/verify-email", authH.VerifyEmail).Methods("GET")

	// Static file serving (uploads)
	r.PathPrefix("/api/files/").HandlerFunc(fileH.Download).Methods("GET")

	// Protected routes
	p := r.PathPrefix("/api").Subrouter()
	p.Use(middleware.Auth(cfg.JWTSecret))

	// Profile
	p.HandleFunc("/me", userH.GetProfile).Methods("GET")

	// Users & Contacts
	p.HandleFunc("/users/search", userH.SearchUsers).Methods("GET")
	p.HandleFunc("/users/{userId}/contact", userH.AddContact).Methods("POST")
	p.HandleFunc("/contacts", userH.GetContacts).Methods("GET")
	p.HandleFunc("/conversations", userH.GetConversations).Methods("GET")

	// Devices
	p.HandleFunc("/devices", deviceH.RegisterDevice).Methods("POST")
	p.HandleFunc("/users/{userId}/keys", deviceH.GetUserKeys).Methods("GET")

	// Messages
	p.HandleFunc("/messages", msgH.SendMessage).Methods("POST")
	p.HandleFunc("/conversations/{conversationId}/messages", msgH.GetMessages).Methods("GET")

	// File upload
	p.HandleFunc("/upload", fileH.Upload).Methods("POST")

	// WebSocket
	r.HandleFunc("/ws", func(w http.ResponseWriter, r *http.Request) {
		tokenStr := r.URL.Query().Get("token")
		if tokenStr == "" {
			http.Error(w, "missing token", http.StatusUnauthorized)
			return
		}
		claims, err := token.Validate(tokenStr, cfg.JWTSecret)
		if err != nil {
			http.Error(w, "invalid token", http.StatusUnauthorized)
			return
		}
		hub.HandleWS(w, r, claims.UserID)
	})

	srv := &http.Server{Addr: cfg.ListenAddr, Handler: r}
	go func() {
		log.Printf("🚀 Messenger Potuzhno listening on %s", cfg.ListenAddr)
		if err := srv.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			log.Fatalf("Server error: %v", err)
		}
	}()

	quit := make(chan os.Signal, 1)
	signal.Notify(quit, syscall.SIGINT, syscall.SIGTERM)
	<-quit
	log.Println("Shutting down server...")
	srv.Close()
}

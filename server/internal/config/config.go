package config

import "os"

type Config struct {
	ListenAddr   string
	DatabaseURL  string
	JWTSecret    string
	CORSOrigins  string
	TokenTTLMins int
	// SMTP for email verification
	SMTPHost     string
	SMTPPort     string
	SMTPUser     string
	SMTPPass     string
	SMTPFrom     string
	// Public URL for email links
	PublicURL    string
	// File uploads
	UploadDir    string
	MaxFileSize  int64 // bytes
}

func Load() *Config {
	return &Config{
		ListenAddr:   getEnv("LISTEN_ADDR", ":8080"),
		DatabaseURL:  getEnv("DATABASE_URL", "postgres://postgres:postgres@localhost:5432/messenger_potuzhno?sslmode=disable"),
		JWTSecret:    getEnv("JWT_SECRET", "change-me-in-production"),
		CORSOrigins:  getEnv("CORS_ORIGINS", "*"),
		TokenTTLMins: 60,
		SMTPHost:     getEnv("SMTP_HOST", "smtp.gmail.com"),
		SMTPPort:     getEnv("SMTP_PORT", "587"),
		SMTPUser:     getEnv("SMTP_USER", ""),  // TODO: set your email
		SMTPPass:     getEnv("SMTP_PASS", ""),  // TODO: set app password
		SMTPFrom:     getEnv("SMTP_FROM", ""),  // TODO: set sender email
		PublicURL:    getEnv("PUBLIC_URL", "http://localhost:5173"),
		UploadDir:    getEnv("UPLOAD_DIR", "./uploads"),
		MaxFileSize:  50 * 1024 * 1024, // 50MB
	}
}

func getEnv(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}

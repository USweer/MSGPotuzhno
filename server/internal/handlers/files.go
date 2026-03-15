package handlers

import (
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strings"

	"messenger-potuzhno/internal/config"
	"messenger-potuzhno/internal/middleware"

	"database/sql"
)

type FileHandler struct {
	DB  *sql.DB
	Cfg *config.Config
}

func (h *FileHandler) Upload(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r)

	r.Body = http.MaxBytesReader(w, r.Body, h.Cfg.MaxFileSize)
	if err := r.ParseMultipartForm(h.Cfg.MaxFileSize); err != nil {
		jsonError(w, "file too large (max 50MB)", http.StatusBadRequest)
		return
	}

	file, header, err := r.FormFile("file")
	if err != nil {
		jsonError(w, "no file provided", http.StatusBadRequest)
		return
	}
	defer file.Close()

	// Create upload dir
	os.MkdirAll(h.Cfg.UploadDir, 0755)

	// Generate unique filename
	ext := filepath.Ext(header.Filename)
	storageName := generateToken(16) + ext
	storagePath := filepath.Join(h.Cfg.UploadDir, storageName)

	dst, err := os.Create(storagePath)
	if err != nil {
		jsonError(w, "storage error", http.StatusInternalServerError)
		return
	}
	defer dst.Close()

	written, err := io.Copy(dst, file)
	if err != nil {
		jsonError(w, "write error", http.StatusInternalServerError)
		return
	}

	// Detect mime type
	mime := header.Header.Get("Content-Type")
	if mime == "" {
		mime = "application/octet-stream"
	}

	var fileID string
	err = h.DB.QueryRow(
		`INSERT INTO files (user_id, file_name, file_size, mime_type, storage_path) VALUES ($1,$2,$3,$4,$5) RETURNING id`,
		userID, header.Filename, written, mime, storagePath,
	).Scan(&fileID)
	if err != nil {
		jsonError(w, "db error", http.StatusInternalServerError)
		return
	}

	url := fmt.Sprintf("/api/files/%s/%s", fileID, header.Filename)

	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusCreated)
	json.NewEncoder(w).Encode(map[string]interface{}{
		"id":        fileID,
		"file_name": header.Filename,
		"file_size": written,
		"mime_type": mime,
		"url":       url,
	})
}

func (h *FileHandler) Download(w http.ResponseWriter, r *http.Request) {
	parts := strings.Split(r.URL.Path, "/")
	if len(parts) < 4 {
		http.NotFound(w, r)
		return
	}
	fileID := parts[3]

	var storagePath, fileName, mimeType string
	err := h.DB.QueryRow(
		`SELECT storage_path, file_name, COALESCE(mime_type,'application/octet-stream') FROM files WHERE id=$1`, fileID,
	).Scan(&storagePath, &fileName, &mimeType)
	if err != nil {
		http.NotFound(w, r)
		return
	}

	w.Header().Set("Content-Type", mimeType)
	w.Header().Set("Content-Disposition", fmt.Sprintf(`inline; filename="%s"`, fileName))
	http.ServeFile(w, r, storagePath)
}

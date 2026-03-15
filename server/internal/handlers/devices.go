package handlers

import (
	"database/sql"
	"encoding/json"
	"net/http"

	"messenger-potuzhno/internal/middleware"
	"messenger-potuzhno/internal/models"

	"github.com/gorilla/mux"
)

type DeviceHandler struct {
	DB *sql.DB
}

type registerDeviceReq struct {
	DeviceName string `json:"device_name"`
	PublicKey  string `json:"public_key"`
}

func (h *DeviceHandler) RegisterDevice(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r)
	var req registerDeviceReq
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, `{"error":"invalid body"}`, http.StatusBadRequest)
		return
	}
	if req.PublicKey == "" {
		http.Error(w, `{"error":"public_key required"}`, http.StatusBadRequest)
		return
	}

	var dev models.Device
	err := h.DB.QueryRow(
		`INSERT INTO devices (user_id, device_name, public_key) VALUES ($1, $2, $3) RETURNING id, created_at`,
		userID, req.DeviceName, req.PublicKey,
	).Scan(&dev.ID, &dev.CreatedAt)
	if err != nil {
		http.Error(w, `{"error":"db error"}`, http.StatusInternalServerError)
		return
	}
	dev.UserID = userID
	dev.DeviceName = req.DeviceName
	dev.PublicKey = req.PublicKey

	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusCreated)
	json.NewEncoder(w).Encode(dev)
}

func (h *DeviceHandler) GetUserKeys(w http.ResponseWriter, r *http.Request) {
	targetUserID := mux.Vars(r)["userId"]

	rows, err := h.DB.Query(
		`SELECT id, public_key FROM devices WHERE user_id = $1`, targetUserID,
	)
	if err != nil {
		http.Error(w, `{"error":"db error"}`, http.StatusInternalServerError)
		return
	}
	defer rows.Close()

	type keyResp struct {
		DeviceID  string `json:"device_id"`
		PublicKey string `json:"public_key"`
	}
	keys := make([]keyResp, 0)
	for rows.Next() {
		var k keyResp
		if err := rows.Scan(&k.DeviceID, &k.PublicKey); err != nil {
			continue
		}
		keys = append(keys, k)
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(keys)
}

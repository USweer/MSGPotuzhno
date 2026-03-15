package handlers

import (
	"database/sql"
	"encoding/json"
	"net/http"

	"messenger-potuzhno/internal/middleware"
	"messenger-potuzhno/internal/models"

	"github.com/gorilla/mux"
)

type MessageHandler struct {
	DB *sql.DB
}

type sendMsgReq struct {
	ConversationID string `json:"conversation_id"`
	Ciphertext     string `json:"ciphertext"`
	IV             string `json:"iv"`
	SenderDeviceID string `json:"sender_device_id"`
}

func (h *MessageHandler) SendMessage(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r)
	var req sendMsgReq
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, `{"error":"invalid body"}`, http.StatusBadRequest)
		return
	}
	if req.Ciphertext == "" || req.IV == "" {
		http.Error(w, `{"error":"ciphertext and iv required"}`, http.StatusBadRequest)
		return
	}

	// Verify sender is a member of the conversation
	var exists bool
	h.DB.QueryRow(
		`SELECT EXISTS(SELECT 1 FROM conversation_members WHERE conversation_id=$1 AND user_id=$2)`,
		req.ConversationID, userID,
	).Scan(&exists)
	if !exists {
		http.Error(w, `{"error":"not a member"}`, http.StatusForbidden)
		return
	}

	var msg models.Message
	err := h.DB.QueryRow(
		`INSERT INTO messages (conversation_id, sender_id, sender_device_id, ciphertext, iv)
		 VALUES ($1, $2, $3, $4, $5) RETURNING id, created_at`,
		req.ConversationID, userID, req.SenderDeviceID, req.Ciphertext, req.IV,
	).Scan(&msg.ID, &msg.CreatedAt)
	if err != nil {
		http.Error(w, `{"error":"db error"}`, http.StatusInternalServerError)
		return
	}
	msg.ConversationID = req.ConversationID
	msg.SenderID = userID
	msg.Ciphertext = req.Ciphertext
	msg.IV = req.IV

	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusCreated)
	json.NewEncoder(w).Encode(msg)
}

func (h *MessageHandler) GetMessages(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r)
	convID := mux.Vars(r)["conversationId"]

	// Verify membership
	var exists bool
	h.DB.QueryRow(
		`SELECT EXISTS(SELECT 1 FROM conversation_members WHERE conversation_id=$1 AND user_id=$2)`,
		convID, userID,
	).Scan(&exists)
	if !exists {
		http.Error(w, `{"error":"not a member"}`, http.StatusForbidden)
		return
	}

	rows, err := h.DB.Query(
		`SELECT id, conversation_id, sender_id, COALESCE(sender_device_id::text,''), ciphertext, iv, created_at
		 FROM messages WHERE conversation_id = $1
		 ORDER BY created_at DESC LIMIT 50`, convID,
	)
	if err != nil {
		http.Error(w, `{"error":"db error"}`, http.StatusInternalServerError)
		return
	}
	defer rows.Close()

	msgs := make([]models.Message, 0)
	for rows.Next() {
		var m models.Message
		if err := rows.Scan(&m.ID, &m.ConversationID, &m.SenderID, &m.SenderDeviceID, &m.Ciphertext, &m.IV, &m.CreatedAt); err != nil {
			continue
		}
		msgs = append(msgs, m)
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(msgs)
}

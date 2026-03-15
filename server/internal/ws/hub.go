package ws

import (
	"encoding/json"
	"log"
	"net/http"
	"sync"

	"github.com/gorilla/websocket"
)

var upgrader = websocket.Upgrader{
	ReadBufferSize:  1024,
	WriteBufferSize: 1024,
	CheckOrigin: func(r *http.Request) bool {
		// TODO: restrict origins in production
		return true
	},
}

// Client represents a single WebSocket connection
type Client struct {
	UserID string
	Conn   *websocket.Conn
	Send   chan []byte
}

// Hub manages all connected clients and message broadcasting
type Hub struct {
	mu         sync.RWMutex
	clients    map[string]map[*Client]bool // userID -> set of clients
	register   chan *Client
	unregister chan *Client
	broadcast  chan BroadcastMsg
}

type BroadcastMsg struct {
	TargetUserIDs []string
	Data          []byte
}

func NewHub() *Hub {
	return &Hub{
		clients:    make(map[string]map[*Client]bool),
		register:   make(chan *Client),
		unregister: make(chan *Client),
		broadcast:  make(chan BroadcastMsg, 256),
	}
}

func (h *Hub) Run() {
	for {
		select {
		case client := <-h.register:
			h.mu.Lock()
			if h.clients[client.UserID] == nil {
				h.clients[client.UserID] = make(map[*Client]bool)
			}
			h.clients[client.UserID][client] = true
			h.mu.Unlock()
			log.Printf("[ws] user %s connected (%d devices)", client.UserID, len(h.clients[client.UserID]))

		case client := <-h.unregister:
			h.mu.Lock()
			if conns, ok := h.clients[client.UserID]; ok {
				delete(conns, client)
				if len(conns) == 0 {
					delete(h.clients, client.UserID)
				}
			}
			close(client.Send)
			h.mu.Unlock()
			log.Printf("[ws] user %s disconnected", client.UserID)

		case msg := <-h.broadcast:
			h.mu.RLock()
			for _, uid := range msg.TargetUserIDs {
				if conns, ok := h.clients[uid]; ok {
					for client := range conns {
						select {
						case client.Send <- msg.Data:
						default:
							close(client.Send)
							delete(conns, client)
						}
					}
				}
			}
			h.mu.RUnlock()
		}
	}
}

// Broadcast sends data to specified users
func (h *Hub) Broadcast(targetUserIDs []string, data interface{}) {
	bytes, err := json.Marshal(data)
	if err != nil {
		return
	}
	h.broadcast <- BroadcastMsg{
		TargetUserIDs: targetUserIDs,
		Data:          bytes,
	}
}

// HandleWS upgrades HTTP to WebSocket and manages the client lifecycle
func (h *Hub) HandleWS(w http.ResponseWriter, r *http.Request, userID string) {
	conn, err := upgrader.Upgrade(w, r, nil)
	if err != nil {
		log.Printf("[ws] upgrade error: %v", err)
		return
	}

	client := &Client{
		UserID: userID,
		Conn:   conn,
		Send:   make(chan []byte, 256),
	}

	h.register <- client

	go h.writePump(client)
	go h.readPump(client)
}

func (h *Hub) readPump(c *Client) {
	defer func() {
		h.unregister <- c
		c.Conn.Close()
	}()

	c.Conn.SetReadLimit(64 * 1024) // 64KB max message

	for {
		_, msg, err := c.Conn.ReadMessage()
		if err != nil {
			break
		}

		// Parse and relay encrypted message
		var envelope struct {
			Type          string   `json:"type"`
			TargetUserIDs []string `json:"target_user_ids"`
			Payload       json.RawMessage `json:"payload"`
		}
		if err := json.Unmarshal(msg, &envelope); err != nil {
			continue
		}

		// Relay the encrypted payload to target users
		relay, _ := json.Marshal(map[string]interface{}{
			"type":      envelope.Type,
			"sender_id": c.UserID,
			"payload":   envelope.Payload,
		})
		h.broadcast <- BroadcastMsg{
			TargetUserIDs: envelope.TargetUserIDs,
			Data:          relay,
		}
	}
}

func (h *Hub) writePump(c *Client) {
	defer c.Conn.Close()
	for msg := range c.Send {
		if err := c.Conn.WriteMessage(websocket.TextMessage, msg); err != nil {
			break
		}
	}
}

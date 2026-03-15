// API client — v2 with email auth, user search, contacts, conversations, file upload

const API_BASE = '/api';
let authToken = '';

export function setToken(token: string) { authToken = token; }
export function getToken() { return authToken; }

async function request(path: string, options: RequestInit = {}): Promise<any> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json', ...options.headers as any };
  if (authToken) headers['Authorization'] = `Bearer ${authToken}`;
  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  if (!res.ok) {
    const body = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(body.error || `HTTP ${res.status}`);
  }
  return res.json();
}

// Auth
export function register(username: string, displayName: string, email: string, password: string) {
  return request('/register', { method: 'POST', body: JSON.stringify({ username, display_name: displayName, email, password }) });
}

export function login(email: string, password: string) {
  return request('/login', { method: 'POST', body: JSON.stringify({ email, password }) });
}

// Profile
export function getProfile() { return request('/me'); }

// Users
export function searchUsers(query: string) { return request(`/users/search?q=${encodeURIComponent(query)}`); }

export function addContact(userId: string) { return request(`/users/${userId}/contact`, { method: 'POST' }); }

export function getContacts() { return request('/contacts'); }

// Conversations
export function getConversations() { return request('/conversations'); }

// Devices
export function registerDevice(name: string, publicKey: string) {
  return request('/devices', { method: 'POST', body: JSON.stringify({ device_name: name, public_key: publicKey }) });
}

export function getUserKeys(userId: string) { return request(`/users/${userId}/keys`); }

// Messages
export function sendMessage(conversationId: string, ciphertext: string, iv: string, msgType = 'text', fileUrl = '', fileName = '', fileSize = 0) {
  return request('/messages', { method: 'POST', body: JSON.stringify({ conversation_id: conversationId, ciphertext, iv, msg_type: msgType, file_url: fileUrl, file_name: fileName, file_size: fileSize }) });
}

export function getMessages(conversationId: string) { return request(`/conversations/${conversationId}/messages`); }

// File upload
export async function uploadFile(file: File): Promise<{ id: string; url: string; file_name: string; file_size: number; mime_type: string }> {
  const form = new FormData();
  form.append('file', file);
  const headers: Record<string, string> = {};
  if (authToken) headers['Authorization'] = `Bearer ${authToken}`;
  const res = await fetch(`${API_BASE}/upload`, { method: 'POST', headers, body: form });
  if (!res.ok) throw new Error('Upload failed');
  return res.json();
}

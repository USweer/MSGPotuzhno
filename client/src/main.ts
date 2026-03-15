// Messenger Potuzhno — Main Entry Point v2
import './styles.css';
import { generateKeyPair, exportPublicKey, importPublicKey, deriveSharedKey, encrypt, decrypt } from './crypto';
import { saveKeyPair, loadKeyPair } from './store';
import { WsClient } from './websocket';
import * as api from './api';
import { ChatUI } from './ui';
import { initTheme } from './theme';
import { t, getLang, type Lang } from './i18n';
import type { Theme } from './theme';

let currentUserId = '';
let wsClient: WsClient | null = null;
let sharedKeys = new Map<string, CryptoKey>();
let myKeyPair: CryptoKeyPair | null = null;
let currentConvId = '';
let currentDisplayName = '';

const app = document.getElementById('app')!;
const ui = new ChatUI(app, {
  onSend: handleSendMessage,
  onChatSelect: handleChatSelect,
  onRegister: handleRegister,
  onLogin: handleLogin,
  onSearchUser: handleSearchUser,
  onAddContact: handleAddContact,
  onFileUpload: handleFileUpload,
  onCallStart: handleCallStart,
  onCallEnd: handleCallEnd,
  onCallAccept: handleCallAccept,
  onCallDecline: handleCallDecline,
  onLogout: handleLogout,
  onLangChange: handleLangChange,
  onThemeChange: handleThemeChange,
});

// ===== INIT =====
async function init() {
  initTheme();

  const stored = await loadKeyPair();
  if (stored) {
    myKeyPair = { publicKey: stored.publicKey, privateKey: stored.privateKey };
    console.log('✓ Loaded key pair from IndexedDB');
  }

  const savedToken = sessionStorage.getItem('accessToken');
  const savedUserId = sessionStorage.getItem('userId');
  const savedName = sessionStorage.getItem('displayName');
  if (savedToken && savedUserId && savedName) {
    api.setToken(savedToken);
    currentUserId = savedUserId;
    currentDisplayName = savedName;
    enterChat(savedName);
    return;
  }

  // Check URL for email verification
  const params = new URLSearchParams(location.search);
  if (params.get('verified') === 'true') {
    history.replaceState({}, '', '/');
  }

  ui.renderAuth();
}

// ===== AUTH =====
async function handleRegister(username: string, displayName: string, email: string, password: string) {
  if (!myKeyPair) {
    myKeyPair = await generateKeyPair();
    await saveKeyPair(myKeyPair);
    console.log('✓ Generated new ECDH key pair');
  }

  try {
    const res = await api.register(username, displayName, email, password);
    api.setToken(res.access_token);
    currentUserId = res.user_id;
    currentDisplayName = res.display_name || displayName;

    const pubKeyB64 = await exportPublicKey(myKeyPair.publicKey);
    try { await api.registerDevice(navigator.userAgent.slice(0, 64), pubKeyB64); } catch {}

    sessionStorage.setItem('accessToken', res.access_token);
    sessionStorage.setItem('userId', res.user_id);
    sessionStorage.setItem('displayName', currentDisplayName);

    ui.showEmailSent();
    setTimeout(() => enterChat(currentDisplayName), 1500);
  } catch (err: any) {
    ui.showAuthError(err.message || 'Registration failed');
  }
}

async function handleLogin(email: string, password: string) {
  if (!myKeyPair) {
    myKeyPair = await generateKeyPair();
    await saveKeyPair(myKeyPair);
  }

  try {
    const res = await api.login(email, password);
    api.setToken(res.access_token);
    currentUserId = res.user_id;
    currentDisplayName = res.display_name || res.username;

    sessionStorage.setItem('accessToken', res.access_token);
    sessionStorage.setItem('userId', res.user_id);
    sessionStorage.setItem('displayName', currentDisplayName);

    enterChat(currentDisplayName);
  } catch (err: any) {
    ui.showAuthError(err.message || 'Login failed');
  }
}

// ===== CHAT =====
function enterChat(displayName: string) {
  ui.renderChat(displayName);
  loadConversations();
  connectWebSocket();
}

async function loadConversations() {
  try {
    const convs = await api.getConversations();
    const chatList = (convs || []).map((c: any) => ({
      id: c.id,
      name: c.peer?.display_name || c.title || 'Chat',
      lastMessage: t('chat.encrypted'),
      time: '',
      active: c.id === currentConvId,
      online: true,
      unread: 0,
    }));
    ui.updateChatList(chatList);
  } catch {
    ui.updateChatList([]);
  }
}

function connectWebSocket() {
  const token = sessionStorage.getItem('accessToken');
  if (!token) return;

  const protocol = location.protocol === 'https:' ? 'wss' : 'ws';
  const host = location.host;
  wsClient = new WsClient(`${protocol}://${host}/ws?token=${token}`);

  wsClient.on('connected', () => ui.showConnectionStatus(true));
  wsClient.on('disconnected', () => ui.showConnectionStatus(false));

  wsClient.on('message', async (msg: any) => {
    const payload = msg.payload;
    let text = '[encrypted]';
    try {
      const key = sharedKeys.get(msg.sender_id);
      if (key) text = await decrypt(key, { ciphertext: payload.ciphertext, iv: payload.iv });
    } catch { text = '[decryption error]'; }

    ui.addMessage({
      id: payload.id || Date.now().toString(),
      text, senderName: msg.sender_id, isMine: false,
      time: new Date().toLocaleTimeString(getLang(), { hour: '2-digit', minute: '2-digit' }),
      type: payload.msg_type || 'text',
      fileUrl: payload.file_url, fileName: payload.file_name,
    });
  });

  wsClient.on('call_offer', (data: any) => {
    ui.showCallUI(data.from_name || 'Unknown', data.call_type || 'voice', true);
  });

  wsClient.connect();
}

async function handleSendMessage(text: string) {
  ui.addMessage({
    id: Date.now().toString(), text, senderName: 'Me', isMine: true,
    time: new Date().toLocaleTimeString(getLang(), { hour: '2-digit', minute: '2-digit' }),
  });

  if (wsClient && currentConvId) {
    wsClient.send('message', [], { text, conversation_id: currentConvId });
  }
}

async function handleChatSelect(chatId: string) {
  currentConvId = chatId;
  ui.clearMessages();
  loadConversations();

  try {
    const msgs = await api.getMessages(chatId);
    for (const m of (msgs || [])) {
      ui.addMessage({
        id: m.id, text: m.ciphertext, senderName: m.sender_id,
        isMine: m.sender_id === currentUserId,
        time: new Date(m.created_at).toLocaleTimeString(getLang(), { hour: '2-digit', minute: '2-digit' }),
        type: m.msg_type, fileUrl: m.file_url, fileName: m.file_name,
      });
    }
  } catch {}
}

// ===== USER SEARCH =====
async function handleSearchUser(query: string) {
  try {
    const users = await api.searchUsers(query);
    ui.updateSearchResults(users || []);
  } catch {
    ui.updateSearchResults([]);
  }
}

async function handleAddContact(userId: string) {
  try {
    await api.addContact(userId);
    loadConversations();
  } catch {}
}

// ===== FILE UPLOAD =====
async function handleFileUpload(file: File) {
  try {
    const res = await api.uploadFile(file);
    const isImage = res.mime_type.startsWith('image/');
    ui.addMessage({
      id: Date.now().toString(),
      text: isImage ? '' : file.name,
      senderName: 'Me', isMine: true,
      time: new Date().toLocaleTimeString(getLang(), { hour: '2-digit', minute: '2-digit' }),
      type: isImage ? 'image' : 'file',
      fileUrl: res.url, fileName: res.file_name,
    });
  } catch {
    alert('Upload failed');
  }
}

// ===== CALLS =====
let peerConnection: RTCPeerConnection | null = null;
let localStream: MediaStream | null = null;

async function handleCallStart(type: 'voice' | 'video') {
  if (!currentConvId) return;
  ui.showCallUI('', type, false);

  try {
    localStream = await navigator.mediaDevices.getUserMedia({
      audio: true,
      video: type === 'video'
    });

    peerConnection = new RTCPeerConnection({
      iceServers: [{ urls: 'stun:stun.l.google.com:19302' }]
    });

    localStream.getTracks().forEach(track => peerConnection!.addTrack(track, localStream!));

    peerConnection.ontrack = (event) => {
      const remoteVideo = document.getElementById('remote-video') as HTMLVideoElement;
      if (remoteVideo) remoteVideo.srcObject = event.streams[0];
    };

    if (type === 'video') {
      const localVideo = document.getElementById('local-video') as HTMLVideoElement;
      if (localVideo) localVideo.srcObject = localStream;
    }

    const offer = await peerConnection.createOffer();
    await peerConnection.setLocalDescription(offer);

    if (wsClient) {
      wsClient.send('call_offer', [], {
        conversation_id: currentConvId,
        call_type: type,
        sdp: offer.sdp,
      });
    }

    ui.updateCallStatus(t('call.outgoing'));
  } catch (err) {
    console.error('Call failed:', err);
    ui.hideCallUI();
  }
}

function handleCallEnd() {
  localStream?.getTracks().forEach(t => t.stop());
  peerConnection?.close();
  peerConnection = null;
  localStream = null;
  ui.hideCallUI();
  if (wsClient) wsClient.send('call_end', [], { conversation_id: currentConvId });
}

function handleCallAccept() {
  ui.updateCallStatus('Connected');
}

function handleCallDecline() {
  handleCallEnd();
}

// ===== SETTINGS =====
function handleLogout() {
  sessionStorage.clear();
  api.setToken('');
  wsClient?.close();
  ui.renderAuth();
}

function handleLangChange(_lang: Lang) {
  const name = sessionStorage.getItem('displayName') || '';
  enterChat(name);
}

function handleThemeChange(_theme: Theme) {
  // Theme is applied immediately by theme.ts
}

// ===== START =====
init();

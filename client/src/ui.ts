// Chat UI — Full-featured with settings, emoji picker, file upload, search, calls

import { t, getLang, setLang, LANGUAGES, type Lang } from './i18n';
import { getTheme, setTheme, type Theme } from './theme';
import { createEmojiPicker } from './emoji';

export interface ChatMessage {
  id: string;
  text: string;
  senderName: string;
  isMine: boolean;
  time: string;
  type?: 'text' | 'file' | 'image';
  fileUrl?: string;
  fileName?: string;
}

export interface ChatListItem {
  id: string;
  name: string;
  lastMessage: string;
  time: string;
  active: boolean;
  online?: boolean;
  unread?: number;
}

export type UIEvents = {
  onSend: (text: string) => void;
  onChatSelect: (chatId: string) => void;
  onRegister: (username: string, displayName: string, email: string, password: string) => void;
  onLogin: (email: string, password: string) => void;
  onSearchUser: (query: string) => void;
  onAddContact: (userId: string) => void;
  onFileUpload: (file: File) => void;
  onCallStart: (type: 'voice' | 'video') => void;
  onCallEnd: () => void;
  onCallAccept: () => void;
  onCallDecline: () => void;
  onLogout: () => void;
  onLangChange: (lang: Lang) => void;
  onThemeChange: (theme: Theme) => void;
};

export class ChatUI {
  private container: HTMLElement;
  private events: UIEvents;
  private messagesEl: HTMLElement | null = null;
  private emojiPicker: HTMLElement | null = null;
  private emojiOpen = false;

  constructor(container: HTMLElement, events: UIEvents) {
    this.container = container;
    this.events = events;
  }

  private bg(): string {
    return `
      <div class="ambient-orb ambient-orb-1"></div>
      <div class="ambient-orb ambient-orb-2"></div>
      <div class="ambient-orb ambient-orb-3"></div>
      <canvas id="particles-canvas"></canvas>
    `;
  }

  private initParticles(): void {
    const canvas = document.getElementById('particles-canvas') as HTMLCanvasElement;
    if (!canvas) return;
    const ctx = canvas.getContext('2d')!;
    let particles: { x: number; y: number; vx: number; vy: number; s: number; o: number; c: string }[] = [];
    let w = 0, h = 0;
    const colors = ['108,92,231', '162,155,254', '0,206,201', '116,185,255'];
    function resize() { w = canvas.width = window.innerWidth; h = canvas.height = window.innerHeight; }
    function init() {
      particles = []; const n = Math.floor((w * h) / 20000);
      for (let i = 0; i < n; i++) particles.push({
        x: Math.random() * w, y: Math.random() * h,
        vx: (Math.random() - 0.5) * 0.25, vy: (Math.random() - 0.5) * 0.25,
        s: Math.random() * 1.8 + 0.5, o: Math.random() * 0.35 + 0.05,
        c: colors[Math.floor(Math.random() * colors.length)]
      });
    }
    function draw() {
      ctx.clearRect(0, 0, w, h);
      for (const p of particles) {
        p.x += p.vx; p.y += p.vy;
        if (p.x < 0) p.x = w; if (p.x > w) p.x = 0;
        if (p.y < 0) p.y = h; if (p.y > h) p.y = 0;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.s, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${p.c},${p.o})`; ctx.fill();
      }
      for (let i = 0; i < particles.length; i++) for (let j = i + 1; j < particles.length; j++) {
        const dx = particles[i].x - particles[j].x, dy = particles[i].y - particles[j].y;
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d < 100) {
          ctx.beginPath(); ctx.moveTo(particles[i].x, particles[i].y);
          ctx.lineTo(particles[j].x, particles[j].y);
          ctx.strokeStyle = `rgba(108,92,231,${0.05 * (1 - d / 100)})`; ctx.lineWidth = 0.5; ctx.stroke();
        }
      }
      requestAnimationFrame(draw);
    }
    resize(); init(); draw();
    window.addEventListener('resize', () => { resize(); init(); });
  }

  // ═══════ AUTH SCREEN ═══════
  renderAuth(isLogin = false): void {
    this.container.innerHTML = `
      ${this.bg()}
      <div class="auth-screen">
        <div class="auth-logo">🚀</div>
        <h1>${t('app.name').replace(' ', '<br>')}</h1>
        <p class="auth-subtitle">${t('app.subtitle')}</p>
        <div class="auth-form" id="auth-form">
          ${isLogin ? this.loginForm() : this.registerForm()}
        </div>
        <div class="auth-features">
          <span>🔒 E2E</span><span>⚡ WebSocket</span><span>🛡️ Zero-knowledge</span>
        </div>
      </div>
    `;
    this.initParticles();
    this.bindAuthEvents(isLogin);
  }

  private registerForm(): string {
    return `
      <div class="input-group"><input id="auth-username" type="text" placeholder="${t('auth.username')}" autocomplete="off" /><span class="input-icon">👤</span></div>
      <div class="input-group"><input id="auth-display" type="text" placeholder="${t('auth.displayName')}" autocomplete="off" /><span class="input-icon">✨</span></div>
      <div class="input-group"><input id="auth-email" type="email" placeholder="${t('auth.email')}" autocomplete="email" /><span class="input-icon">📧</span></div>
      <div class="input-group"><input id="auth-password" type="password" placeholder="${t('auth.password')}" autocomplete="new-password" /><span class="input-icon">🔐</span></div>
      <div class="auth-error" id="auth-error"></div>
      <button class="btn-primary" id="btn-submit">🔐 ${t('auth.register')}</button>
      <button class="btn-secondary" id="btn-switch">${t('auth.haveAccount')} ${t('auth.login')}</button>
    `;
  }

  private loginForm(): string {
    return `
      <div class="input-group"><input id="auth-email" type="email" placeholder="${t('auth.email')}" autocomplete="email" /><span class="input-icon">📧</span></div>
      <div class="input-group"><input id="auth-password" type="password" placeholder="${t('auth.password')}" autocomplete="current-password" /><span class="input-icon">🔐</span></div>
      <div class="auth-error" id="auth-error"></div>
      <button class="btn-primary" id="btn-submit">🔐 ${t('auth.login')}</button>
      <button class="btn-secondary" id="btn-switch">${t('auth.noAccount')} ${t('auth.register')}</button>
    `;
  }

  private bindAuthEvents(isLogin: boolean): void {
    document.getElementById('btn-submit')!.onclick = () => {
      if (isLogin) {
        const email = (document.getElementById('auth-email') as HTMLInputElement).value.trim();
        const pass = (document.getElementById('auth-password') as HTMLInputElement).value;
        if (!email) { this.showAuthError('Email required'); return; }
        if (!pass) { this.showAuthError('Password required'); return; }
        this.events.onLogin(email, pass);
      } else {
        const username = (document.getElementById('auth-username') as HTMLInputElement).value.trim();
        const display = (document.getElementById('auth-display') as HTMLInputElement).value.trim();
        const email = (document.getElementById('auth-email') as HTMLInputElement).value.trim();
        const pass = (document.getElementById('auth-password') as HTMLInputElement).value;
        if (username.length < 3) { this.showAuthError('Username min 3 chars'); return; }
        if (!email.includes('@')) { this.showAuthError('Valid email required'); return; }
        if (pass.length < 6) { this.showAuthError('Password min 6 chars'); return; }
        this.events.onRegister(username, display || username, email, pass);
      }
    };
    document.getElementById('btn-switch')!.onclick = () => this.renderAuth(!isLogin);
    document.querySelectorAll('.auth-form input').forEach(i => {
      i.addEventListener('keydown', (e) => { if ((e as KeyboardEvent).key === 'Enter') document.getElementById('btn-submit')!.click(); });
    });
  }

  showAuthError(msg: string): void {
    const el = document.getElementById('auth-error');
    if (el) { el.textContent = msg; el.style.animation = 'none'; el.offsetHeight; el.style.animation = 'shake 400ms'; }
  }

  showEmailSent(): void {
    const err = document.getElementById('auth-error');
    if (err) { err.style.color = 'var(--green-online)'; err.textContent = '✅ ' + t('auth.checkEmail'); }
  }

  // ═══════ CHAT SCREEN ═══════
  renderChat(displayName: string): void {
    this.container.innerHTML = `
      ${this.bg()}
      <div class="chat-layout" id="chat-layout">
        <div class="sidebar">
          <div class="sidebar-header">
            <h2>💬 ${t('chat.chats')}</h2>
            <div class="sidebar-user-info">
              <button class="header-action-btn" id="btn-search-users" title="${t('search.title')}">🔍</button>
              <button class="header-action-btn" id="btn-settings" title="${t('settings.title')}">⚙️</button>
            </div>
          </div>
          <div class="sidebar-search">
            <div class="search-input-wrap">
              <input type="text" placeholder="${t('chat.search')}" id="chat-search-input" autocomplete="off" />
              <span class="search-icon">🔍</span>
            </div>
          </div>
          <div class="sidebar-chats" id="sidebar-chats">
            <div class="empty-state" style="padding:40px 20px">
              <div class="empty-state-icon" style="font-size:3rem">💬</div>
              <div class="empty-state-title">${t('chat.noChats')}</div>
              <div class="empty-state-desc">${t('chat.noChatsDesc')}</div>
              <button class="btn-primary" id="btn-find-users" style="margin-top:16px;padding:10px 24px;font-size:0.85rem">🔍 ${t('search.title')}</button>
            </div>
          </div>
        </div>
        <div class="chat-area">
          <div class="chat-header" id="chat-header-bar">
            <div class="chat-header-avatar" id="chat-avatar">?</div>
            <div class="chat-header-info">
              <div class="chat-header-name" id="chat-header-name">${t('chat.selectChat')}</div>
              <div class="chat-header-status"><div class="chat-header-lock">🔒 ${t('chat.encrypted')}</div></div>
            </div>
            <div class="chat-header-actions">
              <button class="header-action-btn" id="btn-voice-call" title="${t('call.voice')}">📞</button>
              <button class="header-action-btn" id="btn-video-call" title="${t('call.video')}">📹</button>
            </div>
          </div>
          <div class="messages-container" id="messages-container">
            <div class="empty-state">
              <div class="empty-state-icon">🔐</div>
              <div class="empty-state-title">${t('app.name')}</div>
              <div class="empty-state-desc">${t('chat.selectChatDesc')}. ${t('chat.allEncrypted')}.</div>
              <div class="empty-state-features">
                <div class="empty-feature"><span class="empty-feature-icon">🔑</span><span>E2E</span></div>
                <div class="empty-feature"><span class="empty-feature-icon">👁️‍🗨️</span><span>Zero-knowledge</span></div>
                <div class="empty-feature"><span class="empty-feature-icon">⚡</span><span>Real-time</span></div>
              </div>
            </div>
          </div>
          <div class="input-bar">
            <button class="input-action-btn emoji-btn" id="btn-emoji" title="${t('emoji.title')}">😊</button>
            <button class="input-action-btn" id="btn-attach" title="${t('file.send')}">📎</button>
            <input id="msg-input" type="text" placeholder="${t('chat.inputPlaceholder')}" autocomplete="off" spellcheck="false" />
            <button class="btn-send" id="btn-send"><span style="transform:rotate(-45deg)translateX(1px);display:inline-block">➤</span></button>
          </div>
          <input type="file" id="file-input" style="display:none" multiple />
        </div>
      </div>
      <!-- Modals -->
      <div class="modal-overlay" id="modal-overlay" style="display:none"></div>
      <div class="modal" id="modal-settings" style="display:none"></div>
      <div class="modal" id="modal-search" style="display:none"></div>
      <div class="call-overlay" id="call-overlay" style="display:none"></div>
    `;

    this.initParticles();
    this.messagesEl = document.getElementById('messages-container');
    this.bindChatEvents(displayName);
  }

  private bindChatEvents(displayName: string): void {
    document.getElementById('btn-send')!.onclick = () => this.handleSend();
    document.getElementById('msg-input')!.addEventListener('keydown', (e) => {
      if ((e as KeyboardEvent).key === 'Enter') this.handleSend();
    });

    // Emoji
    document.getElementById('btn-emoji')!.onclick = () => this.toggleEmojiPicker();

    // File attach
    document.getElementById('btn-attach')!.onclick = () => document.getElementById('file-input')!.click();
    document.getElementById('file-input')!.addEventListener('change', (e) => {
      const files = (e.target as HTMLInputElement).files;
      if (files) {
        for (const f of Array.from(files)) {
          if (f.size > 50 * 1024 * 1024) { alert(t('file.tooLarge')); continue; }
          this.events.onFileUpload(f);
        }
        (e.target as HTMLInputElement).value = '';
      }
    });

    // Settings
    document.getElementById('btn-settings')!.onclick = () => this.showSettings(displayName);

    // User search
    document.getElementById('btn-search-users')!.onclick = () => this.showSearchUsers();
    document.getElementById('btn-find-users')?.addEventListener('click', () => this.showSearchUsers());

    // Calls
    document.getElementById('btn-voice-call')!.onclick = () => this.events.onCallStart('voice');
    document.getElementById('btn-video-call')!.onclick = () => this.events.onCallStart('video');

    // Modal overlay
    document.getElementById('modal-overlay')!.onclick = () => this.closeModals();
  }

  private handleSend(): void {
    const input = document.getElementById('msg-input') as HTMLInputElement;
    const text = input.value.trim();
    if (!text) return;
    input.value = '';
    this.events.onSend(text);
  }

  // ═══════ EMOJI PICKER ═══════
  private toggleEmojiPicker(): void {
    if (this.emojiOpen) { this.closeEmojiPicker(); return; }
    this.emojiPicker = createEmojiPicker((emoji) => {
      const input = document.getElementById('msg-input') as HTMLInputElement;
      input.value += emoji;
      input.focus();
    });
    const bar = document.querySelector('.input-bar')!;
    bar.parentElement!.insertBefore(this.emojiPicker, bar);
    this.emojiOpen = true;
    // Close on outside click
    setTimeout(() => {
      document.addEventListener('click', this.closeEmojiOnOutside);
    }, 50);
  }

  private closeEmojiOnOutside = (e: Event) => {
    if (this.emojiPicker && !this.emojiPicker.contains(e.target as Node) &&
        !(e.target as HTMLElement).closest('#btn-emoji')) {
      this.closeEmojiPicker();
    }
  };

  private closeEmojiPicker(): void {
    this.emojiPicker?.remove(); this.emojiPicker = null; this.emojiOpen = false;
    document.removeEventListener('click', this.closeEmojiOnOutside);
  }

  // ═══════ SETTINGS MODAL ═══════
  showSettings(displayName: string): void {
    const overlay = document.getElementById('modal-overlay')!;
    const modal = document.getElementById('modal-settings')!;
    overlay.style.display = 'block';
    modal.style.display = 'block';
    modal.innerHTML = `
      <div class="modal-content settings-modal">
        <div class="modal-header">
          <h2>⚙️ ${t('settings.title')}</h2>
          <button class="modal-close" id="settings-close">✕</button>
        </div>
        <div class="settings-section">
          <h3>👤 ${t('settings.profile')}</h3>
          <div class="settings-profile-info">
            <div class="chat-avatar" style="width:56px;height:56px;font-size:1.4rem">${displayName.charAt(0).toUpperCase()}</div>
            <div><div class="settings-profile-name">${this.escape(displayName)}</div></div>
          </div>
        </div>
        <div class="settings-section">
          <h3>🌐 ${t('settings.language')}</h3>
          <div class="settings-lang-grid">
            ${LANGUAGES.map(l => `
              <button class="settings-lang-btn ${getLang() === l.code ? 'active' : ''}" data-lang="${l.code}">
                <span>${l.flag}</span><span>${l.name}</span>
              </button>
            `).join('')}
          </div>
        </div>
        <div class="settings-section">
          <h3>🎨 ${t('settings.theme')}</h3>
          <div class="settings-theme-btns">
            <button class="settings-theme-btn ${getTheme() === 'dark' ? 'active' : ''}" data-theme="dark">🌙 ${t('settings.theme.dark')}</button>
            <button class="settings-theme-btn ${getTheme() === 'light' ? 'active' : ''}" data-theme="light">☀️ ${t('settings.theme.light')}</button>
            <button class="settings-theme-btn ${getTheme() === 'system' ? 'active' : ''}" data-theme="system">💻 ${t('settings.theme.system')}</button>
          </div>
        </div>
        <div class="settings-section">
          <button class="btn-danger" id="btn-logout">🚪 ${t('settings.logout')}</button>
        </div>
      </div>
    `;

    document.getElementById('settings-close')!.onclick = () => this.closeModals();

    modal.querySelectorAll('.settings-lang-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const lang = btn.getAttribute('data-lang') as Lang;
        setLang(lang);
        this.events.onLangChange(lang);
        this.closeModals();
      });
    });

    modal.querySelectorAll('.settings-theme-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const theme = btn.getAttribute('data-theme') as Theme;
        setTheme(theme);
        this.events.onThemeChange(theme);
        modal.querySelectorAll('.settings-theme-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
      });
    });

    document.getElementById('btn-logout')!.onclick = () => { this.closeModals(); this.events.onLogout(); };
  }

  // ═══════ USER SEARCH MODAL ═══════
  showSearchUsers(): void {
    const overlay = document.getElementById('modal-overlay')!;
    const modal = document.getElementById('modal-search')!;
    overlay.style.display = 'block';
    modal.style.display = 'block';
    modal.innerHTML = `
      <div class="modal-content search-modal">
        <div class="modal-header">
          <h2>🔍 ${t('search.title')}</h2>
          <button class="modal-close" id="search-close">✕</button>
        </div>
        <div class="search-input-wrap" style="margin-bottom:16px">
          <input id="user-search-input" type="text" placeholder="${t('search.placeholder')}" autocomplete="off" />
          <span class="search-icon">🔍</span>
        </div>
        <div id="search-results" class="search-results"></div>
      </div>
    `;

    document.getElementById('search-close')!.onclick = () => this.closeModals();

    let timer: any;
    document.getElementById('user-search-input')!.addEventListener('input', (e) => {
      clearTimeout(timer);
      const q = (e.target as HTMLInputElement).value.trim();
      if (q.length >= 2) {
        timer = setTimeout(() => this.events.onSearchUser(q), 300);
      } else {
        document.getElementById('search-results')!.innerHTML = '';
      }
    });
  }

  updateSearchResults(users: { id: string; username: string; display_name: string }[]): void {
    const el = document.getElementById('search-results');
    if (!el) return;
    if (users.length === 0) {
      el.innerHTML = '<div style="text-align:center;color:var(--text-muted);padding:20px">No users found</div>';
      return;
    }
    el.innerHTML = users.map(u => `
      <div class="search-result-item">
        <div class="chat-avatar" style="width:40px;height:40px;font-size:1rem">${u.display_name.charAt(0).toUpperCase()}</div>
        <div style="flex:1">
          <div style="font-weight:600">${this.escape(u.display_name)}</div>
          <div style="font-size:0.8rem;color:var(--text-muted)">@${this.escape(u.username)}</div>
        </div>
        <button class="btn-add-contact" data-user-id="${u.id}">${t('search.add')}</button>
      </div>
    `).join('');

    el.querySelectorAll('.btn-add-contact').forEach(btn => {
      btn.addEventListener('click', () => {
        const uid = btn.getAttribute('data-user-id')!;
        this.events.onAddContact(uid);
        btn.textContent = t('search.added');
        (btn as HTMLButtonElement).disabled = true;
        btn.classList.add('added');
      });
    });
  }

  // ═══════ CALL UI ═══════
  showCallUI(peerName: string, type: 'voice' | 'video', incoming = false): void {
    const overlay = document.getElementById('call-overlay')!;
    overlay.style.display = 'flex';
    overlay.innerHTML = `
      <div class="call-modal">
        <div class="call-avatar">${peerName.charAt(0).toUpperCase()}</div>
        <div class="call-peer-name">${this.escape(peerName)}</div>
        <div class="call-status">${incoming ? t('call.incoming') : t('call.outgoing')}</div>
        ${type === 'video' ? '<div class="call-video-container"><video id="remote-video" autoplay playsinline></video><video id="local-video" autoplay playsinline muted></video></div>' : ''}
        <div class="call-controls">
          ${incoming ? `<button class="call-btn accept" id="call-accept">📞 ${t('call.accept')}</button>` : ''}
          <button class="call-btn decline" id="call-end">${incoming ? '❌ ' + t('call.decline') : '📵 ' + t('call.end')}</button>
        </div>
      </div>
    `;

    if (incoming) {
      document.getElementById('call-accept')?.addEventListener('click', () => this.events.onCallAccept());
    }
    document.getElementById('call-end')!.onclick = () => { this.events.onCallEnd(); this.hideCallUI(); };
  }

  updateCallStatus(status: string): void {
    const el = document.querySelector('.call-status');
    if (el) el.textContent = status;
  }

  hideCallUI(): void {
    const overlay = document.getElementById('call-overlay');
    if (overlay) { overlay.style.display = 'none'; overlay.innerHTML = ''; }
  }

  // ═══════ CHAT LIST ═══════
  updateChatList(chats: ChatListItem[]): void {
    const el = document.getElementById('sidebar-chats');
    if (!el) return;
    if (chats.length === 0) {
      el.innerHTML = `
        <div class="empty-state" style="padding:40px 20px">
          <div class="empty-state-icon" style="font-size:3rem">💬</div>
          <div class="empty-state-title">${t('chat.noChats')}</div>
          <div class="empty-state-desc">${t('chat.noChatsDesc')}</div>
        </div>`;
      return;
    }
    el.innerHTML = chats.map((c, i) => `
      <div class="chat-item ${c.active ? 'active' : ''} slide-up" data-chat-id="${c.id}" style="animation-delay:${i * 40}ms">
        <div class="chat-avatar ${c.online !== false ? 'chat-avatar-online' : ''}">${c.name.charAt(0).toUpperCase()}</div>
        <div class="chat-item-info">
          <div class="chat-item-name">${this.escape(c.name)}</div>
          <div class="chat-item-preview">🔒 ${this.escape(c.lastMessage || t('chat.encrypted'))}</div>
        </div>
        <div class="chat-item-meta">
          <div class="chat-item-time">${c.time}</div>
          ${c.unread ? `<div class="chat-unread-badge">${c.unread}</div>` : ''}
        </div>
      </div>
    `).join('');
    el.querySelectorAll('.chat-item').forEach(item => {
      item.addEventListener('click', () => this.events.onChatSelect(item.getAttribute('data-chat-id')!));
    });
  }

  setChatHeader(name: string): void {
    const n = document.getElementById('chat-header-name');
    const a = document.getElementById('chat-avatar');
    if (n) n.textContent = name;
    if (a) a.textContent = name.charAt(0).toUpperCase();
  }

  addMessage(msg: ChatMessage): void {
    if (!this.messagesEl) return;
    this.messagesEl.querySelector('.empty-state')?.remove();

    const div = document.createElement('div');
    div.className = `message ${msg.isMine ? 'sent' : 'received'}`;

    let content = '';
    if (msg.type === 'image' && msg.fileUrl) {
      content = `<img src="${msg.fileUrl}" class="msg-image" alt="${this.escape(msg.fileName || '')}" /><div class="message-content">${msg.text ? this.escape(msg.text) : ''}</div>`;
    } else if (msg.type === 'file' && msg.fileUrl) {
      content = `<div class="msg-file"><span>📎</span><a href="${msg.fileUrl}" target="_blank" class="msg-file-name">${this.escape(msg.fileName || 'file')}</a></div>`;
    } else {
      content = `<div class="message-content">${this.escape(msg.text)}</div>`;
    }

    div.innerHTML = `${content}<div class="message-time">${msg.time}${msg.isMine ? ' <span class="message-check">✓✓</span>' : ''}</div>`;
    this.messagesEl.appendChild(div);
    this.messagesEl.scrollTop = this.messagesEl.scrollHeight;
  }

  clearMessages(): void { if (this.messagesEl) this.messagesEl.innerHTML = ''; }

  showTypingIndicator(): void {
    if (!this.messagesEl) return;
    this.messagesEl.querySelector('.typing-indicator')?.remove();
    const div = document.createElement('div');
    div.className = 'typing-indicator';
    div.innerHTML = '<div class="typing-dot"></div><div class="typing-dot"></div><div class="typing-dot"></div>';
    this.messagesEl.appendChild(div);
    this.messagesEl.scrollTop = this.messagesEl.scrollHeight;
  }

  hideTypingIndicator(): void { this.messagesEl?.querySelector('.typing-indicator')?.remove(); }

  showConnectionStatus(connected: boolean): void {
    let badge = document.querySelector('.connection-badge') as HTMLElement | null;
    if (!badge) { badge = document.createElement('div'); badge.className = 'connection-badge'; document.body.appendChild(badge); }
    badge.className = `connection-badge ${connected ? 'connected' : 'disconnected'}`;
    badge.textContent = connected ? '● Connected' : '● Disconnected';
    if (connected) setTimeout(() => { badge?.remove(); }, 3000);
  }

  // ═══════ HELPERS ═══════
  private closeModals(): void {
    document.getElementById('modal-overlay')!.style.display = 'none';
    document.getElementById('modal-settings')!.style.display = 'none';
    document.getElementById('modal-search')!.style.display = 'none';
  }

  private escape(str: string): string {
    const d = document.createElement('div'); d.textContent = str; return d.innerHTML;
  }
}

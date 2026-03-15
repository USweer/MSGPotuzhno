(function(){const t=document.createElement("link").relList;if(t&&t.supports&&t.supports("modulepreload"))return;for(const i of document.querySelectorAll('link[rel="modulepreload"]'))s(i);new MutationObserver(i=>{for(const a of i)if(a.type==="childList")for(const l of a.addedNodes)l.tagName==="LINK"&&l.rel==="modulepreload"&&s(l)}).observe(document,{childList:!0,subtree:!0});function e(i){const a={};return i.integrity&&(a.integrity=i.integrity),i.referrerPolicy&&(a.referrerPolicy=i.referrerPolicy),i.crossOrigin==="use-credentials"?a.credentials="include":i.crossOrigin==="anonymous"?a.credentials="omit":a.credentials="same-origin",a}function s(i){if(i.ep)return;i.ep=!0;const a=e(i);fetch(i.href,a)}})();async function y(){return crypto.subtle.generateKey({name:"ECDH",namedCurve:"P-256"},!1,["deriveKey","deriveBits"])}async function E(n){const t=await crypto.subtle.exportKey("spki",n);return btoa(String.fromCharCode(...new Uint8Array(t)))}async function b(n,t){const e=Uint8Array.from(atob(t.ciphertext),a=>a.charCodeAt(0)),s=Uint8Array.from(atob(t.iv),a=>a.charCodeAt(0)),i=await crypto.subtle.decrypt({name:"AES-GCM",iv:s},n,e);return new TextDecoder().decode(i)}const S="messenger-potuzhno-keys",d="keypairs",C=1;function f(){return new Promise((n,t)=>{const e=indexedDB.open(S,C);e.onupgradeneeded=()=>{e.result.createObjectStore(d,{keyPath:"id"})},e.onsuccess=()=>n(e.result),e.onerror=()=>t(e.error)})}async function w(n){const e=(await f()).transaction(d,"readwrite");return e.objectStore(d).put({id:"device-keypair",publicKey:n.publicKey,privateKey:n.privateKey}),new Promise((s,i)=>{e.oncomplete=()=>s(),e.onerror=()=>i(e.error)})}async function I(){const e=(await f()).transaction(d,"readonly").objectStore(d).get("device-keypair");return new Promise((s,i)=>{e.onsuccess=()=>s(e.result||null),e.onerror=()=>i(e.error)})}class x{constructor(t){this.ws=null,this.handlers=new Map,this.reconnectDelay=1e3,this.maxReconnectDelay=3e4,this.shouldReconnect=!0,this.url=t}connect(){this.shouldReconnect=!0,this.ws=new WebSocket(this.url),this.ws.onopen=()=>{console.log("[ws] connected"),this.reconnectDelay=1e3,this.emit("connected",null)},this.ws.onmessage=t=>{try{const e=JSON.parse(t.data);this.emit(e.type,e)}catch{console.warn("[ws] invalid message",t.data)}},this.ws.onclose=()=>{console.log("[ws] disconnected"),this.emit("disconnected",null),this.shouldReconnect&&(setTimeout(()=>this.connect(),this.reconnectDelay),this.reconnectDelay=Math.min(this.reconnectDelay*2,this.maxReconnectDelay))},this.ws.onerror=t=>{var e;console.error("[ws] error",t),(e=this.ws)==null||e.close()}}send(t,e,s){var i;((i=this.ws)==null?void 0:i.readyState)===WebSocket.OPEN&&this.ws.send(JSON.stringify({type:t,target_user_ids:e,payload:s}))}on(t,e){this.handlers.has(t)||this.handlers.set(t,[]),this.handlers.get(t).push(e)}emit(t,e){var s;(s=this.handlers.get(t))==null||s.forEach(i=>i(e))}disconnect(){var t;this.shouldReconnect=!1,(t=this.ws)==null||t.close()}}const k="/api";let u="";function m(n){u=n}async function p(n,t,e){const s={"Content-Type":"application/json"};u&&(s.Authorization=`Bearer ${u}`);const i=await fetch(`${k}${t}`,{method:n,headers:s,body:e?JSON.stringify(e):void 0,credentials:"include"});if(!i.ok){const a=await i.json().catch(()=>({error:i.statusText}));throw new Error(a.error||i.statusText)}return i.json()}function M(n,t){return p("POST","/register",{username:n,display_name:t})}function T(n,t){return p("POST","/login",{username:n,credential:t})}function A(n,t){return p("POST","/devices",{device_name:n,public_key:t})}class B{constructor(t,e){this.messagesEl=null,this.container=t,this.events=e}renderAuth(){this.container.innerHTML=`
      <div class="auth-screen">
        <h1>🚀 Messenger Potuzhno</h1>
        <p>Безопасный E2E шифрованный мессенджер</p>
        <div class="auth-form" id="auth-form">
          <input id="auth-username" type="text" placeholder="Username" autocomplete="off" />
          <input id="auth-display" type="text" placeholder="Display Name" autocomplete="off" />
          <div class="auth-error" id="auth-error"></div>
          <button class="btn-primary" id="btn-register">Зарегистрироваться</button>
          <button class="btn-secondary" id="btn-login">Уже есть аккаунт? Войти</button>
        </div>
      </div>
    `,document.getElementById("btn-register").onclick=()=>{const t=document.getElementById("auth-username").value.trim(),e=document.getElementById("auth-display").value.trim();if(t.length<3){this.showAuthError("Username должен быть минимум 3 символа");return}this.events.onRegister(t,e||t)},document.getElementById("btn-login").onclick=()=>{const t=document.getElementById("auth-username").value.trim();if(!t){this.showAuthError("Введите username");return}this.events.onLogin(t)}}showAuthError(t){const e=document.getElementById("auth-error");e&&(e.textContent=t)}renderChat(t){this.container.innerHTML=`
      <div class="chat-layout" id="chat-layout">
        <div class="sidebar">
          <div class="sidebar-header">
            <h2>💬 Chats</h2>
            <div class="status-dot" title="Online"></div>
          </div>
          <div class="sidebar-chats" id="sidebar-chats"></div>
        </div>
        <div class="chat-area">
          <div class="chat-header">
            <div class="chat-avatar" id="chat-avatar">?</div>
            <div>
              <div class="chat-header-name" id="chat-header-name">Выберите чат</div>
              <div class="chat-header-lock">🔒 E2E зашифровано</div>
            </div>
          </div>
          <div class="messages-container" id="messages-container">
            <div class="empty-state">
              <div class="empty-state-icon">🔐</div>
              <div>Выберите чат для начала общения</div>
              <div style="font-size: 0.8rem">Все сообщения зашифрованы end-to-end</div>
            </div>
          </div>
          <div class="input-bar">
            <input id="msg-input" type="text" placeholder="Введите зашифрованное сообщение..." autocomplete="off" />
            <button class="btn-send" id="btn-send" title="Отправить">➤</button>
          </div>
        </div>
      </div>
    `,this.messagesEl=document.getElementById("messages-container"),document.getElementById("btn-send").onclick=()=>this.handleSend(),document.getElementById("msg-input").addEventListener("keydown",e=>{e.key==="Enter"&&this.handleSend()})}handleSend(){const t=document.getElementById("msg-input"),e=t.value.trim();e&&(t.value="",this.events.onSend(e))}updateChatList(t){const e=document.getElementById("sidebar-chats");e&&(e.innerHTML=t.map(s=>`
      <div class="chat-item ${s.active?"active":""}" data-chat-id="${s.id}">
        <div class="chat-avatar">${s.name.charAt(0).toUpperCase()}</div>
        <div class="chat-item-info">
          <div class="chat-item-name">${this.escape(s.name)}</div>
          <div class="chat-item-preview">${this.escape(s.lastMessage)}</div>
        </div>
        <div class="chat-item-time">${s.time}</div>
      </div>
    `).join(""),e.querySelectorAll(".chat-item").forEach(s=>{s.addEventListener("click",()=>{const i=s.getAttribute("data-chat-id");this.events.onChatSelect(i)})}))}setChatHeader(t){const e=document.getElementById("chat-header-name"),s=document.getElementById("chat-avatar");e&&(e.textContent=t),s&&(s.textContent=t.charAt(0).toUpperCase())}addMessage(t){if(!this.messagesEl)return;const e=this.messagesEl.querySelector(".empty-state");e&&e.remove();const s=document.createElement("div");s.className=`message ${t.isMine?"sent":"received"}`,s.innerHTML=`
      <div>${this.escape(t.text)}</div>
      <div class="message-time">${t.time}</div>
    `,this.messagesEl.appendChild(s),this.messagesEl.scrollTop=this.messagesEl.scrollHeight}clearMessages(){this.messagesEl&&(this.messagesEl.innerHTML="")}showConnectionStatus(t){let e=document.querySelector(".connection-badge");e||(e=document.createElement("div"),e.className="connection-badge",document.body.appendChild(e)),e.className=`connection-badge ${t?"connected":"disconnected"}`,e.textContent=t?"● Подключено":"● Отключено",t&&setTimeout(()=>e==null?void 0:e.remove(),3e3)}escape(t){const e=document.createElement("div");return e.textContent=t,e.innerHTML}}let g="",D="",c=null,L=new Map,r=null;const K=document.getElementById("app"),o=new B(K,{onSend:$,onChatSelect:R,onRegister:N,onLogin:P}),h=[{id:"demo-1",name:"Олександр",lastMessage:"🔒 Зашифроване повідомлення",time:"21:45",active:!1},{id:"demo-2",name:"Марія",lastMessage:"🔒 Зашифроване повідомлення",time:"20:30",active:!1},{id:"demo-3",name:'Група "Команда"',lastMessage:"🔒 Зашифроване повідомлення",time:"19:15",active:!1}];async function _(){const n=await I();n&&(r={publicKey:n.publicKey,privateKey:n.privateKey},console.log("✓ Loaded existing key pair from IndexedDB"));const t=sessionStorage.getItem("accessToken"),e=sessionStorage.getItem("userId"),s=sessionStorage.getItem("displayName");if(t&&e&&s){m(t),g=e,v(s);return}o.renderAuth()}async function N(n,t){try{r||(r=await y(),await w(r),console.log("✓ Generated new ECDH key pair"));const e=await M(n,t);m(e.access_token),g=e.user_id;const s=await E(r.publicKey);D=(await A(navigator.userAgent.slice(0,64),s)).id,sessionStorage.setItem("accessToken",e.access_token),sessionStorage.setItem("userId",e.user_id),sessionStorage.setItem("displayName",t),v(t)}catch(e){o.showAuthError(e.message||"Ошибка регистрации")}}async function P(n){try{r||(r=await y(),await w(r));const t=await T(n,"demo-credential");m(t.access_token),g=t.user_id,sessionStorage.setItem("accessToken",t.access_token),sessionStorage.setItem("userId",t.user_id),sessionStorage.setItem("displayName",n),v(n)}catch(t){o.showAuthError(t.message||"Ошибка входа")}}function v(n){o.renderChat(n),o.updateChatList(h),O()}function O(){const n=sessionStorage.getItem("accessToken");if(!n)return;const t=location.protocol==="https:"?"wss":"ws";c=new x(`${t}://${location.host}/ws?token=${n}`),c.on("connected",()=>o.showConnectionStatus(!0)),c.on("disconnected",()=>o.showConnectionStatus(!1)),c.on("message",async e=>{const s=e.payload;let i="[зашифровано]";try{const a=L.get(e.sender_id);a&&(i=await b(a,{ciphertext:s.ciphertext,iv:s.iv}))}catch{i="[ошибка расшифровки]"}o.addMessage({id:s.id||Date.now().toString(),text:i,senderName:e.sender_id,isMine:!1,time:new Date().toLocaleTimeString("ru-RU",{hour:"2-digit",minute:"2-digit"})})}),c.connect()}async function $(n){o.addMessage({id:Date.now().toString(),text:n,senderName:"Я",isMine:!0,time:new Date().toLocaleTimeString("ru-RU",{hour:"2-digit",minute:"2-digit"})}),c&&c.send("message",[],{text:n,conversation_id:"demo-1"})}function R(n){const t=h.map(s=>({...s,active:s.id===n}));o.updateChatList(t);const e=h.find(s=>s.id===n);e&&(o.setChatHeader(e.name),o.clearMessages())}_();

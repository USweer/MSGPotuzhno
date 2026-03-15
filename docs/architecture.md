# Messenger Potuzhno — Архитектура системы

## Описание

Messenger Potuzhno — безопасный браузерный мессенджер с E2E шифрованием.
Сервер **никогда** не видит открытый текст сообщений. Ключи генерируются и хранятся исключительно на устройстве пользователя.

**Основные принципы:**
- Zero-knowledge: сервер хранит только ciphertext
- E2E шифрование: ECDH (P-256) + AES-256-GCM
- Real-time: WebSocket для сообщений, WebRTC DataChannel для P2P файлов/голоса
- Аутентификация: WebAuthn (passkeys) + JWT short-lived + httpOnly refresh cookies

## Диаграмма компонентов

```
 ┌─────────────────────────────────────────────────────────────┐
 │                      BROWSER (Client)                       │
 │                                                             │
 │  ┌──────────┐  ┌───────────┐  ┌──────────┐  ┌───────────┐  │
 │  │ WebCrypto│  │ IndexedDB │  │    WS    │  │  WebRTC   │  │
 │  │ Keygen   │  │ Key Store │  │  Client  │  │ DataChan  │  │
 │  └────┬─────┘  └─────┬─────┘  └────┬─────┘  └─────┬─────┘  │
 │       │              │             │              │         │
 │       └──────┬───────┘             │              │         │
 │              │                     │              │         │
 │       ┌──────▼──────┐              │              │         │
 │       │  E2E Crypto │              │              │         │
 │       │  (encrypt/  │              │              │         │
 │       │   decrypt)  │              │              │         │
 │       └──────┬──────┘              │              │         │
 │              │  ciphertext only    │              │         │
 │              └─────────┬───────────┘              │         │
 └────────────────────────┼──────────────────────────┼─────────┘
                          │ WSS / HTTPS              │ DTLS/SRTP
                          │                          │
                    ┌─────▼─────┐              ┌─────▼─────┐
                    │   NGINX   │              │   TURN    │
                    │ (TLS/CSP) │              │  (coturn) │
                    └─────┬─────┘              └───────────┘
                          │
              ┌───────────▼───────────┐
              │     Go Backend        │
              │                       │
              │  ┌─────────────────┐  │
              │  │   REST API      │  │
              │  │  /api/register  │  │
              │  │  /api/login     │  │
              │  │  /api/devices   │  │
              │  │  /api/messages  │  │
              │  └────────┬────────┘  │
              │           │           │
              │  ┌────────▼────────┐  │
              │  │  WebSocket Hub  │  │
              │  │  (real-time     │  │
              │  │   relay)        │  │
              │  └────────┬────────┘  │
              │           │           │
              │  ┌────────▼────────┐  │
              │  │  Auth Middleware│  │
              │  │  JWT + Rate     │  │
              │  │  Limiting       │  │
              │  └────────┬────────┘  │
              └───────────┼───────────┘
                          │
                   ┌──────▼──────┐
                   │ PostgreSQL  │
                   │             │
                   │ users       │
                   │ devices     │
                   │ conversations│
                   │ conv_members│
                   │ messages    │
                   │ (ciphertext)│
                   └─────────────┘
```

## Поток отправки сообщения

```
1. Отправитель генерирует ECDH keypair (WebCrypto) → хранит в IndexedDB
2. Получает публичный ключ получателя через REST API
3. Вычисляет shared secret (ECDH) → derive AES-256 key (HKDF)
4. Шифрует сообщение (AES-GCM + random IV)
5. Отправляет ciphertext через WebSocket
6. Сервер relay-ит ciphertext получателю (или сохраняет, если offline)
7. Получатель дешифрует с shared secret
```

# Security Checklist — Messenger Potuzhno

| # | Угроза | Предотвращение |
|---|--------|---------------|
| 1 | **MITM** — перехват трафика | TLS 1.3 для всех соединений. HSTS header. Certificate pinning (mobile). |
| 2 | **Утечка приватных ключей** | Ключи генерируются и хранятся **только** в IndexedDB браузера. Сервер никогда не получает private key. `extractable: false` в WebCrypto. |
| 3 | **Replay-атаки** | Уникальный IV для каждого сообщения (AES-GCM). Nonce в WebAuthn. Timestamp + sequence numbers в протоколе. |
| 4 | **Brute-force логин** | Rate limiting (10 req/min на IP). Exponential backoff. Account lockout после 5 неудач. |
| 5 | **XSS** | Strict CSP: `default-src 'self'; script-src 'self'`. Санитизация пользовательского ввода. HttpOnly cookies. |
| 6 | **CSRF** | SameSite=Strict cookies. CSRF token для мутирующих запросов. |
| 7 | **JWT кража** | Короткий TTL (15 мин). Refresh token в httpOnly secure cookie. Ротация refresh tokens. |
| 8 | **SQL Injection** | Parameterized queries (`$1, $2`). Никаких конкатенаций строк в SQL. ORM/query builder. |
| 9 | **Компрометация сервера** | Zero-knowledge: сервер хранит только ciphertext. Даже при полном взломе БД — сообщения нечитаемы. |
| 10 | **DDoS на WebSocket** | Лимит подключений на IP. Ping/pong heartbeat с таймаутом. Максимальный размер фрейма. Connection throttling. |

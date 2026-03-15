# Test Plan — Messenger Potuzhno

## Unit Tests

### Go Backend
```bash
cd server && go test ./... -v -cover
```
- `pkg/token/` — JWT generation, validation, expiry
- `internal/middleware/` — auth middleware (valid/invalid/expired token)
- `internal/handlers/` — handler logic с mock DB
- `internal/ws/` — hub register/unregister/broadcast

### TypeScript Frontend
```bash
cd client && npm test
```
- `crypto.ts` — key generation, encrypt/decrypt round-trip
- `store.ts` — IndexedDB save/load keys
- `websocket.ts` — reconnection logic, message parsing

## Integration Tests

```bash
cd server && go test ./... -tags=integration -v
```
- Register → Login → получение JWT → вызов protected endpoint
- Send encrypted message → retrieve → verify ciphertext integrity
- WebSocket: connect → send → receive на двух клиентах
- Device registration → public key retrieval

## Нагрузочное тестирование WebSocket

### Инструмент: [k6](https://k6.io) с WebSocket support

```javascript
// load-test.js
import ws from 'k6/ws';
import { check } from 'k6';

export const options = {
  stages: [
    { duration: '30s', target: 100 },   // ramp up
    { duration: '1m',  target: 500 },   // sustain
    { duration: '30s', target: 1000 },  // peak
    { duration: '30s', target: 0 },     // ramp down
  ],
};

export default function () {
  const url = 'ws://localhost:8080/ws';
  const res = ws.connect(url, {}, function (socket) {
    socket.on('open', () => {
      socket.send(JSON.stringify({ type: 'message', payload: 'test' }));
    });
    socket.on('message', (msg) => {
      check(msg, { 'received response': (m) => m.length > 0 });
    });
    socket.setTimeout(() => socket.close(), 5000);
  });
  check(res, { 'ws status 101': (r) => r && r.status === 101 });
}
```

```bash
k6 run load-test.js
```

### Целевые метрики
| Метрика | Цель |
|---------|------|
| Concurrent connections | ≥ 1000 |
| Message latency (p95) | < 100ms |
| Error rate | < 0.1% |
| CPU usage | < 70% |

---
sidebar_position: 2
---

# WebSocket sources

Ports: 443 by default and 80 for plain connections: the `websocket` source keeps a connection open and re-renders on every message.

```js title="server.js"
// Minimal server pushing a random value every second.
import { WebSocketServer } from 'ws';

const wss = new WebSocketServer({ port: 8081 });
wss.on('connection', (socket) => {
  const timer = setInterval(() => socket.send(JSON.stringify({ value: Math.random() })), 1000);
  socket.on('close', () => clearInterval(timer));
});
```

## Reconnection

The runtime reconnects with exponential back-off, starting at one second and capped at thirty.

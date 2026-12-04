---
title: "Part 2: add live data"
sidebar_label: 2. Add live data
---

Polling every minute is fine for sign-ups but too slow for orders. Switch the first counter to a WebSocket source.

```json {3}
{
  "type": "counter",
  "source": { "type": "websocket", "url": "wss://shop.example.com/orders" }
}
```

The [WebSocket guide](../02-guides/data/websocket-sources.md#reconnection) explains how reconnection works.

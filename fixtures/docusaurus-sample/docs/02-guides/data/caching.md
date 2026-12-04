---
sidebar_position: 3
slug: cache-strategies
title: Caching strategies
---

Caching reduces the load on your APIs when many people watch the same dashboard.

## In-memory cache

Responses are kept for `ttl` seconds.

```json
{ "type": "rest", "url": "/api/stats", "cache": { "ttl": 30 } }
```

## Shared cache

Put a CDN in front of the API and honour its `Cache-Control` headers.

:::info Shared and in-memory

The two layers combine: the in-memory cache absorbs re-renders, the CDN absorbs viewers.

:::

---
sidebar_position: 1
title: REST sources
---

# Fetching data over HTTP

The `rest` source polls a URL and passes the JSON response to the widget.

```json
{
  "type": "rest",
  "url": "https://api.example.com/metrics",
  "headers": { "Accept": "application/json" },
  "select": "data.items"
}
```

## Selecting a field

`select` is a dotted path into the response. Arrays are indexed with numbers: `data.items.0.value`.

## Authentication

Pass a token through an environment variable. See [Configuration](../../01-getting-started/03-configuration.md#env-vars).

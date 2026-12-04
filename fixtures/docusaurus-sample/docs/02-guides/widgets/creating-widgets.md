---
sidebar_position: 1
tags: [widgets]
---

# Creating widgets

Four renderers ship with the runtime: `counter`, `chart`, `table` and `list`.

## Counters

```json
{ "type": "counter", "title": "Users", "source": { "type": "rest", "url": "/api/users/count" } }
```

## Charts

```json
{
  "type": "chart",
  "chart": "line",
  "title": "Requests per minute",
  "source": { "type": "websocket", "url": "wss://example.com/rpm" }
}
```

:::tip Choosing a chart

Line charts for trends, bars for comparisons, never pies for more than four slices.

:::

## Tables

Tables accept a `columns` array. Each column maps a field of the data to a header.

## Lists

Lists render the first `limit` items of an array. See [`useWidget`](../../04-reference/api/hooks/use-widget.md) to build your own renderer.

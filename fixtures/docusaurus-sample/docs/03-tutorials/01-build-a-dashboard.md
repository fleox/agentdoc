---
title: "Part 1: build the dashboard"
sidebar_label: 1. Build the dashboard
pagination_prev: tutorials/overview
---

Start from the blank template:

```bash
acme new shop-monitor --template blank
```

## Lay out the grid

```json title="widgets.config.json"
{
  "title": "Shop monitor",
  "grid": { "columns": 6 },
  "widgets": [
    { "type": "counter", "title": "Orders / min", "span": 2, "source": { "type": "rest", "url": "/api/orders/rate" } },
    { "type": "counter", "title": "Error rate", "span": 2, "source": { "type": "rest", "url": "/api/errors/rate" } },
    { "type": "list", "title": "Latest sign-ups", "span": 2, "source": { "type": "rest", "url": "/api/signups" } }
  ]
}
```

:::tip

Keep spans adding up to the column count, so the first row is full.

:::

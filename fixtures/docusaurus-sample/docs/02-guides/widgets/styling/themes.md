---
sidebar_position: 1
tags: [styling]
---

# Themes

A theme is a stylesheet that sets variables on `.acme-dashboard`.

```css title="themes/ocean.css"
.acme-dashboard[data-theme='ocean'] {
  --acme-bg: #f2f8fb;
  --acme-accent: #0b7aa8;
  --acme-radius: 10px;
}
```

Select it in the configuration:

```json
{ "theme": "ocean" }
```

:::note Built-in themes

`light`, `dark` and `contrast` are always available.

:::

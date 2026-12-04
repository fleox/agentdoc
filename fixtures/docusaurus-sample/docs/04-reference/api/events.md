---
sidebar_position: 2
---

# Events

Widgets emit DOM events on their root element.

| Event | Detail | When |
| --- | --- | --- |
| `acme:load` | `{ id }` | Data requested |
| `acme:ready` | `{ id, data }` | Data rendered |
| `acme:error` | `{ id, error }` | Source failed |

```js
element.addEventListener('acme:error', (event) => {
  console.warn(event.detail.error.code);
});
```

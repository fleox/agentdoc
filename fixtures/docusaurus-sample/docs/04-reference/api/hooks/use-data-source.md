---
title: useDataSource
tags: [api, data]
---

```tsx
const { data, error } = useDataSource({ type: 'rest', url: '/api/stats' });
```

Subscribes to a source without rendering a widget. Useful to share one source between components.

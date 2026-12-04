---
title: useWidget
---

```tsx
const { data, status, refresh } = useWidget(config);
```

Returns the state of one widget. `status` is one of `idle`, `loading`, `ready` or `failed` (see the [lifecycle](../../../02-guides/widgets/widget-lifecycle.md)).

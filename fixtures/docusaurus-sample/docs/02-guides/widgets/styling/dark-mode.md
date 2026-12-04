---
sidebar_position: 3
---

# Dark mode

The `auto` theme follows `prefers-color-scheme`.

```css
@media (prefers-color-scheme: dark) {
  .acme-dashboard[data-theme='auto'] {
    --acme-bg: #111418;
    --acme-fg: #e6e9ee;
  }
}
```

:::caution

Charts read colours once at mount time. Switching the system theme refreshes them on the next data update only.

:::

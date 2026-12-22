---
title: Five habits of dashboards that load fast
description: What we learned profiling a hundred production dashboards built with Acme Widgets.
authors: [theo]
tags: [performance, guides]
---

We profiled a hundred dashboards built with Acme Widgets. The fast ones share five habits.

<!-- truncate -->

1. **One source, many widgets.** Widgets that show the same numbers share a data source instead of fetching twice.
2. **Cache what does not move.** A `ttl` on slow endpoints removes most of the waiting.
3. **Stream what moves.** WebSocket sources beat polling for anything that changes every second.
4. **Lazy below the fold.** Widgets outside the viewport render when they scroll in.
5. **Small themes.** A theme is data: keep it to the tokens you use.

See the [caching guide](/guides/data/caching) for the details.

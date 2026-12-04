---
id: widget
title: The Widget class
sidebar_label: Widget
sidebar_position: 1
---

```ts
import { Widget } from '@acme/widgets';
```

`Widget` is the base class of every renderer.

## Constructor

```ts
new Widget(element: HTMLElement, options: WidgetOptions)
```

## Methods

### render()

Draws the current data.

### refresh()

Queries the source again. Returns a promise.

### destroy()

Removes listeners and timers.

---
sidebar_position: 2
description: What happens between the moment a widget is declared and the moment it shows data.
---

# Widget lifecycle

Every widget goes through the same states.

```mermaid
stateDiagram-v2
    [*] --> Idle
    Idle --> Loading: mount
    Loading --> Ready: data received
    Loading --> Failed: error
    Ready --> Loading: refresh
    Failed --> Loading: retry
```

## Idle

The widget is declared but not visible yet. Off-screen widgets stay idle until they scroll into view.

## Loading

The source is queried. A skeleton is displayed.

## Ready

Data is rendered. The next refresh is scheduled according to `refresh`.

## Failed

The error is shown in the widget body. See [Errors](../../04-reference/api/errors.md#error-codes) for the codes.

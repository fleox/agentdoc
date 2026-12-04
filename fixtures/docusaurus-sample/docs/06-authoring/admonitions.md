---
sidebar_position: 1
tags: [authoring]
---

# Admonitions

:::note

A plain note.

:::

:::tip

A tip with **bold** text and a [link](./links.md).

:::

:::info

An info box.

:::

:::warning

A warning.

:::

:::danger

A danger box.

:::

:::caution

The legacy `caution` type, rendered like a warning.

:::

## With titles

:::note Custom title

The title follows the type on the opening line.

:::

:::tip[Bracket syntax]

The directive label syntax works too.

:::

:::danger Title with `code` and *emphasis*

Inline formatting is allowed in titles.

:::

## Nested

:::::info Parent

Parent content.

::::warning Child

Child content.

:::tip Deep child

Deepest content.

:::

::::

:::::

## With code and lists

:::note

- First item
- Second item

```bash
acme check
```

:::

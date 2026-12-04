---
title: Widgets in depth
sidebar_label: Widgets overview
---

# Widgets in depth

> A widget is a small, self-contained view over one data source.

Widgets are declared in configuration and rendered by the runtime. This section explains the model behind them.

## The widget object

| Field | Required | Meaning |
| --- | :---: | --- |
| `type` | yes | Which renderer draws the widget. |
| `source` | yes | Where the data comes from. |
| `title` | no | Header text. |
| `span` | no | Width in grid columns. |

## In this section

1. [Creating widgets](./creating-widgets.md)
2. [Widget lifecycle](./widget-lifecycle.md)
3. [Styling](./styling/README.md)

---
title: Configuration file
toc_max_heading_level: 5
sidebar_position: 2
sidebar_custom_props:
  format: json
sidebar_class_name: config-reference
---

# widgets.config.json

## Top-level keys

| Key | Type | Required |
| --- | --- | --- |
| `title` | string | yes |
| `theme` | string | no |
| `grid` | object | no |
| `widgets` | array | yes |
| `refresh` | number | no |

### grid

#### grid.columns

Integer between 1 and 24.

##### Rounding

Values are rounded down.

#### grid.gap

Any CSS length.

### widgets

An array of [widget objects](../02-guides/widgets/widgets.md#the-widget-object).

## Precedence

Command line flags override the file, which overrides the defaults.

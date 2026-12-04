---
title: Configuration
description: Every project is configured by a single widgets.config.json file at its root.
toc_min_heading_level: 2
toc_max_heading_level: 3
---

# Configuration

Every project has a `widgets.config.json` at its root. The CLI creates one for you.

## Minimal file {#minimal}

```json title="widgets.config.json"
{
  "title": "My dashboard",
  "grid": { "columns": 12 },
  "widgets": []
}
```

## Options

### Layout options

| Option | Type | Default | Description |
| --- | --- | --- | --- |
| `grid.columns` | number | `12` | Number of grid columns. |
| `grid.gap` | string | `"1rem"` | Space between widgets. |
| `grid.dense` | boolean | `false` | Fill holes left by tall widgets. |

#### Responsive breakpoints

Breakpoints are not part of the table of contents of this page (it stops at level 3).

### Data options

| Option | Type | Default |
| --- | --- | --- |
| `refresh` | number (seconds) | `60` |
| `timezone` | string | `"UTC"` |

## Environment variables {#env-vars}

Values can reference environment variables with the `${NAME}` syntax inside JSON strings.

## Options

This second "Options" heading gets a de-duplicated anchor.

## Validation

Run `acme check` to validate the file. See the [full file reference](../04-reference/config-file.md#top-level-keys).

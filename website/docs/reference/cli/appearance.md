---
title: agentdoc appearance
description: The look of the published site (config/appearance).
sidebar_position: 29
sidebar_label: appearance
agentdoc_generated: "cli-help: agentdoc"
---
The look of the published site (config/appearance): get, set accent / neutral / radius / fonts / code theme / custom CSS, apply a preset, set the logo / dark logo / favicon from an image file, reset. The built-in themes (and theme extensions that inherit them) turn it into CSS variables; Google fonts are linked only when chosen. Writes print a plan unless --yes.

```bash
agentdoc appearance <get|set|preset|logo|reset> …
```

## Actions

| Action | Summary | Writes |
| --- | --- | --- |
| [`get`](#appearance-get) | Effective values (and which are explicit), the site theme. |  |
| [`set`](#appearance-set) | Change values (an empty value or null in --json resets a key). | yes |
| [`preset`](#appearance-preset) | List the presets, or apply one (keeps logo, favicon and custom CSS). | yes |
| [`logo`](#appearance-logo) | Set (≤ 200 KB PNG / JPEG / GIF / WebP / SVG / ICO) or remove the logo, dark-mode logo or favicon. | yes |
| [`reset`](#appearance-reset) | Back to the theme as shipped (keeps logo / favicon unless --branding). | yes (plan unless --yes) |

### appearance get {#appearance-get}

Effective values (and which are explicit), the site theme.

```bash
agentdoc appearance get
```

### appearance set {#appearance-set}

Change values (an empty value or null in --json resets a key).

```bash
agentdoc appearance set [--accent #rrggbb] [--neutral zinc|slate|stone|gray|neutral] [--radius none|sm|md|lg|xl] [--font <id>] [--heading-font <id>] [--code-theme <id>] [--custom-css <css|@file>] [--json <patch>] [--yes]
```

### appearance preset {#appearance-preset}

List the presets, or apply one (keeps logo, favicon and custom CSS).

```bash
agentdoc appearance preset [<id>] [--yes]
```

### appearance logo {#appearance-logo}

Set (≤ 200 KB PNG / JPEG / GIF / WebP / SVG / ICO) or remove the logo, dark-mode logo or favicon.

```bash
agentdoc appearance logo <image-file|--remove> [--kind logo|logo-dark|favicon] [--yes]
```

### appearance reset {#appearance-reset}

Back to the theme as shipped (keeps logo / favicon unless --branding).

```bash
agentdoc appearance reset [--branding] [--yes]
```

## Options

| Option | Value | Description |
| --- | --- | --- |
| `--site` | string | Registered site alias (default: $AGENTDOC_SITE, ./agentdoc.site.json, the project folder you are in, the only site, or `site use`). |
| `--dir` | string | Work on the local AgentDoc project in this folder (agentdoc.config.json) instead of a registered site. |
| `--as` | string | Act as this user (email or id) instead of the site's user. |
| `--yes` |  | Apply — only after the user confirmed the plan. |
| `--accent` | string | set: accent color (#rrggbb). |
| `--neutral` | string | set: gray scale (zinc, slate, stone, gray, neutral). |
| `--radius` | string | set: corner radius (none, sm, md, lg, xl). |
| `--font` | string | set: body font id (system, inter, source-serif-4… see appearance get). |
| `--heading-font` | string | set: headings font id. |
| `--code-theme` | string | set: code highlighting pair (github, vitesse, one, min, solarized, catppuccin, rose-pine…). |
| `--custom-css` | string | set: extra CSS (or @file.css). |
| `--json` | string | set: a JSON patch (&#123; "accent": "#0f766e", "radius": null }) or @file.json. |
| `--kind` | string | logo: logo (default), logo-dark or favicon. |
| `--remove` |  | logo: remove the image. |
| `--branding` |  | reset: also remove logo, dark logo and favicon. |

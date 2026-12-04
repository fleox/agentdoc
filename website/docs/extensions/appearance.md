---
title: Design of the published site
description: Accent color, grays, corners, fonts, code colors, logo, favicon and custom CSS of the published docs — from the admin, the CLI or an agent.
sidebar_position: 1
---

The **appearance** of a project controls how the published site looks, on top of its theme. It is stored in `.agentdoc/config/appearance.json` (only the values you set), so a project without it publishes the theme exactly as shipped.

| Value | Effect |
|---|---|
| `accent` | Links, active sidebar item, buttons. A full OKLCH scale is generated from it; light and dark mode each use a readable step (WCAG AA). |
| `neutral` | The gray scale of backgrounds, text and borders: `zinc`, `slate`, `stone`, `gray`, `neutral`. |
| `radius` | Corners: `none`, `sm`, `md`, `lg`, `xl`. |
| `font`, `headingFont` | `system` (no network request) or a Google font (`inter`, `source-serif-4`, `fraunces`…). Published pages link Google Fonts only when you pick one. |
| `codeTheme` | Code highlighting pair (light + dark): `github`, `github-dimmed`, `vitesse`, `one`, `min`, `solarized`, `catppuccin`, `rose-pine`, `everforest`, `material`, `gruvbox`, `night-owl`. |
| `logo`, `logoDark`, `favicon` | Images (PNG, JPEG, GIF, WebP, SVG, ICO; 200 KB max). Published under `theme-assets/brand/` and used instead of the navbar logo / favicon of the site config. |
| `customCss` | Plain CSS appended after the theme (50 KB max). |

Presets set every visual value at once (logo, favicon and custom CSS are kept): `default`, `ocean`, `forest`, `sunset`, `graphite`, `editorial`, `violet`.

## In the admin

**Settings → Design** edits every value with a live preview of a real page rendered by the publisher (pick the page and the color mode). Save, then publish. The admin itself takes the site's accent color.

## From the CLI

```bash
agentdoc appearance get
agentdoc appearance preset                       # list
agentdoc appearance preset editorial --yes
agentdoc appearance set --accent "#0f766e" --neutral slate --font inter --code-theme vitesse --yes
agentdoc appearance set --custom-css @brand.css --yes
agentdoc appearance logo ./logo.svg --yes
agentdoc appearance logo ./logo-dark.svg --kind logo-dark --yes
agentdoc appearance logo ./favicon.png --kind favicon --yes
agentdoc appearance reset --yes                  # keeps logo and favicon (--branding removes them)
```

Without `--yes` every write prints the plan (`needsConfirmation`).

## From an agent

The MCP server and the in-admin assistant expose `get_appearance`, `set_appearance` and `apply_appearance_preset`. Logos are set by the user, not by the model.

## How themes use it

A theme turns the appearance into CSS with its `appearanceCss(appearance)` hook. The built-in `default` and `minimal` themes (and the theme extensions that extend them) override their `--ad-*` CSS variables — `--ad-primary`, `--ad-bg`, `--ad-text`, `--ad-border`, `--ad-radius`, `--ad-font`, `--ad-font-heading`, `--ad-code-bg`… — for light and dark mode. Your custom CSS can use the same variables.

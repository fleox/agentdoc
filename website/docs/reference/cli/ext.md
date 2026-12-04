---
title: agentdoc ext
description: Extensions — themes (the published site's templates + CSS), MDX components (rendered at build time) and modules (publish hooks, admin settings page, AI tools),…
sidebar_position: 30
sidebar_label: ext
agentdoc_generated: "cli-help: agentdoc"
---
Extensions — themes (the published site's templates + CSS), MDX components (rendered at build time) and modules (publish hooks, admin settings page, AI tools), loaded at build time and in the admin, no rebuild of AgentDoc: new theme|component|module &lt;id> scaffolds a project (Vite, typings), check &lt;dir|zip> validates, loads it in a throw-away project and renders the demo site (exit 1 on errors), preview renders the demo site with it to a folder (+ screenshots with a local Chrome), pack builds the ZIP, install adds it to a project (plan first; installing runs code), list, enable / disable (--select a theme), uninstall, export.

```bash
agentdoc ext <new|check|preview|pack|install|list|enable|disable|uninstall|export> …
```

## Actions

| Action | Summary | Writes |
| --- | --- | --- |
| [`new`](#ext-new) | Scaffold a standalone extension project (package.json pinned to this CLI, vite.config.ts, tsconfig + runtime typings, src/index.tsx, src/style.css, README). | yes |
| [`check`](#ext-check) | Validate manifest, ids, apiVersion, sizes, imports; load the bundle in a throw-away project, report the theme / MDX components / hooks / AI tools / settings page it registers, smoke-call its AI tools and render the demo site. |  |
| [`preview`](#ext-preview) | Render the starter demo site with one theme and any components / modules into a folder (default ./extension-preview); --screenshots captures desktop + mobile PNGs with a local Chrome. | yes |
| [`pack`](#ext-pack) | ZIP manifest.json + bundle.js (+ style.css, client.js) for Settings → Extensions or `ext install`. | yes |
| [`install`](#ext-install) | Install or upgrade an extension on a project (the bundle is first loaded in a throw-away project; --force skips it). Prints the plan (id, version, author, upgrade, size) unless --yes. --select makes a theme the site theme. | yes (plan unless --yes) |
| [`list`](#ext-list) | Installed extensions with version, enabled state, selected theme and load status in this process. |  |
| [`enable`](#ext-enable) | Enable an installed extension; --select also makes a theme the site theme (plan unless --yes). | yes |
| [`disable`](#ext-disable) | Disable it without uninstalling (plan unless --yes). | yes |
| [`uninstall`](#ext-uninstall) | Remove an extension (a module's configuration is kept). Plan unless --yes. | yes (plan unless --yes) |
| [`export`](#ext-export) | Download an installed extension as its ZIP. |  |

### ext new {#ext-new}

Scaffold a standalone extension project (package.json pinned to this CLI, vite.config.ts, tsconfig + runtime typings, src/index.tsx, src/style.css, README).

```bash
agentdoc ext new <theme|component|module> <id> [--into <path>] [--name <name>] [--description <text>] [--author <name>] [--force]
```

### ext check {#ext-check}

Validate manifest, ids, apiVersion, sizes, imports; load the bundle in a throw-away project, report the theme / MDX components / hooks / AI tools / settings page it registers, smoke-call its AI tools and render the demo site.

```bash
agentdoc ext check [<dir|zip>] [--kind theme|component|module] [--no-call]
```

### ext preview {#ext-preview}

Render the starter demo site with one theme and any components / modules into a folder (default ./extension-preview); --screenshots captures desktop + mobile PNGs with a local Chrome.

```bash
agentdoc ext preview [<dir|zip>…] [--out <folder>] [--screenshots] [--color-scheme light|dark] [--page <path>]
```

### ext pack {#ext-pack}

ZIP manifest.json + bundle.js (+ style.css, client.js) for Settings → Extensions or `ext install`.

```bash
agentdoc ext pack [<dir>] [--out <file.zip>]
```

### ext install {#ext-install}

Install or upgrade an extension on a project (the bundle is first loaded in a throw-away project; --force skips it). Prints the plan (id, version, author, upgrade, size) unless --yes. --select makes a theme the site theme.

```bash
agentdoc ext install <zip|dir> [--dir <project> | --site <alias>] [--disabled] [--select] [--force] [--yes]
```

### ext list {#ext-list}

Installed extensions with version, enabled state, selected theme and load status in this process.

```bash
agentdoc ext list [--kind theme|component|module]
```

### ext enable {#ext-enable}

Enable an installed extension; --select also makes a theme the site theme (plan unless --yes).

```bash
agentdoc ext enable <id> [--select] [--yes]
```

### ext disable {#ext-disable}

Disable it without uninstalling (plan unless --yes).

```bash
agentdoc ext disable <id> [--yes]
```

### ext uninstall {#ext-uninstall}

Remove an extension (a module's configuration is kept). Plan unless --yes.

```bash
agentdoc ext uninstall <id> [--yes]
```

### ext export {#ext-export}

Download an installed extension as its ZIP.

```bash
agentdoc ext export <id> [--out <file.zip>]
```

## Options

| Option | Value | Description |
| --- | --- | --- |
| `--site` | string | Registered site alias (default: $AGENTDOC_SITE, ./agentdoc.site.json, the project folder you are in, the only site, or `site use`). |
| `--dir` | string | Work on the local AgentDoc project in this folder (agentdoc.config.json) instead of a registered site. |
| `--as` | string | Act as this user (email or id) instead of the site's user. |
| `--yes` |  | Apply — only after the user confirmed the plan. |
| `--into` | string | new: target folder (default: ./&lt;id>). |
| `--name` | string | new: display name. |
| `--description` | string | new: one-sentence description. |
| `--author` | string | new: author shown in the install plan and Settings → Extensions. |
| `--force` |  | new: write into a non-empty folder. install: skip the trial load (ext check). |
| `--kind` | string | check: expected kind. list: only themes, components or modules. |
| `--no-call` |  | check: don't smoke-call the AI tools on the demo project. |
| `--out` | string | preview: output folder (default ./extension-preview). pack / export: ZIP path (default: &lt;dir>/&lt;id>-&lt;version>.zip, ./&lt;id>-&lt;version>.zip). |
| `--screenshots` |  | preview: capture desktop and mobile screenshots with a local Chrome / Chromium / Edge (CHROME_PATH) into &lt;out>/.screenshots. |
| `--color-scheme` | string | preview: light (default) or dark for the screenshots. |
| `--page` | string (repeatable) | preview: site path(s) to screenshot (default: the docs home and the components demo page). |
| `--disabled` |  | install: install it disabled. |
| `--select` |  | install / enable: make this theme the site theme (site config theme.id). |

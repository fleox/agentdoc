# Test, preview, pack, install, debug

## The loop

```bash
npm run typecheck                                                    # tsc against types/agentdoc-runtime.d.ts
npm run build                                                        # vite build: dist/bundle.js
python3 <skill dir>/scripts/agentdoc.py ext check . --json            # what AgentDoc will load
python3 <skill dir>/scripts/agentdoc.py ext preview . --out preview --screenshots --json
```

`ext check` reads `manifest.json` + `dist/bundle.js` (+ `src/style.css`, `src/client.js` when the manifest declares them) from a project, the files from an unpacked folder, or a ZIP. Then:

| Field | Meaning |
|---|---|
| `data.valid` | false: AgentDoc would refuse or fail to load it (exit code 1) |
| `data.errors[]` | `{ code, message, hint }`: `manifest`, `incompatibleApi`, `imports`, `noDefaultExport`, `devJsx`, `tooLarge`, `missingStyle`, `missingClient`, `notBuilt`, `load` (the bundle threw or its export is wrong), `render` (a page failed to render), `empty` |
| `data.warnings[]` | `author`, `description`, `css` (remote @import, tags), `client`, `hooks` (unknown hook names), `toolName`, `toolDescription`, `toolCall`, `render`, `ignored` |
| `data.registered` | `theme`, `components`, `filters`, `actions`, `aiTools`, `routes`, `settingsPage` |
| `data.toolCalls` | AI tools without required inputs, called once with `{}` on the demo project |
| `data.demo` | pages / files / warnings of the demo site rendered with the extension |

## Preview and screenshots

`ext preview <dir|zip>… --out <folder>` writes the complete demo site (starter content, your theme selected, a `/docs/extension-demo` page using every component, your module hooks applied). Combine a theme with components: `ext preview ./theme ./components --out preview`. `--screenshots` captures desktop and mobile PNGs of the docs home and the demo page (or `--page /docs/x`, repeatable) with a local Chrome / Chromium / Edge (`CHROME_PATH` to point at one); `--color-scheme dark` for dark mode. Read the PNGs before reporting success.

## Pack and install

```bash
python3 <skill dir>/scripts/agentdoc.py ext pack . --json
python3 <skill dir>/scripts/agentdoc.py ext install acme-0.1.0.zip --dir ../docs --json
python3 <skill dir>/scripts/agentdoc.py ext install acme-0.1.0.zip --dir ../docs --yes --json
python3 <skill dir>/scripts/agentdoc.py ext list --dir ../docs --json
```

- The plan shows id, kind, version, author, `mode` (install / upgrade with `from`), sizes (client.js runs on every page) and the trust warning. Show it and ask before `--yes`.
- `ext install` trial-loads the bundle first; when that fails it answers `invalid-package` and changes nothing (`--force` skips the trial).
- After `--yes`, `data.load.status` is `loaded` when the bundle ran in the CLI.
- Admin alternative: Settings, Extensions, drop the ZIP, review, tick "I trust the author", Install.

## Debug

- `ext list` shows `load: error` and `loadError` for a broken bundle. Builds print `note: extension <id> failed to load: …` on stderr and continue without it.
- `AGENTDOC_SAFE=1` skips every extension for one CLI run; `?safe=1` does the same in the admin.
- A component that renders nothing: check `ext check` → `registered.components` and the demo page; `lint` reports pages using tags no installed extension provides (`unsupported-mdx`).
- Same version re-installed: the plan warns; bump `version`.

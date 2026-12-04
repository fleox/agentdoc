# Module recipes

A module adds behaviour: publish hooks that change every built page, an admin settings page backed by module configuration, AI tools, and optionally MDX components and site CSS / JS.

## Anatomy

```tsx
import { defineModule, escapeHtml, ops, type OpsContext } from "@agent-doc/runtime";

export default defineModule({
  id: "acme-banner",
  apiVersion: "1.0.0",
  register(api) {
    api.addFilter("page.bodyEnd", (html, info) => {
      if (info.kind !== "doc") return html;
      const cfg = ops.getModuleConfig<{ text?: string }>(info.ctx as OpsContext, "acme-banner") ?? {};
      return [...html, `<aside class="acme-banner">${escapeHtml(cfg.text ?? "Beta")}</aside>`];
    });
  },
  settingsPage: SettingsPage,     // Settings, Extensions, the module
  aiTools: [/* … */],
  components: {/* MDX components, like a component extension */},
  css: ".acme-banner { color: var(--ad-primary); }",
});
```

## Publish hooks (filters)

Every build (admin publish and preview, `agentdoc build` / `publish`, CI) applies them. Return the new value (sync or async).

| Hook | Value | Info |
|---|---|---|
| `markdown.source` | the Markdown body of a doc / blog post / page (no front matter) | `{ kind, id, locale, version, ctx }` |
| `page.head` | `string[]` of HTML tags added before `</head>` | `{ file, path, kind, locale, ref, preview, ctx }` |
| `page.bodyEnd` | `string[]` of HTML added before `</body>` | same |
| `page.html` | the final HTML document | same |
| `publish.extraFiles` | `Record<path, string \| Uint8Array>` of extra site files (never overwrite generated ones) | `{ site: { title, url, baseUrl }, existing, preview, ctx }` |

`kind` is the route kind: doc, generatedIndex, blogPost, blogList, page, search, notFound, tag, tagsList. Redirect pages are skipped. `preview` is true for the admin's single-page preview.

Actions (`api.addAction`) follow docs events: `doc.created`, `doc.updated`, `doc.deleted`, `doc.moved`, `site.published`, `config.updated` (first argument: the ops context).

## Module configuration

`ops.getModuleConfig(ctx, id)` / `ops.setModuleConfig(ctx, id, value)` read and write `config/modules` (`.agentdoc/config/modules.json`, in git): JSON up to 256 KB, no secrets (refused). Admins write; every role reads. Changes reach the site on the next publish.

## Settings page (admin only)

```tsx
import { useEffect, useState } from "react";
import { Button, FieldRow, Input, ops, runOp, SectionCard, useModuleConfig, useOps } from "@agent-doc/runtime";

function SettingsPage() {
  const ctx = useOps();
  const stored = useModuleConfig<{ text?: string }>("acme-banner");
  const [text, setText] = useState(stored?.text ?? "");
  useEffect(() => setText(stored?.text ?? ""), [stored?.text]);
  return (
    <SectionCard title="Banner">
      <FieldRow label="Text"><Input value={text} onChange={(e) => setText(e.target.value)} /></FieldRow>
      <Button variant="primary" onClick={() => void runOp(() => ops.setModuleConfig(ctx, "acme-banner", { text }), { success: "Saved" })}>Save</Button>
    </SectionCard>
  );
}
```

UI kit and hooks (`Button`, `Input`, `SectionCard`, `useOps`, `useModuleConfig`…) exist only in the admin; the CLI loads the same bundle without rendering admin pages.

## AI tools

```ts
{
  name: "acme_banner_settings",                  // snake_case, prefixed with the module id
  description: "Read the banner shown at the end of every doc page (text, pages).",
  inputSchema: { type: "object", properties: {} },
  mutating: false,
  handler: (ctx) => ({ config: ops.getModuleConfig(ctx, "acme-banner") ?? {} }),
}
```

They appear in MCP `tools/list`, the in-admin assistant and `agentdoc tools list` while the module is enabled and loaded.

## Example: feedback

`external/modules/feedback` in the AgentDoc repository: a "Was this page helpful?" widget at the end of the article of every doc page (`page.html`), `client.js` handling the buttons (optionally posting to an https endpoint the user owns), a settings page and the `feedback_settings` AI tool.

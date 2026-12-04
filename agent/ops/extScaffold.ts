import { copyFileSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { EXTENSION_API_VERSION, RUNTIME_SPECIFIERS } from "../../src/extensions/api";
import { EXTENSION_ID_RE, RESERVED_EXTENSION_IDS } from "../../src/extensions/package";
import type { ExtensionKind } from "../../src/extensions/types";
import { CliError } from "../output";
import { ownPackageRoot, packageRoot, PACKAGE_NAME, readVersionInfo } from "../paths";

// `agentdoc ext new theme|component|module <id>` (adapted from AgentCRM
// agent/ops/extScaffold.ts) — a standalone extension project (its own
// package.json, Vite build, typings copied from the CLI's
// types/agentdoc-runtime.d.ts) that builds to dist/bundle.js and packs to
// the ZIP the admin / `ext install` installs. Mirror of external/ (the
// shipped examples: paper, api-endpoint, feedback).

export interface ScaffoldOptions {
  kind: ExtensionKind;
  id: string;
  dir: string;
  name?: string;
  description?: string;
  author?: string;
}

export interface ScaffoldResult {
  kind: ExtensionKind;
  id: string;
  dir: string;
  files: string[];
  next: string[];
}

// Generated sources start lines with `${IMPORT}` so the CLI bundle has no
// line that looks like a bare import (agent/bundle.test.ts).
const IMPORT = "import";

// Same majors as the AgentDoc build (React 18, Vite 6). TypeScript 5:
// react-i18next 15 declares an (optional) peer typescript@^5.
const DEV_DEPENDENCIES: Record<string, string> = {
  "@types/react": "^18.3.31",
  react: "^18.3.1",
  typescript: "^5.9.3",
  vite: "^6.4.5",
};

export function titleOf(id: string): string {
  return id
    .split("-")
    .filter(Boolean)
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join(" ");
}

export function componentNameOf(id: string): string {
  return id
    .split("-")
    .filter(Boolean)
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join("")
    .replace(/^[^A-Z]+/, "") || "MyComponent";
}

function viteConfig(entry: string): string {
  return `// Vite config of an AgentDoc extension. What matters:
//   1. Library mode, ONE ESM file dist/bundle.js default-exporting
//      defineTheme / defineComponents / defineModule({...}).
//   2. The runtime specifiers stay external: AgentDoc (admin or CLI) maps
//      them to its own React and theme helpers. Never bundle react.
//   3. inlineDynamicImports: only bundle.js is loaded (chunks would 404).
//   4. Production JSX (the host doesn't provide react/jsx-dev-runtime).
${IMPORT} { defineConfig } from "vite";

export const RUNTIME_EXTERNALS = ${JSON.stringify(RUNTIME_SPECIFIERS)};

export default defineConfig({
  esbuild: { jsx: "automatic", jsxDev: false },
  define: { "process.env.NODE_ENV": JSON.stringify("production") },
  logLevel: "warn",
  build: {
    lib: { entry: ${JSON.stringify(entry)}, formats: ["es"], fileName: () => "bundle.js" },
    outDir: "dist",
    emptyOutDir: true,
    sourcemap: false,
    minify: true,
    rollupOptions: { external: RUNTIME_EXTERNALS, output: { inlineDynamicImports: true } },
  },
});
`;
}

const TSCONFIG = {
  compilerOptions: {
    target: "ES2022",
    lib: ["ES2022", "DOM", "DOM.Iterable"],
    module: "ESNext",
    moduleResolution: "Bundler",
    jsx: "react-jsx",
    strict: true,
    noUnusedLocals: true,
    noUnusedParameters: true,
    noEmit: true,
    isolatedModules: true,
    skipLibCheck: true,
    resolveJsonModule: true,
    types: [],
    // The public typings of the runtime API, copied from the agentdoc CLI.
    paths: { "@agent-doc/runtime": ["./types/agentdoc-runtime.d.ts"] },
  },
  include: ["src", "types"],
};

function themeSource(id: string, name: string, description: string): string {
  return `// ${name} — an AgentDoc theme for the PUBLISHED docs site.
// It extends the built-in "default" theme (navbar, sidebar, footer, blog,
// search, color mode are inherited) and replaces the templates it lists.
// Templates are React components rendered to static HTML at build time:
// they receive serializable props only (resolved sidebar, TOC, HTML body…).
// Styles: src/style.css (packed as style.css, appended to the theme CSS).
${IMPORT} { defineTheme, RawHtml, t, TocList, type DocTemplateProps } from "@agent-doc/runtime";

function Doc(p: DocTemplateProps) {
  const toc = p.hideToc ? [] : p.toc;
  return (
    <div className="${id}-doc">
      <article className="markdown">
        {p.breadcrumbs.length > 1 ? <p className="${id}-crumbs">{p.breadcrumbs.map((c) => c.label).join(" / ")}</p> : null}
        {p.showTitle ? <h1>{p.title}</h1> : null}
        <RawHtml html={p.html} />
        {p.next ? (
          <p className="${id}-next">
            <a href={p.next.permalink}>{t(p.site, "theme.docs.paginator.next")}: {p.next.title} →</a>
          </p>
        ) : null}
      </article>
      {toc.length ? (
        <aside className="${id}-toc">
          <TocList items={toc} />
        </aside>
      ) : null}
    </div>
  );
}

export default defineTheme({
  id: ${JSON.stringify(id)},
  apiVersion: ${JSON.stringify(EXTENSION_API_VERSION)},
  name: ${JSON.stringify(name)},
  description: ${JSON.stringify(description)},
  extends: "default",
  templates: { doc: Doc },
  // Suggested appearance (the project's own values win): accent, fonts, code theme…
  appearanceDefaults: { accent: "#0f766e", radius: "lg", codeTheme: "vitesse" },
});
`;
}

function themeCss(id: string): string {
  return `/* ${id} — appended after the default theme stylesheet. Use the --ad-* variables
   (--ad-primary, --ad-bg, --ad-text, --ad-border, --ad-radius, --ad-font…): the
   project's appearance (Settings → Appearance) sets them. */
.${id}-doc { display: grid; grid-template-columns: minmax(0, 1fr); gap: 2rem; max-width: 1200px; width: 100%; margin: 0 auto; padding: 2rem 1.5rem 4rem; }
@media (min-width: 1100px) { .${id}-doc { grid-template-columns: minmax(0, 1fr) 14rem; } }
.${id}-crumbs { color: var(--ad-text-muted); font-size: 0.9rem; }
.${id}-toc { position: sticky; top: calc(var(--ad-navbar-height) + 1rem); align-self: start; font-size: 0.9rem; border-left: 2px solid var(--ad-border); padding-left: 1rem; }
.${id}-toc ul { list-style: none; padding-left: 0.75rem; margin: 0; }
.${id}-next { margin-top: 3rem; font-weight: 600; }
`;
}

function componentSource(id: string, name: string): string {
  const tag = componentNameOf(id);
  return `// ${name} — AgentDoc MDX components, rendered at build time to STATIC
// HTML (nothing runs on the reader's side unless you ship client.js).
// Usage in a doc:
//
//   <${tag} title="Heads up" tone="info">Some **Markdown** here.</${tag}>
//
// Attributes are inert literals (never evaluated): read them with
// attrString / attrBool, escape everything you output (escapeHtml).
${IMPORT} { attrString, defineComponents, escapeAttr, escapeHtml, type MdxComponentNode, type MdxRenderApi } from "@agent-doc/runtime";

const TONES = ["info", "success", "warning"];

function render(node: MdxComponentNode, api: MdxRenderApi): string {
  const title = attrString(node.attrs, "title");
  const tone = attrString(node.attrs, "tone") ?? "info";
  if (!TONES.includes(tone)) api.report({ rule: "unsupported-mdx", message: \`<${tag} tone="\${tone}">: use one of \${TONES.join(", ")}.\`, line: node.line });
  const body = api.renderChildren(node.children);
  return (
    \`<div class="${id} ${id}--\${escapeAttr(TONES.includes(tone) ? tone : "info")}">\` +
    (title ? \`<p class="${id}-title">\${escapeHtml(title)}</p>\` : "") +
    \`<div class="${id}-body">\${body}</div></div>\`
  );
}

export default defineComponents({
  id: ${JSON.stringify(id)},
  apiVersion: ${JSON.stringify(EXTENSION_API_VERSION)},
  components: {
    ${tag}: { kind: "block", render },
  },
});
`;
}

function componentCss(id: string): string {
  return `/* ${id} — published with the site (theme-assets/<theme>.css). Use the --ad-* variables. */
.${id} { margin: 1.25rem 0; padding: 0.9rem 1.1rem; border: 1px solid var(--ad-border); border-left: 4px solid var(--ad-primary); border-radius: var(--ad-radius); background: var(--ad-bg-soft); }
.${id}--success { border-left-color: var(--ad-tip); }
.${id}--warning { border-left-color: var(--ad-warning); }
.${id}-title { margin: 0 0 0.4rem; font-weight: 700; }
.${id}-body > :last-child { margin-bottom: 0; }
`;
}

function moduleSource(id: string, name: string): string {
  const tool = `${id.replace(/-/g, "_")}_summary`.slice(0, 64);
  return `// ${name} — an AgentDoc module extension.
//   - publish hook \`page.bodyEnd\`: a small note at the end of every doc page
//     (static HTML, configured in Settings → Extensions → ${name}),
//   - a settings page editing the module configuration (config/modules),
//   - an AI tool \`${tool}\` (MCP, in-admin assistant, \`agentdoc tools\`).
// Other hooks: page.head, page.html, markdown.source, publish.extraFiles.
${IMPORT} { useEffect, useState } from "react";
${IMPORT} { Button, defineModule, escapeHtml, FieldRow, Input, ops, runOp, SectionCard, useModuleConfig, useOps, type OpsContext } from "@agent-doc/runtime";

const ID = ${JSON.stringify(id)};

interface Config {
  note?: string;
}

function readConfig(ctx: OpsContext): Config {
  return ops.getModuleConfig<Config>(ctx, ID) ?? {};
}

function SettingsPage() {
  const ctx = useOps();
  const stored = useModuleConfig<Config>(ID);
  const [note, setNote] = useState(stored?.note ?? "");
  useEffect(() => setNote(stored?.note ?? ""), [stored?.note]);
  return (
    <SectionCard title=${JSON.stringify(name)} description="Shown at the end of every doc page of the published site.">
      <FieldRow label="Note">
        <Input value={note} placeholder="Found a mistake? Tell us." onChange={(e) => setNote(e.target.value)} />
      </FieldRow>
      <Button variant="primary" onClick={() => void runOp(() => ops.setModuleConfig(ctx, ID, { note }), { success: "Saved — republish to update the site." })}>
        Save
      </Button>
    </SectionCard>
  );
}

export default defineModule({
  id: ID,
  apiVersion: ${JSON.stringify(EXTENSION_API_VERSION)},
  settingsPage: SettingsPage,
  register(api) {
    api.addFilter("page.bodyEnd", (html, info) => {
      if (info.kind !== "doc") return html;
      const note = readConfig(info.ctx as OpsContext).note?.trim() || "Found a mistake? Tell us.";
      return [...html, \`<p class="${id}-note">\${escapeHtml(note)}</p>\`];
    });
  },
  aiTools: [
    {
      name: ${JSON.stringify(tool)},
      description: "Example tool of the ${id} extension: its configuration and how many doc pages show its note.",
      inputSchema: { type: "object", properties: {} },
      mutating: false,
      handler: (ctx) => ({ config: readConfig(ctx), docPages: ops.listDocs(ctx).length }),
    },
  ],
});
`;
}

function moduleCss(id: string): string {
  return `/* ${id} — published with the site. */
.${id}-note { max-width: 52rem; margin: 2rem auto; padding: 0.75rem 1rem; border-top: 1px solid var(--ad-border); color: var(--ad-text-muted); font-size: 0.9rem; }
`;
}

function readme(kind: ExtensionKind, id: string, name: string, cliVersion: string): string {
  const cli = `npx -y ${PACKAGE_NAME}@${cliVersion}`;
  const entry = kind === "component" ? "src/index.ts" : "src/index.tsx";
  return `# ${name}

An AgentDoc ${kind} extension (\`${id}\`).

## Develop

\`\`\`bash
npm install
npm run typecheck     # against types/agentdoc-runtime.d.ts (the runtime API)
npm run build         # → dist/bundle.js
npm run check         # validates, loads it like AgentDoc does and renders the demo site
npm run preview       # renders the demo site with it into ./preview (add --screenshots)
npm run pack          # → ${id}-<version>.zip
\`\`\`

Install it on a docs project (shows a plan first — installing runs this code
whenever the site is built or the admin is opened):

\`\`\`bash
${cli} ext install . --dir <project>
${cli} ext install . --dir <project> --yes
\`\`\`

Or upload the ZIP in the admin: Settings → Extensions.

## Files

- \`manifest.json\` — id, kind, name, version (bump it for every release), apiVersion, description, style${kind === "module" ? ", client" : ""}.
- \`${entry}\` — the default export (\`${kind === "theme" ? "defineTheme" : kind === "component" ? "defineComponents" : "defineModule"}({...})\`).
- \`src/style.css\` — CSS published with the site (packed as style.css).
- \`types/agentdoc-runtime.d.ts\` — the runtime API typings (copied from the CLI).
- \`vite.config.ts\` — keeps react, react-dom, react-i18next and @agent-doc/runtime external (AgentDoc provides them).
`;
}

export function scaffoldExtension(opts: ScaffoldOptions): ScaffoldResult {
  const { kind, id, dir } = opts;
  if (!EXTENSION_ID_RE.test(id)) throw new CliError("usage", `Invalid id "${id}".`, "3–50 characters: lowercase letters, digits and dashes, starting with a letter (e.g. my-theme).", 2);
  if (RESERVED_EXTENSION_IDS.includes(id)) throw new CliError("usage", `"${id}" is reserved (built-in theme, admin feature or reserved word).`, `Pick another id, e.g. acme-${id}.`, 2);
  const name = opts.name?.trim() || titleOf(id);
  const description =
    opts.description?.trim() || (kind === "theme" ? `${name}: a theme for AgentDoc sites.` : kind === "component" ? `${name}: MDX components for AgentDoc docs.` : `${name}: a publish hook, a settings page and an AI tool for AgentDoc.`);
  const cliVersion = readVersionInfo().version;
  const typings = [join(packageRoot(), "types", "agentdoc-runtime.d.ts"), join(ownPackageRoot(), "types", "agentdoc-runtime.d.ts")].find((p) => existsSync(p)) ?? join(ownPackageRoot(), "types", "agentdoc-runtime.d.ts");
  if (!existsSync(typings)) throw new CliError("internal", `types/agentdoc-runtime.d.ts not found next to the CLI (${typings}).`);

  const manifest: Record<string, unknown> = {
    id,
    kind,
    name,
    version: "0.1.0",
    apiVersion: EXTENSION_API_VERSION,
    description,
    ...(opts.author ? { author: opts.author } : {}),
    entry: "bundle.js",
    style: "style.css",
    icon: kind === "theme" ? "Palette" : kind === "component" ? "Blocks" : "Puzzle",
  };
  const cli = `npx -y ${PACKAGE_NAME}@${cliVersion}`;
  const pkg = {
    name: id,
    version: "0.1.0",
    private: true,
    type: "module",
    description,
    scripts: {
      build: "vite build",
      typecheck: "tsc --noEmit",
      check: `${cli} ext check .`,
      preview: `${cli} ext preview . --out preview`,
      pack: `${cli} ext pack .`,
    },
    devDependencies: DEV_DEPENDENCIES,
  };
  const entry = kind === "component" ? "src/index.ts" : "src/index.tsx";
  const files: Record<string, string> = {
    "package.json": JSON.stringify(pkg, null, 2) + "\n",
    "manifest.json": JSON.stringify(manifest, null, 2) + "\n",
    "vite.config.ts": viteConfig(entry),
    "tsconfig.json": JSON.stringify(TSCONFIG, null, 2) + "\n",
    "README.md": readme(kind, id, name, cliVersion),
    ".gitignore": "node_modules/\ndist/\npreview/\n*.zip\n",
    [entry]: kind === "theme" ? themeSource(id, name, description) : kind === "component" ? componentSource(id, name) : moduleSource(id, name),
    "src/style.css": kind === "theme" ? themeCss(id) : kind === "component" ? componentCss(id) : moduleCss(id),
  };
  for (const [rel, content] of Object.entries(files)) {
    const abs = join(dir, rel);
    mkdirSync(dirname(abs), { recursive: true });
    writeFileSync(abs, content);
  }
  mkdirSync(join(dir, "types"), { recursive: true });
  copyFileSync(typings, join(dir, "types", "agentdoc-runtime.d.ts"));
  return {
    kind,
    id,
    dir,
    files: [...Object.keys(files), "types/agentdoc-runtime.d.ts"].sort(),
    next: [`cd ${dir}`, "npm install", "npm run build", `${cli} ext check .`, `${cli} ext preview . --out preview   (demo site with the extension; --screenshots with a local Chrome)`, `${cli} ext install . --dir <project>   (plan; add --yes once the user agrees)`],
  };
}

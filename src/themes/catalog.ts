// A light mirror of the theme registry (./index.ts): what the admin shell
// and src/ops/appearance.ts need to know about themes — ids, names, the
// resolved site theme and its appearance defaults — without importing the
// themes themselves (templates, stylesheets: the renderer, kept out of the
// admin's main chunk). ./index.ts registerTheme / unregisterTheme keep it
// in sync; catalog.test.ts checks it against the real registry.

import type { SiteAppearance } from "../appearance/types";

export interface ThemeSummary {
  id: string;
  name: string;
  version: string;
  description?: string;
}

interface Entry extends ThemeSummary {
  appearanceDefaults?: Partial<SiteAppearance>;
}

const FALLBACK_ID = "default";
// The built-in themes (no appearance defaults).
const known = new Map<string, Entry>([
  [
    "default",
    {
      id: "default",
      name: "Default",
      version: "1.0.0",
      description: "Docusaurus-classic layout: navbar, collapsible docs sidebar, table of contents, breadcrumbs, prev / next, dark mode.",
    },
  ],
  ["minimal", { id: "minimal", name: "Minimal", version: "1.0.0", description: "A single readable column with a slim header — no sidebar chrome." }],
]);

export function recordTheme(entry: Entry): void {
  known.set(entry.id, {
    id: entry.id,
    name: entry.name,
    version: entry.version,
    ...(entry.description !== undefined ? { description: entry.description } : {}),
    ...(entry.appearanceDefaults ? { appearanceDefaults: entry.appearanceDefaults } : {}),
  });
}

export function forgetTheme(id: string): void {
  if (id !== FALLBACK_ID) known.delete(id);
}

/** Same list as `listThemes()` of ./index.ts. */
export function listThemeSummaries(): ThemeSummary[] {
  return [...known.values()].map((t) => ({ id: t.id, name: t.name, version: t.version, description: t.description }));
}

/** The theme `getTheme(id)` resolves to (unknown ids → default) and its appearance defaults. */
export function themeAppearance(id?: string | null): { id: string; appearanceDefaults?: Partial<SiteAppearance> } {
  const entry = (id && known.get(id)) || known.get(FALLBACK_ID)!;
  return entry.appearanceDefaults ? { id: entry.id, appearanceDefaults: entry.appearanceDefaults } : { id: entry.id };
}

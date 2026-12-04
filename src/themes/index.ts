// Theme registry. Built-ins: default, minimal. Extensions register more
// with `registerTheme()`; unknown ids fall back to the default theme.

import { defaultTheme } from "./default";
import { minimalTheme } from "./minimal";
import type { ThemeManifest } from "./types";
import { forgetTheme, recordTheme } from "./catalog";

export type * from "./types";
export { themeStrings, interpolate, plural, EN_STRINGS, FR_STRINGS } from "./strings";

const themes = new Map<string, ThemeManifest>([
  [defaultTheme.id, defaultTheme],
  [minimalTheme.id, minimalTheme],
]);

export const DEFAULT_THEME_ID = "default";

export function registerTheme(manifest: ThemeManifest): void {
  if (!manifest.id || !/^[a-z0-9][a-z0-9-]*$/.test(manifest.id)) throw new Error(`Invalid theme id: ${manifest.id}`);
  themes.set(manifest.id, manifest);
  recordTheme(manifest);
}

export function unregisterTheme(id: string): void {
  if (id !== DEFAULT_THEME_ID) {
    themes.delete(id);
    forgetTheme(id);
  }
}

/** The theme with this id, or the default theme when unknown. */
export function getTheme(id?: string | null): ThemeManifest {
  return (id && themes.get(id)) || themes.get(DEFAULT_THEME_ID)!;
}

export function hasTheme(id: string): boolean {
  return themes.has(id);
}

export function listThemes(): { id: string; name: string; version: string; description?: string }[] {
  return [...themes.values()].map((t) => ({ id: t.id, name: t.name, version: t.version, description: t.description }));
}

export { defaultTheme, minimalTheme };

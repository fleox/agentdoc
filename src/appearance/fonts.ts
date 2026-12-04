// Font choices for the published site. `system` is the theme's own stack
// (no network request); the others are Google Fonts, loaded with a <link>
// to fonts.googleapis.com ONLY when the project picks one. Adapted from
// AgentCRM src/appearance/fonts.ts (+ serif and mono families for docs).

export interface FontDef {
  id: string;
  label: string;
  // CSS font-family value.
  family: string;
  // Google Fonts family name ("Inter", "IBM Plex Sans"); absent = local.
  google?: string;
  kind: "sans" | "serif" | "mono";
}

const SANS = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const SERIF = 'Georgia, Cambria, "Times New Roman", serif';

export const SYSTEM_FONT_STACK = `system-ui, -apple-system, "Segoe UI", Roboto, Ubuntu, Cantarell, "Noto Sans", sans-serif`;

function google(id: string, name: string, kind: FontDef["kind"] = "sans"): FontDef {
  return { id, label: name, family: `"${name}", ${kind === "serif" ? SERIF : SANS}`, google: name, kind };
}

export const FONTS: readonly FontDef[] = [
  { id: "system", label: "System (default)", family: SYSTEM_FONT_STACK, kind: "sans" },
  { id: "system-serif", label: "System serif", family: SERIF, kind: "serif" },
  google("inter", "Inter"),
  google("geist", "Geist"),
  google("roboto", "Roboto"),
  google("open-sans", "Open Sans"),
  google("lato", "Lato"),
  google("source-sans-3", "Source Sans 3"),
  google("ibm-plex-sans", "IBM Plex Sans"),
  google("dm-sans", "DM Sans"),
  google("manrope", "Manrope"),
  google("work-sans", "Work Sans"),
  google("plus-jakarta-sans", "Plus Jakarta Sans"),
  google("figtree", "Figtree"),
  google("outfit", "Outfit"),
  google("nunito-sans", "Nunito Sans"),
  google("space-grotesk", "Space Grotesk"),
  google("source-serif-4", "Source Serif 4", "serif"),
  google("newsreader", "Newsreader", "serif"),
  google("fraunces", "Fraunces", "serif"),
  google("lora", "Lora", "serif"),
  google("merriweather", "Merriweather", "serif"),
  google("ibm-plex-serif", "IBM Plex Serif", "serif"),
];

export const DEFAULT_FONT = "system";

export function findFont(id: string | undefined): FontDef {
  return FONTS.find((f) => f.id === id) ?? FONTS[0];
}

export const GOOGLE_FONTS_ORIGIN = "https://fonts.googleapis.com";

// One stylesheet URL for the Google fonts among `ids` (weights used by the
// themes), or null when they are all local.
export function googleFontsHref(ids: (string | undefined)[]): string | null {
  const families = [...new Set(ids.map((id) => findFont(id)).filter((f) => f.google).map((f) => f.google!))];
  if (!families.length) return null;
  const q = families.map((name) => `family=${encodeURIComponent(name).replace(/%20/g, "+")}:wght@400;500;600;700`).join("&");
  return `${GOOGLE_FONTS_ORIGIN}/css2?${q}&display=swap`;
}

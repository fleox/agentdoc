// Appearance of the PUBLISHED site (doc `config/appearance`, file
// `.agentdoc/config/appearance.json`): accent color, neutral grays, corner
// radius, fonts, code highlighting theme, logo / favicon, custom CSS.
// Themes turn it into CSS (ThemeManifest.appearanceCss); the admin reuses
// the accent. Adapted from AgentCRM src/appearance/types.ts (SHARED.md).
//
// Only explicit values are stored: a project without the doc publishes
// exactly what the theme ships.

export const NEUTRALS = ["zinc", "slate", "stone", "gray", "neutral"] as const;
export type NeutralName = (typeof NEUTRALS)[number];

export const RADII = ["none", "sm", "md", "lg", "xl"] as const;
export type RadiusName = (typeof RADII)[number];

export const RADIUS_PX: Record<RadiusName, number> = { none: 0, sm: 4, md: 8, lg: 12, xl: 16 };

export interface SiteAppearance {
  // Preset the values came from ("default", "ocean"… or "custom").
  preset: string;
  // Accent color "#rrggbb" (links, active sidebar item, buttons). A full
  // OKLCH scale is generated from it; light / dark pick readable steps.
  accent: string;
  neutral: NeutralName;
  radius: RadiusName;
  // Font ids (src/appearance/fonts.ts). headingFont defaults to font.
  font: string;
  headingFont?: string;
  // Code highlighting pair id (src/appearance/codeThemes.ts).
  codeTheme: string;
  // Image data URLs (≤ 200 KB) — published as theme-assets/brand/*.
  logo?: string;
  logoDark?: string;
  favicon?: string;
  // Extra CSS appended after the theme (≤ 50 KB, plain CSS).
  customCss?: string;
}

// What is stored: only explicit values.
export interface AppearanceDoc extends Partial<SiteAppearance> {
  id: "appearance";
  updatedAt?: number;
  updatedBy?: string;
}

export type AppearancePatch = { [K in keyof SiteAppearance]?: SiteAppearance[K] | null };

export interface AppearancePreset {
  id: string;
  name: string;
  description: string;
  values: Partial<SiteAppearance>;
}

export const APPEARANCE_DOC_ID = "appearance";
export const MAX_IMAGE_BYTES = 200 * 1024;
export const MAX_CUSTOM_CSS = 50 * 1024;
// The default theme's own primary (src/themes/default/style.ts).
export const DEFAULT_ACCENT = "#2563eb";

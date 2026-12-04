// Built-in appearance presets for docs sites. A preset is a full set of
// visual values (applying one replaces accent, grays, radius, fonts and code
// theme; logo, favicon and custom CSS are kept).

import type { AppearancePreset } from "./types";
import { DEFAULT_ACCENT } from "./types";

export const PRESETS: readonly AppearancePreset[] = [
  {
    id: "default",
    name: "Default",
    description: "The theme as shipped: blue accent, neutral grays, GitHub code colors.",
    values: { accent: DEFAULT_ACCENT, neutral: "gray", radius: "md", font: "system", codeTheme: "github" },
  },
  {
    id: "ocean",
    name: "Ocean",
    description: "Cool slate grays, a teal-blue accent, rounder corners.",
    values: { accent: "#0891b2", neutral: "slate", radius: "lg", font: "inter", codeTheme: "github-dimmed" },
  },
  {
    id: "forest",
    name: "Forest",
    description: "Warm stone grays and a deep green accent.",
    values: { accent: "#15803d", neutral: "stone", radius: "md", font: "source-sans-3", codeTheme: "everforest" },
  },
  {
    id: "sunset",
    name: "Sunset",
    description: "Orange accent, soft rounded corners, Catppuccin code.",
    values: { accent: "#ea580c", neutral: "stone", radius: "xl", font: "dm-sans", codeTheme: "catppuccin" },
  },
  {
    id: "graphite",
    name: "Graphite",
    description: "Monochrome and square: an engineering reference look.",
    values: { accent: "#3f3f46", neutral: "zinc", radius: "sm", font: "ibm-plex-sans", codeTheme: "min" },
  },
  {
    id: "editorial",
    name: "Editorial",
    description: "Serif headings, warm paper grays and a crimson accent — long-form guides.",
    values: { accent: "#be123c", neutral: "stone", radius: "sm", font: "source-serif-4", headingFont: "fraunces", codeTheme: "rose-pine" },
  },
  {
    id: "violet",
    name: "Violet",
    description: "A violet accent with zinc grays (Docusaurus-like modern look).",
    values: { accent: "#7c3aed", neutral: "zinc", radius: "lg", font: "inter", codeTheme: "one" },
  },
];

export function findPreset(id: string): AppearancePreset | undefined {
  return PRESETS.find((p) => p.id === id);
}

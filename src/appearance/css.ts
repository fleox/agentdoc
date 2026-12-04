// Appearance → CSS. `docsAppearanceCss(a)` is the `appearanceCss` of the
// built-in themes (default, minimal): it overrides their `--ad-*` custom
// properties for the explicit values only (a project without appearance
// publishes the theme unchanged). `adminAccentVars()` feeds the admin's
// Tailwind `--acc-*` triplets from the same accent.

import { findCodeTheme } from "./codeThemes";
import { contrastRatio, generateScale, hexToRgb, normalizeHex, rgbTriplet, SCALE_STEPS, type ColorScale, type ScaleStep } from "./color";
import { findFont } from "./fonts";
import { NEUTRAL_SCALES } from "./palettes";
import { RADIUS_PX, type SiteAppearance } from "./types";

const LIGHT_BG = "#ffffff";
const DARK_BG = "#18191c";

function rgba(hex: string, alpha: number): string {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

// First step of `order` readable on `bg` (WCAG AA for text), else the last.
function readable(scale: ColorScale, order: ScaleStep[], bg: string, min = 4.5): ScaleStep {
  return order.find((s) => contrastRatio(scale[s], bg) >= min) ?? order[order.length - 1];
}

const NEXT: Record<ScaleStep, ScaleStep> = { 50: 100, 100: 200, 200: 300, 300: 400, 400: 500, 500: 600, 600: 700, 700: 800, 800: 900, 900: 950, 950: 950 };
const PREV: Record<ScaleStep, ScaleStep> = { 50: 50, 100: 50, 200: 100, 300: 200, 400: 300, 500: 400, 600: 500, 700: 600, 800: 700, 900: 800, 950: 900 };

export interface AccentColors {
  scale: ColorScale;
  light: { primary: string; dark: string; light: string; soft: string; highlight: string };
  dark: { primary: string; dark: string; light: string; soft: string; highlight: string };
}

// The accent's scale and the readable steps picked for each color mode.
export function accentColors(accent: string, darkBg = DARK_BG): AccentColors {
  const scale = generateScale(normalizeHex(accent));
  const l = readable(scale, [500, 600, 700, 800], LIGHT_BG);
  const d = readable(scale, [400, 300, 200, 100], darkBg);
  return {
    scale,
    light: { primary: scale[l], dark: scale[NEXT[l]], light: scale[PREV[l]], soft: rgba(scale[500], 0.08), highlight: rgba(scale[500], 0.1) },
    dark: { primary: scale[d], dark: scale[NEXT[d]], light: scale[PREV[d]], soft: rgba(scale[d], 0.12), highlight: rgba(scale[d], 0.14) },
  };
}

function block(selector: string, vars: Record<string, string>): string {
  const lines = Object.entries(vars).map(([k, v]) => `  ${k}: ${v};`);
  return lines.length ? `${selector} {\n${lines.join("\n")}\n}\n` : "";
}

/**
 * CSS overriding the `--ad-*` variables of the built-in themes for the
 * explicit appearance values. Pure; empty string when nothing is set.
 */
export function docsAppearanceCss(a: Partial<SiteAppearance>): string {
  const light: Record<string, string> = {};
  const dark: Record<string, string> = {};
  let extra = "";
  let darkBg = DARK_BG;
  if (a.neutral) {
    const n = NEUTRAL_SCALES[a.neutral];
    darkBg = n[900];
    Object.assign(light, { "--ad-bg": LIGHT_BG, "--ad-bg-soft": n[50], "--ad-bg-raised": LIGHT_BG, "--ad-text": n[900], "--ad-text-muted": n[600], "--ad-border": n[200], "--ad-code-inline-bg": rgba(n[500], 0.1) });
    Object.assign(dark, { "--ad-bg": n[900], "--ad-bg-soft": n[850], "--ad-bg-raised": n[800], "--ad-text": n[100], "--ad-text-muted": n[400], "--ad-border": n[700], "--ad-code-inline-bg": rgba(n[300], 0.12) });
  }
  if (a.accent) {
    const c = accentColors(a.accent, darkBg);
    Object.assign(light, { "--ad-primary": c.light.primary, "--ad-primary-dark": c.light.dark, "--ad-primary-light": c.light.light, "--ad-primary-soft": c.light.soft, "--ad-code-highlight": c.light.highlight });
    Object.assign(dark, { "--ad-primary": c.dark.primary, "--ad-primary-dark": c.dark.dark, "--ad-primary-light": c.dark.light, "--ad-primary-soft": c.dark.soft, "--ad-code-highlight": c.dark.highlight });
  }
  if (a.radius) light["--ad-radius"] = `${RADIUS_PX[a.radius]}px`;
  if (a.font) light["--ad-font"] = findFont(a.font).family;
  if (a.headingFont) {
    light["--ad-font-heading"] = findFont(a.headingFont).family;
    extra += "h1, h2, h3, h4, h5, h6, .navbar-title { font-family: var(--ad-font-heading); }\n";
  }
  if (a.codeTheme) {
    const pair = findCodeTheme(a.codeTheme);
    light["--ad-code-bg"] = pair.lightBg;
    dark["--ad-code-bg"] = pair.darkBg;
  }
  const css = block(":root", light) + block('html[data-theme="dark"]', dark) + extra;
  return css ? `/* AgentDoc appearance (config/appearance) */\n${css}` : "";
}

/** The admin's `--acc-50…950` Tailwind triplets ("r g b") for an accent. */
export function adminAccentVars(accent: string): Record<string, string> {
  const scale = generateScale(normalizeHex(accent));
  const out: Record<string, string> = {};
  for (const step of SCALE_STEPS) out[`--acc-${step}`] = rgbTriplet(scale[step]);
  return out;
}

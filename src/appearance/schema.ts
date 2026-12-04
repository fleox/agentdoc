// Appearance defaults, validation and resolution (pure; shared by
// src/ops/appearance.ts, the publisher hook, the admin and the CLI).
// Adapted from AgentCRM src/appearance/schema.ts.

import { CODE_THEMES, DEFAULT_CODE_THEME } from "./codeThemes";
import { isHexColor, normalizeHex } from "./color";
import { DEFAULT_FONT, FONTS } from "./fonts";
import { DEFAULT_ACCENT, MAX_CUSTOM_CSS, MAX_IMAGE_BYTES, NEUTRALS, RADII, type AppearancePatch, type SiteAppearance } from "./types";

export const DEFAULT_APPEARANCE: SiteAppearance = {
  preset: "default",
  accent: DEFAULT_ACCENT,
  neutral: "gray",
  radius: "md",
  font: DEFAULT_FONT,
  codeTheme: DEFAULT_CODE_THEME,
};

export const APPEARANCE_KEYS: readonly (keyof SiteAppearance)[] = ["preset", "accent", "neutral", "radius", "font", "headingFont", "codeTheme", "logo", "logoDark", "favicon", "customCss"];
// Keys a preset / theme never touches.
export const BRANDING_KEYS: readonly (keyof SiteAppearance)[] = ["logo", "logoDark", "favicon", "customCss"];

const ENUMS: Partial<Record<keyof SiteAppearance, readonly string[]>> = {
  neutral: NEUTRALS,
  radius: RADII,
  font: FONTS.map((f) => f.id),
  headingFont: FONTS.map((f) => f.id),
  codeTheme: CODE_THEMES.map((t) => t.id),
};

const IMAGE_RE = /^data:image\/(png|jpeg|gif|webp|svg\+xml|x-icon|vnd\.microsoft\.icon);base64,[A-Za-z0-9+/]+=*$/;
const ID_RE = /^[a-z0-9][a-z0-9-]{0,63}$/;

function decodeBase64(b64: string): string {
  if (typeof atob === "function") return atob(b64);
  return Buffer.from(b64, "base64").toString("binary");
}

function svgHasActiveContent(dataUrl: string): boolean {
  let text: string;
  try {
    text = decodeBase64(dataUrl.slice(dataUrl.indexOf(",") + 1));
  } catch {
    return true;
  }
  return /<script[\s>/]|<foreignObject[\s>/]|\son[a-z]+\s*=|javascript:/i.test(text);
}

// Decoded byte size of a base64 data URL.
export function dataUrlBytes(url: string): number {
  const b64 = url.slice(url.indexOf(",") + 1);
  const pad = b64.endsWith("==") ? 2 : b64.endsWith("=") ? 1 : 0;
  return Math.floor((b64.length * 3) / 4) - pad;
}

export function validateImageDataUrl(value: unknown, label = "image"): string | null {
  if (typeof value !== "string" || !IMAGE_RE.test(value)) return `The ${label} must be a base64 image data URL (PNG, JPEG, GIF, WebP, SVG or ICO).`;
  const bytes = dataUrlBytes(value);
  if (bytes > MAX_IMAGE_BYTES) return `The ${label} is ${Math.round(bytes / 1024)} KB — the limit is ${MAX_IMAGE_BYTES / 1024} KB.`;
  // SVG is a document: refuse active content even though <img> doesn't run it.
  if (/^data:image\/svg\+xml/i.test(value) && svgHasActiveContent(value)) return `The ${label} SVG contains scripts or event handlers — export it as a plain SVG (or a PNG).`;
  return null;
}

export interface AppearanceValidation {
  // Normalised patch: `undefined` values mean "remove (back to default)".
  value: Partial<Record<keyof SiteAppearance, unknown>>;
  errors: string[];
}

// Validates a patch (unknown keys and bad values are reported). `null`
// resets a key to its default.
export function validateAppearancePatch(patch: unknown): AppearanceValidation {
  const errors: string[] = [];
  const value: Partial<Record<keyof SiteAppearance, unknown>> = {};
  if (!patch || typeof patch !== "object" || Array.isArray(patch)) return { value, errors: ["The appearance patch must be an object."] };
  for (const [key, raw] of Object.entries(patch as Record<string, unknown>)) {
    if (!(APPEARANCE_KEYS as readonly string[]).includes(key)) {
      errors.push(`Unknown appearance key "${key}". Keys: ${APPEARANCE_KEYS.join(", ")}.`);
      continue;
    }
    const k = key as keyof SiteAppearance;
    if (raw === null || raw === undefined) {
      value[k] = undefined;
      continue;
    }
    const allowed = ENUMS[k];
    if (allowed) {
      if (typeof raw !== "string" || !allowed.includes(raw)) errors.push(`${k} must be one of ${allowed.join(", ")}.`);
      else value[k] = raw;
      continue;
    }
    switch (k) {
      case "accent":
        if (!isHexColor(raw)) errors.push("accent must be a hex color like #2563eb.");
        else value.accent = normalizeHex(raw);
        break;
      case "preset":
        if (typeof raw !== "string" || !ID_RE.test(raw)) errors.push("preset must be a preset id.");
        else value.preset = raw;
        break;
      case "logo":
      case "logoDark":
      case "favicon": {
        if (raw === "") {
          value[k] = undefined;
          break;
        }
        const err = validateImageDataUrl(raw, k);
        if (err) errors.push(err);
        else value[k] = raw;
        break;
      }
      case "customCss": {
        if (typeof raw !== "string") errors.push("customCss must be a string.");
        else if (new TextEncoder().encode(raw).length > MAX_CUSTOM_CSS) errors.push(`customCss is larger than ${MAX_CUSTOM_CSS / 1024} KB.`);
        else if (/<\/?style|<script/i.test(raw)) errors.push("customCss must be plain CSS (no <style> / <script> tags).");
        else value.customCss = raw.trim() ? raw : undefined;
        break;
      }
    }
  }
  return { value, errors };
}

// The valid, explicit values of a stored doc (or a theme's defaults).
export function explicitAppearance(o: Partial<SiteAppearance> | Record<string, unknown> | undefined | null): Partial<SiteAppearance> {
  if (!o) return {};
  const picked = Object.fromEntries(Object.entries(o).filter(([k, v]) => (APPEARANCE_KEYS as readonly string[]).includes(k) && v !== undefined && v !== null));
  // Each key on its own: a bad value never hides the others.
  const out: Partial<SiteAppearance> = {};
  for (const [k, v] of Object.entries(picked)) {
    const { value, errors } = validateAppearancePatch({ [k]: v });
    const clean = value[k as keyof SiteAppearance];
    if (!errors.length && clean !== undefined) (out as Record<string, unknown>)[k] = clean;
  }
  return out;
}

// Defaults ← theme defaults (visual keys only) ← stored values.
export function resolveAppearance(stored: Partial<SiteAppearance> | undefined | null, themeDefaults?: Partial<SiteAppearance> | null): SiteAppearance {
  const theme = explicitAppearance(themeDefaults);
  for (const k of BRANDING_KEYS) delete theme[k];
  delete theme.preset;
  return { ...DEFAULT_APPEARANCE, ...theme, ...explicitAppearance(stored) };
}

export function stripPatchNulls(patch: AppearancePatch): Partial<SiteAppearance> {
  return Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== null && v !== undefined)) as Partial<SiteAppearance>;
}

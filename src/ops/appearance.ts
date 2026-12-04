// Appearance of the published site (doc `config/appearance`): accent color,
// neutral grays, radius, fonts, code theme, logo / favicon, custom CSS.
// Everyone reads (`settings.read`); admins write (`appearance.write`). Every
// build applies it through the theme's appearanceCss (src/extensions/publish.ts).
// Adapted from AgentCRM src/ops/appearance.ts.

import {
  APPEARANCE_DOC_ID,
  APPEARANCE_KEYS,
  BRANDING_KEYS,
  DEFAULT_APPEARANCE,
  explicitAppearance,
  findPreset,
  PRESETS,
  resolveAppearance,
  validateAppearancePatch,
  validateImageDataUrl,
  type AppearanceDoc,
  type AppearancePatch,
  type SiteAppearance,
} from "../appearance";
import type { StoredDoc } from "../data/types";
// Not ../themes: that is the renderer (templates, CSS), kept out of the admin main chunk.
import { themeAppearance } from "../themes/catalog";
import { assertCan, emit, OpsError, type OpsContext } from "./context";
import { getSiteConfig } from "./site";

export interface AppearanceInfo {
  /** Effective values (defaults ← theme defaults ← project values). */
  appearance: SiteAppearance;
  /** What the project stores explicitly (only these change the published CSS). */
  explicit: Partial<SiteAppearance>;
  /** The site theme the values apply to. */
  theme: string;
}

export function getAppearanceDoc(ctx: OpsContext): AppearanceDoc | undefined {
  assertCan(ctx, "settings.read");
  return ctx.store.get("config", APPEARANCE_DOC_ID) as unknown as AppearanceDoc | undefined;
}

function themeOf(ctx: OpsContext) {
  let id: string | undefined;
  try {
    id = getSiteConfig(ctx).theme?.id;
  } catch {
    id = undefined;
  }
  return themeAppearance(id);
}

/** The effective appearance + the explicit values. */
export function getAppearance(ctx: OpsContext): AppearanceInfo {
  const explicit = explicitAppearance(getAppearanceDoc(ctx) as Record<string, unknown> | undefined);
  const theme = themeOf(ctx);
  return { appearance: resolveAppearance(explicit, theme.appearanceDefaults), explicit, theme: theme.id };
}

async function writeDoc(ctx: OpsContext, values: Partial<SiteAppearance>, message: string): Promise<AppearanceInfo> {
  if (!Object.keys(values).length) {
    if (getAppearanceDoc(ctx)) await ctx.store.write([{ op: "delete", collection: "config", id: APPEARANCE_DOC_ID }], { message });
  } else {
    const doc: AppearanceDoc = { ...values, id: APPEARANCE_DOC_ID, updatedAt: ctx.now(), ...(ctx.user?.id ? { updatedBy: ctx.user.id } : {}) };
    await ctx.store.write([{ op: "set", collection: "config", doc: doc as unknown as StoredDoc }], { message });
  }
  await emit(ctx, "config.updated", { id: APPEARANCE_DOC_ID });
  return getAppearance(ctx);
}

/**
 * Merges a validated patch (`null` = back to the default). Changing a visual
 * key without `preset` marks the appearance "custom". One store write.
 */
export async function setAppearance(ctx: OpsContext, patch: AppearancePatch | Record<string, unknown>): Promise<AppearanceInfo> {
  assertCan(ctx, "appearance.write");
  const { value, errors } = validateAppearancePatch(patch);
  if (errors.length) throw new OpsError("validation", errors.join(" "), errors);
  if (typeof value.preset === "string" && value.preset !== "custom" && !findPreset(value.preset)) {
    throw new OpsError("validation", `Unknown preset "${value.preset}". Presets: ${PRESETS.map((p) => p.id).join(", ")}, custom.`);
  }
  const next: Record<string, unknown> = { ...getAppearance(ctx).explicit };
  for (const [k, v] of Object.entries(value)) {
    if (v === undefined) delete next[k];
    else next[k] = v;
  }
  const visual = Object.keys(value).some((k) => !BRANDING_KEYS.includes(k as keyof SiteAppearance) && k !== "preset");
  if (visual && value.preset === undefined) next.preset = "custom";
  return writeDoc(ctx, next as Partial<SiteAppearance>, "Update appearance");
}

/** Applies a built-in preset: its values replace the visual keys; logo, favicon and custom CSS are kept. */
export async function applyAppearancePreset(ctx: OpsContext, id: string): Promise<AppearanceInfo> {
  assertCan(ctx, "appearance.write");
  const preset = findPreset(id);
  if (!preset) throw new OpsError("notFound", `Unknown preset "${id}". Presets: ${PRESETS.map((p) => p.id).join(", ")}.`);
  const current = getAppearance(ctx).explicit;
  const kept: Partial<SiteAppearance> = {};
  for (const k of BRANDING_KEYS) if (current[k] !== undefined) (kept as Record<string, unknown>)[k] = current[k];
  return writeDoc(ctx, { ...kept, ...preset.values, preset: preset.id }, `Apply appearance preset ${preset.name}`);
}

/** Back to the theme as shipped. Keeps the logo / favicon unless `branding`. */
export async function resetAppearance(ctx: OpsContext, opts: { branding?: boolean } = {}): Promise<AppearanceInfo> {
  assertCan(ctx, "appearance.write");
  const current = getAppearance(ctx).explicit;
  const kept: Partial<SiteAppearance> = {};
  if (!opts.branding) for (const k of ["logo", "logoDark", "favicon"] as const) if (current[k]) kept[k] = current[k];
  return writeDoc(ctx, kept, "Reset appearance");
}

/** Sets / removes the logo, dark-mode logo or favicon (image data URL ≤ 200 KB). */
export async function setAppearanceImage(ctx: OpsContext, kind: "logo" | "logoDark" | "favicon", dataUrl: string | null): Promise<AppearanceInfo> {
  assertCan(ctx, "appearance.write");
  if (dataUrl !== null) {
    const err = validateImageDataUrl(dataUrl, kind);
    if (err) throw new OpsError("validation", err);
  }
  return setAppearance(ctx, { [kind]: dataUrl });
}

export interface PresetInfo {
  id: string;
  name: string;
  description: string;
  values: Partial<SiteAppearance>;
}

export function listAppearancePresets(ctx: OpsContext): PresetInfo[] {
  assertCan(ctx, "settings.read");
  return PRESETS.map((p) => ({ id: p.id, name: p.name, description: p.description, values: { ...DEFAULT_APPEARANCE, ...p.values, preset: p.id } }));
}

export { APPEARANCE_KEYS };

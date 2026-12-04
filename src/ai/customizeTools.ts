// AI tools of the customisation layer (appearance of the published site,
// extensions). Part of the catalog: src/ai/tools.ts spreads them into
// AI_TOOLS. Installing / uninstalling extension code is deliberately NOT a
// tool (it runs third-party code): the user does it in Settings →
// Extensions or with `agentdoc ext install`.

import { CODE_THEMES, FONTS, NEUTRALS, PRESETS, RADII } from "../appearance";
import { OpsError, type OpsContext } from "../ops/context";
import { applyAppearancePreset, getAppearance, setAppearance } from "../ops/appearance";
import { getExtension, listExtensions, selectTheme, setExtensionEnabled } from "../ops/extensions";
import type { AiTool } from "./tools";

function compactAppearance(ctx: OpsContext) {
  const info = getAppearance(ctx);
  const strip = (a: Record<string, unknown>) => {
    const out: Record<string, unknown> = { ...a };
    for (const k of ["logo", "logoDark", "favicon"]) if (typeof out[k] === "string") out[k] = `(image, ${Math.round(String(out[k]).length / 1024)} KB data URL)`;
    if (typeof out.customCss === "string" && out.customCss.length > 2000) out.customCss = `${out.customCss.slice(0, 2000)}… (${out.customCss.length} chars)`;
    return out;
  };
  return { ...info, appearance: strip(info.appearance as unknown as Record<string, unknown>), explicit: strip(info.explicit as Record<string, unknown>) };
}

export const CUSTOMIZE_TOOLS: AiTool[] = [
  {
    name: "get_appearance",
    description:
      "Read the appearance of the PUBLISHED docs site: accent color, neutral grays, corner radius, body / heading fonts, code highlighting theme, logo / favicon (summarised), custom CSS — the effective values and the ones the project sets explicitly — plus the site theme and the available presets, fonts and code themes.",
    inputSchema: { type: "object", properties: {} },
    mutating: false,
    handler: (ctx) => ({
      ...compactAppearance(ctx),
      presets: PRESETS.map((p) => ({ id: p.id, name: p.name, description: p.description })),
      options: { neutral: NEUTRALS, radius: RADII, fonts: FONTS.map((f) => `${f.id} (${f.kind})`), codeThemes: CODE_THEMES.map((c) => c.id) },
    }),
  },
  {
    name: "set_appearance",
    description:
      'Change the appearance of the published site (merged; a key set to null goes back to the theme default). Keys: accent ("#rrggbb"), neutral (zinc|slate|stone|gray|neutral), radius (none|sm|md|lg|xl), font / headingFont (font ids from get_appearance), codeTheme (pair id), customCss (plain CSS ≤ 50 KB). Logos and favicons are set by the user (Settings → Appearance or `agentdoc appearance logo`). Every page changes on the next publish: confirm with the user first.',
    inputSchema: {
      type: "object",
      properties: {
        patch: {
          type: "object",
          description: 'E.g. { "accent": "#0f766e", "font": "inter", "codeTheme": "vitesse" }.',
          properties: {
            accent: { type: ["string", "null"], description: "Hex color #rrggbb." },
            neutral: { type: ["string", "null"], enum: [...NEUTRALS, null] },
            radius: { type: ["string", "null"], enum: [...RADII, null] },
            font: { type: ["string", "null"], description: "Font id (get_appearance → options.fonts)." },
            headingFont: { type: ["string", "null"], description: "Font id for headings (null = same as font)." },
            codeTheme: { type: ["string", "null"], description: "Code theme pair id (get_appearance → options.codeThemes)." },
            customCss: { type: ["string", "null"], description: "Extra CSS appended after the theme." },
          },
          additionalProperties: false,
        },
      },
      required: ["patch"],
    },
    mutating: true,
    handler: async (ctx, input) => {
      const patch = input.patch;
      if (!patch || typeof patch !== "object" || Array.isArray(patch)) throw new OpsError("validation", "patch must be an object.");
      for (const k of ["logo", "logoDark", "favicon"]) if (k in (patch as Record<string, unknown>)) throw new OpsError("validation", `${k} is set by the user (Settings → Appearance or \`agentdoc appearance logo\`), not through this tool.`);
      await setAppearance(ctx, patch as Record<string, unknown>);
      return compactAppearance(ctx);
    },
  },
  {
    name: "apply_appearance_preset",
    description: "Apply a built-in appearance preset to the published site (replaces accent, grays, radius, fonts and code theme; keeps logo, favicon and custom CSS). Presets: " + PRESETS.map((p) => p.id).join(", ") + ". Confirm with the user first.",
    inputSchema: { type: "object", properties: { preset: { type: "string", enum: PRESETS.map((p) => p.id), description: "Preset id." } }, required: ["preset"] },
    mutating: true,
    handler: async (ctx, input) => {
      await applyAppearancePreset(ctx, String(input.preset));
      return compactAppearance(ctx);
    },
  },
  {
    name: "list_extensions",
    description:
      "Installed extensions of the project: themes (full site themes), components (extra MDX components such as <ApiEndpoint>) and modules (admin pages, AI tools, publish hooks) — id, kind, name, version, author, enabled, and for themes whether it is the selected site theme. Installing new code is done by the user (Settings → Extensions or `agentdoc ext install`).",
    inputSchema: { type: "object", properties: { kind: { type: "string", enum: ["theme", "component", "module"], description: "Only this kind." } } },
    mutating: false,
    handler: (ctx, input) => {
      const kind = typeof input.kind === "string" ? (input.kind as "theme" | "component" | "module") : undefined;
      return listExtensions(ctx, kind ? { kind } : {}).map(({ size: _size, installedAt: _i, updatedAt: _u, ...rest }) => rest);
    },
  },
  {
    name: "set_extension_enabled",
    description:
      'Enable or disable an installed extension (nothing is uninstalled). For a theme, select: true also makes it the site theme (site config theme.id; "default" / "minimal" select a built-in theme). Changes the published site on the next publish: confirm with the user first.',
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string", description: 'Extension id (list_extensions), or "default" / "minimal" with select: true.' },
        enabled: { type: "boolean", description: "true to enable, false to disable." },
        select: { type: "boolean", description: "Themes: also make it the site theme." },
      },
      required: ["id", "enabled"],
    },
    mutating: true,
    handler: async (ctx, input) => {
      const id = String(input.id);
      const enabled = input.enabled === true;
      if (id === "default" || id === "minimal") {
        if (!input.select) throw new OpsError("validation", `"${id}" is a built-in theme: pass select: true to make it the site theme.`);
        return selectTheme(ctx, id);
      }
      const summary = await setExtensionEnabled(ctx, id, enabled);
      if (input.select === true) {
        if (summary.kind !== "theme") throw new OpsError("invalid", `"${id}" is a ${summary.kind}: only themes can be selected.`);
        await selectTheme(ctx, id);
        return getExtension(ctx, id);
      }
      return summary;
    },
  },
];

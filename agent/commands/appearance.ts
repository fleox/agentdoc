import { existsSync, readFileSync } from "node:fs";
import { extname, resolve } from "node:path";
import { dryRun } from "../ops/dryRun";
import { withSession } from "../ops/session";
import type { Command } from "./types";
import { boolOpt, jsonObjectOpt, positional, PROJECT_OPTIONS, strOpt, usage, YES_OPTION } from "./util";

// `agentdoc appearance …` — the look of the PUBLISHED site (config/appearance):
// accent color, neutral grays, radius, fonts, code theme, logo / favicon,
// custom CSS, presets. Same ops as Settings → Appearance and the AI tools
// get_appearance / set_appearance / apply_appearance_preset. Every write
// changes every page on the next publish: plan unless --yes.

const IMAGE_TYPES: Record<string, string> = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif", ".webp": "image/webp", ".svg": "image/svg+xml", ".ico": "image/x-icon" };

function summarize(info: { appearance: Record<string, unknown>; explicit: Record<string, unknown>; theme: string }) {
  const strip = (a: Record<string, unknown>) => Object.fromEntries(Object.entries(a).map(([k, v]) => [k, typeof v === "string" && v.startsWith("data:") ? `(image, ${Math.round(v.length / 1365)} KB)` : v]));
  return { theme: info.theme, appearance: strip(info.appearance), explicit: strip(info.explicit) };
}

function human(r: ReturnType<typeof summarize>): string {
  const rows = Object.entries(r.appearance).map(([k, v]) => `  ${k.padEnd(12)} ${typeof v === "string" && v.length > 70 ? `${v.slice(0, 67)}…` : String(v)}${k in r.explicit ? "" : "  (default)"}`);
  return [`Appearance of the published site (theme ${r.theme}):`, ...rows].join("\n");
}

const PATCH_KEYS = ["accent", "neutral", "radius", "font", "heading-font", "code-theme", "custom-css"] as const;

export const appearanceCommand: Command = {
  name: "appearance",
  usage: "appearance <get|set|preset|logo|reset> …",
  summary:
    "The look of the published site (config/appearance): get, set accent / neutral / radius / fonts / code theme / custom CSS, apply a preset, set the logo / dark logo / favicon from an image file, reset. The built-in themes (and theme extensions that inherit them) turn it into CSS variables; Google fonts are linked only when chosen. Writes print a plan unless --yes.",
  subcommands: [
    { name: "get", usage: "appearance get", summary: "Effective values (and which are explicit), the site theme." },
    { name: "set", usage: "appearance set [--accent #rrggbb] [--neutral zinc|slate|stone|gray|neutral] [--radius none|sm|md|lg|xl] [--font <id>] [--heading-font <id>] [--code-theme <id>] [--custom-css <css|@file>] [--json <patch>] [--yes]", summary: "Change values (an empty value or null in --json resets a key).", writes: true },
    { name: "preset", usage: "appearance preset [<id>] [--yes]", summary: "List the presets, or apply one (keeps logo, favicon and custom CSS).", writes: true },
    { name: "logo", usage: "appearance logo <image-file|--remove> [--kind logo|logo-dark|favicon] [--yes]", summary: "Set (≤ 200 KB PNG / JPEG / GIF / WebP / SVG / ICO) or remove the logo, dark-mode logo or favicon.", writes: true },
    { name: "reset", usage: "appearance reset [--branding] [--yes]", summary: "Back to the theme as shipped (keeps logo / favicon unless --branding).", writes: true, destructive: true },
  ],
  options: [
    ...PROJECT_OPTIONS,
    YES_OPTION,
    { name: "accent", type: "string", description: "set: accent color (#rrggbb)." },
    { name: "neutral", type: "string", description: "set: gray scale (zinc, slate, stone, gray, neutral)." },
    { name: "radius", type: "string", description: "set: corner radius (none, sm, md, lg, xl)." },
    { name: "font", type: "string", description: "set: body font id (system, inter, source-serif-4… see appearance get)." },
    { name: "heading-font", type: "string", description: "set: headings font id." },
    { name: "code-theme", type: "string", description: "set: code highlighting pair (github, vitesse, one, min, solarized, catppuccin, rose-pine…)." },
    { name: "custom-css", type: "string", description: "set: extra CSS (or @file.css)." },
    { name: "json", type: "string", description: "set: a JSON patch ({ \"accent\": \"#0f766e\", \"radius\": null }) or @file.json." },
    { name: "kind", type: "string", description: "logo: logo (default), logo-dark or favicon." },
    { name: "remove", type: "boolean", description: "logo: remove the image." },
    { name: "branding", type: "boolean", description: "reset: also remove logo, dark logo and favicon." },
  ],
  async run({ io, options, positionals }) {
    const [action] = positionals;
    const apply = options.yes === true;
    const opsMod = () => import("../../src/ops/appearance");
    const write = async (work: (ctx: import("../../src/ops/context").OpsContext) => Promise<unknown>, label: string) =>
      withSession(io, options, { write: apply }, async (s) => {
        const ops = await opsMod();
        if (!apply) {
          const { store } = await dryRun(s.ctx, work);
          const { createOpsContext } = await import("../../src/ops/context");
          const after = summarize(ops.getAppearance(createOpsContext(store, null)) as never);
          return { needsConfirmation: true as const, plan: { action: label, before: summarize(ops.getAppearance(s.ctx) as never).explicit, after: after.explicit, note: "Every page changes on the next publish." } };
        }
        await work(s.ctx);
        return summarize(ops.getAppearance(s.ctx) as never);
      }, (r) => ("needsConfirmation" in r ? [`Would ${r.plan.action}.`, `  explicit values after: ${JSON.stringify(r.plan.after)}`, "Nothing changed. Re-run with --yes to apply."].join("\n") : human(r)));

    switch (action) {
      case "get":
        return withSession(io, options, {}, async (s) => summarize((await opsMod()).getAppearance(s.ctx) as never), human);
      case "set": {
        const patch: Record<string, unknown> = { ...(jsonObjectOpt(options, "json") ?? {}) };
        for (const k of PATCH_KEYS) {
          const v = strOpt(options, k);
          if (v === undefined) continue;
          const key = k.replace(/-([a-z])/g, (_m, c: string) => c.toUpperCase());
          if (k === "custom-css" && v.startsWith("@")) {
            const file = v.slice(1);
            if (!existsSync(file)) usage(`--custom-css: ${file} does not exist.`);
            patch[key] = readFileSync(file, "utf8");
          } else patch[key] = v === "" ? null : v;
        }
        if (!Object.keys(patch).length) usage("appearance set needs at least one value.", "e.g. appearance set --accent '#0f766e' --font inter");
        return write((ctx) => opsMod().then((o) => o.setAppearance(ctx, patch)), `set ${Object.keys(patch).join(", ")}`);
      }
      case "preset": {
        const id = positionals[1];
        if (!id) {
          return withSession(io, options, {}, async (s) => (await opsMod()).listAppearancePresets(s.ctx), (rows) => rows.map((p) => `  ${p.id.padEnd(12)} ${p.description}`).join("\n"));
        }
        return write((ctx) => opsMod().then((o) => o.applyAppearancePreset(ctx, id)), `apply the preset ${id}`);
      }
      case "logo": {
        const kindRaw = strOpt(options, "kind") ?? "logo";
        const kind = kindRaw === "logo-dark" ? "logoDark" : kindRaw === "favicon" ? "favicon" : kindRaw === "logo" ? "logo" : usage("--kind is logo, logo-dark or favicon.");
        let dataUrl: string | null = null;
        if (!boolOpt(options, "remove")) {
          const file = resolve(positional(positionals, 1, "image file", "appearance logo <image-file> [--kind logo|logo-dark|favicon]"));
          if (!existsSync(file)) usage(`${file} does not exist.`);
          const type = IMAGE_TYPES[extname(file).toLowerCase()];
          if (!type) usage(`${file}: use a PNG, JPEG, GIF, WebP, SVG or ICO image.`);
          dataUrl = `data:${type};base64,${readFileSync(file).toString("base64")}`;
        }
        return write((ctx) => opsMod().then((o) => o.setAppearanceImage(ctx, kind, dataUrl)), `${dataUrl ? "set" : "remove"} the ${kindRaw}`);
      }
      case "reset":
        return write((ctx) => opsMod().then((o) => o.resetAppearance(ctx, { branding: boolOpt(options, "branding") })), `reset the appearance${boolOpt(options, "branding") ? " (logo and favicon included)" : ""}`);
      default:
        usage(action ? `Unknown appearance action "${action}".` : "appearance needs an action.", "Actions: get, set, preset, logo, reset.");
    }
  },
};

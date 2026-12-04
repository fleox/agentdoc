// External extensions (themes, MDX components, modules) stored in the
// project (collection `extensions`, one doc per extension: manifest + files
// — docs-fs: .agentdoc/extensions/<id>.json). Installing = running
// third-party code with the rights of whoever builds or opens the admin:
// admins only (`extensions.write`), the admin asks for an explicit "I trust
// the author" confirmation, and installing is NOT an AI tool. Loading
// happens in src/extensions/loader.ts. Adapted from AgentCRM
// src/ops/extensions.ts (no module dependencies in AgentDoc).

import { compareVersions, EXTENSION_LIMITS, isCompatibleApiVersion } from "../extensions/api";
import { ExtensionPackageError, validatePackage } from "../extensions/package";
import type { ExtensionDoc, ExtensionKind, ExtensionPackage } from "../extensions/types";
import type { StoredDoc } from "../data/types";
import { assertCan, emit, OpsError, type OpsContext } from "./context";
import { getSiteConfig, updateSiteConfig } from "./site";

export interface ExtensionSummary {
  id: string;
  kind: ExtensionKind;
  name: string;
  version: string;
  apiVersion: string;
  description: string;
  author?: string;
  homepage?: string;
  icon?: string;
  enabled: boolean;
  compatible: boolean;
  installedAt: number;
  installedBy?: string;
  updatedAt: number;
  previousVersion?: string;
  /** Themes: the site's selected theme (site config theme.id). */
  selected?: boolean;
  size: { bundle: number; style: number; client: number };
}

export interface InstallResult {
  id: string;
  kind: ExtensionKind;
  version: string;
  mode: "install" | "upgrade";
  previousVersion?: string;
  enabled: boolean;
  warnings: string[];
}

const bytes = (s: string | undefined) => (s ? new TextEncoder().encode(s).length : 0);

export function extensionDocsOf(store: OpsContext["store"]): ExtensionDoc[] {
  return (store.list("extensions") as unknown as ExtensionDoc[]).filter((d) => d && typeof d.id === "string" && d.manifest);
}

export function extensionDocOf(store: OpsContext["store"], id: string): ExtensionDoc | undefined {
  const d = store.get("extensions", id) as unknown as ExtensionDoc | undefined;
  return d && d.manifest ? d : undefined;
}

export function summarizeExtension(doc: ExtensionDoc, selectedTheme?: string): ExtensionSummary {
  const m = doc.manifest;
  return {
    id: doc.id,
    kind: doc.kind,
    name: m.name,
    version: m.version,
    apiVersion: m.apiVersion,
    description: m.description,
    ...(m.author ? { author: m.author } : {}),
    ...(m.homepage ? { homepage: m.homepage } : {}),
    ...(m.icon ? { icon: m.icon } : {}),
    enabled: !!doc.enabled,
    compatible: isCompatibleApiVersion(m.apiVersion),
    installedAt: doc.installedAt,
    ...(doc.installedBy ? { installedBy: doc.installedBy } : {}),
    updatedAt: doc.updatedAt,
    ...(doc.previousVersion ? { previousVersion: doc.previousVersion } : {}),
    ...(doc.kind === "theme" ? { selected: selectedTheme === doc.id } : {}),
    size: { bundle: bytes(doc.files?.["bundle.js"]), style: bytes(doc.files?.["style.css"]), client: bytes(doc.files?.["client.js"]) },
  };
}

function selectedThemeId(ctx: OpsContext): string | undefined {
  try {
    return getSiteConfig(ctx).theme?.id;
  } catch {
    return undefined;
  }
}

export function listExtensions(ctx: OpsContext, opts: { kind?: ExtensionKind } = {}): ExtensionSummary[] {
  assertCan(ctx, "settings.read");
  const selected = selectedThemeId(ctx);
  return extensionDocsOf(ctx.store)
    .filter((d) => !opts.kind || d.kind === opts.kind)
    .map((d) => summarizeExtension(d, selected))
    .sort((a, b) => a.name.localeCompare(b.name));
}

function requireExtension(ctx: OpsContext, id: string): ExtensionDoc {
  const doc = extensionDocOf(ctx.store, id);
  if (!doc) {
    const known = extensionDocsOf(ctx.store).map((d) => d.id);
    throw new OpsError("notFound", `Extension "${id}" is not installed.${known.length ? ` Installed: ${known.join(", ")}.` : ""}`);
  }
  return doc;
}

export function getExtension(ctx: OpsContext, id: string): ExtensionSummary {
  assertCan(ctx, "settings.read");
  return summarizeExtension(requireExtension(ctx, id), selectedThemeId(ctx));
}

/** The installed package (manifest + files) — export it with packExtension(). */
export function getExtensionPackage(ctx: OpsContext, id: string): ExtensionPackage {
  assertCan(ctx, "settings.read");
  const doc = requireExtension(ctx, id);
  return { manifest: doc.manifest, files: { ...doc.files } };
}

/**
 * Installs a package, or upgrades in place when the id is installed (the
 * enabled state is kept, `previousVersion` recorded). Validates the
 * manifest, API version, ids, sizes and bundle imports. One store write.
 */
export async function installExtension(ctx: OpsContext, pkg: ExtensionPackage, opts: { enabled?: boolean } = {}): Promise<InstallResult> {
  assertCan(ctx, "extensions.write");
  let valid: ExtensionPackage;
  try {
    valid = validatePackage(pkg);
  } catch (err) {
    if (err instanceof ExtensionPackageError) throw new OpsError(err.code === "incompatibleApi" ? "invalid" : "validation", err.message, { code: err.code, details: err.details });
    throw err;
  }
  const { manifest, files } = valid;
  const total = bytes(files["bundle.js"]) + bytes(files["style.css"]) + bytes(files["client.js"]);
  if (total > EXTENSION_LIMITS.bundle + EXTENSION_LIMITS.style + EXTENSION_LIMITS.client) throw new OpsError("validation", "The package is too large.");
  const existing = extensionDocOf(ctx.store, manifest.id);
  if (existing && existing.kind !== manifest.kind) {
    throw new OpsError("conflict", `"${manifest.id}" is installed as a ${existing.kind}; this package is a ${manifest.kind}. Uninstall it first.`);
  }
  const warnings: string[] = [];
  const enabled = opts.enabled ?? (existing ? existing.enabled : true);
  if (existing) {
    const cmp = compareVersions(manifest.version, existing.manifest.version);
    if (cmp < 0) warnings.push(`Downgrade: ${existing.manifest.version} → ${manifest.version}.`);
    else if (cmp === 0) warnings.push(`Version ${manifest.version} is already installed: its files are replaced (bump "version" for a new release).`);
  }
  if (manifest.kind === "theme" && selectedThemeId(ctx) !== manifest.id) warnings.push(`Theme installed but not selected: select it with \`agentdoc ext enable ${manifest.id} --select\` (or Settings → Extensions).`);
  const now = ctx.now();
  const doc: ExtensionDoc = {
    id: manifest.id,
    kind: manifest.kind,
    manifest,
    enabled,
    files,
    installedAt: existing?.installedAt ?? now,
    ...(ctx.user?.id ? { installedBy: ctx.user.id } : existing?.installedBy ? { installedBy: existing.installedBy } : {}),
    updatedAt: now,
    ...(existing ? { previousVersion: existing.manifest.version } : {}),
  };
  await ctx.store.write([{ op: "set", collection: "extensions", doc: doc as unknown as StoredDoc }], { message: `${existing ? "Upgrade" : "Install"} extension ${manifest.id} ${manifest.version}` });
  ctx.log?.(`extension ${manifest.id} ${existing ? `upgraded ${existing.manifest.version} → ${manifest.version}` : `installed (${manifest.version})`}`);
  await emit(ctx, "config.updated", { id: `extensions/${manifest.id}` });
  return {
    id: manifest.id,
    kind: manifest.kind,
    version: manifest.version,
    mode: existing ? "upgrade" : "install",
    ...(existing ? { previousVersion: existing.manifest.version } : {}),
    enabled,
    warnings,
  };
}

/** Enables / disables an installed extension (nothing is deleted). */
export async function setExtensionEnabled(ctx: OpsContext, id: string, enabled: boolean): Promise<ExtensionSummary> {
  assertCan(ctx, "extensions.write");
  const doc = requireExtension(ctx, id);
  if (enabled && !isCompatibleApiVersion(doc.manifest.apiVersion)) throw new OpsError("invalid", `"${doc.manifest.name}" targets an unsupported API version (${doc.manifest.apiVersion}).`);
  if (doc.enabled !== enabled) {
    await ctx.store.write([{ op: "patch", collection: "extensions", id, fields: { enabled, updatedAt: ctx.now() } }], { message: `${enabled ? "Enable" : "Disable"} extension ${id}` });
    await emit(ctx, "config.updated", { id: `extensions/${id}` });
  }
  return getExtension(ctx, id);
}

/**
 * Makes a theme the site's theme (site config `theme.id`): a built-in
 * ("default", "minimal") or an installed, enabled theme extension.
 */
export async function selectTheme(ctx: OpsContext, id: string): Promise<{ theme: string; previous: string }> {
  assertCan(ctx, "settings.write");
  const builtin = id === "default" || id === "minimal";
  if (!builtin) {
    const doc = requireExtension(ctx, id);
    if (doc.kind !== "theme") throw new OpsError("invalid", `"${id}" is a ${doc.kind}, not a theme.`);
    if (!doc.enabled) throw new OpsError("invalid", `Theme "${id}" is disabled — enable it first.`);
  }
  const previous = selectedThemeId(ctx) ?? "default";
  if (previous !== id) await updateSiteConfig(ctx, { theme: { id } });
  return { theme: id, previous };
}

/**
 * Removes an extension (a module's configuration in config/modules is
 * kept: re-installing restores it). The site keeps its theme.id; builds
 * fall back to the default theme with a warning until another is selected.
 */
export async function uninstallExtension(ctx: OpsContext, id: string): Promise<{ id: string; removed: true; selectedTheme: boolean }> {
  assertCan(ctx, "extensions.write");
  const doc = requireExtension(ctx, id);
  await ctx.store.write([{ op: "delete", collection: "extensions", id }], { message: `Uninstall extension ${id}` });
  ctx.log?.(`extension ${id} uninstalled`);
  await emit(ctx, "config.updated", { id: `extensions/${id}` });
  return { id, removed: true, selectedTheme: doc.kind === "theme" && selectedThemeId(ctx) === id };
}

import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { withSession } from "../ops/session";
import type { Command } from "./types";
import {
  bodyOpt,
  boolOpt,
  confirmOrPlan,
  dotPatch,
  FRONT_MATTER_OPTIONS,
  frontMatterOpt,
  jsonObjectOpt,
  listOpt,
  LOCALE_OPTION,
  multiOpt,
  numOpt,
  parseScalar,
  positional,
  PROJECT_OPTIONS,
  refOpts,
  strOpt,
  table,
  usage,
  VERSION_OPTION,
  writeOutFile,
  YES_OPTION,
} from "./util";

// versions, locales, translate, blog, pages, assets, config, redirects.

const ops = () => import("../../src/ops");

export const versionsCommand: Command = {
  name: "versions",
  usage: "versions <list|create|update|delete> [<name>] [--label <l>] [--banner <b>] [--yes]",
  summary: "Docs versions (versions.json, versioned_docs/): list them, release one (snapshot of the current docs, like `docusaurus docs:version`), change a label / banner, delete one.",
  subcommands: [
    { name: "list", usage: "versions list", summary: "Versions, current first, with label, path and banner." },
    { name: "create", usage: "versions create <name> [--label <l>] [--yes]", summary: "Snapshot the current docs + sidebars as a released version (plan unless --yes).", writes: true, destructive: true },
    { name: "update", usage: "versions update <name> [--label <l>] [--banner none|unreleased|unmaintained] [--path <p>]", summary: "Change a version's label, banner or URL path.", writes: true },
    { name: "delete", usage: "versions delete <name> [--yes]", summary: "Delete a released version and its docs (plan unless --yes).", writes: true, destructive: true },
  ],
  options: [...PROJECT_OPTIONS, { name: "label", type: "string", description: "Display label." }, { name: "banner", type: "string", description: "update: none | unreleased | unmaintained." }, { name: "path", type: "string", description: "update: URL segment." }, YES_OPTION],
  async run({ io, options, positionals }) {
    const [action = "list", name] = positionals;
    if (action === "list") return withSession(io, options, {}, async ({ ctx }) => ({ versions: (await ops()).listVersions(ctx) }), (r) => table(r.versions as unknown as Record<string, unknown>[], ["name", "label", "path", "banner"]));
    if (!name) usage(`versions ${action} needs a version name.`);
    if (action === "create") {
      return withSession(io, options, { write: true }, async ({ ctx }) => {
        const o = await ops();
        const docs = o.listDocs(ctx, {}).length;
        const label = strOpt(options, "label");
        if (!confirmOrPlan(io, options, { create: name, label: label ?? name, docs, files: [`versioned_docs/version-${name}/`, `versioned_sidebars/version-${name}-sidebars.json`, "versions.json"] }, () => `Release version ${name}: snapshot ${docs} current doc(s) into versioned_docs/version-${name}/ and make it the version readers see by default.`)) return undefined;
        return o.createVersion(ctx, name, label ? { label } : {});
      }, (r) => `Version ${r!.version.name} created (${r!.docs} docs).`);
    }
    if (action === "update") {
      const patch: Record<string, unknown> = {};
      for (const k of ["label", "banner", "path"]) if (strOpt(options, k) !== undefined) patch[k] = strOpt(options, k);
      if (!Object.keys(patch).length) usage("versions update needs --label, --banner or --path.");
      return withSession(io, options, { write: true }, async ({ ctx }) => (await ops()).updateVersion(ctx, name, patch), (r) => `Version ${r.name} updated.`);
    }
    if (action === "delete") {
      return withSession(io, options, { write: true }, async ({ ctx }) => {
        const o = await ops();
        const docs = o.listDocs(ctx, { version: name }).length;
        if (!confirmOrPlan(io, options, { delete: name, docs }, () => `Delete version ${name} and its ${docs} doc(s) (versioned_docs/version-${name}/). Its URLs stop working.`)) return undefined;
        return o.deleteVersion(ctx, name);
      }, (r) => `Deleted version ${name} (${r!.deletedDocs} docs).`);
    }
    usage(`Unknown versions action "${action}".`, "Use list, create, update or delete.");
  },
};

export const localesCommand: Command = {
  name: "locales",
  usage: "locales <list|add|update|remove|status|save> [<code>] …",
  summary: "Site locales and translations: list, add / update / remove a locale, translation status of a locale (missing / stale / up to date), save one translated doc.",
  subcommands: [
    { name: "list", usage: "locales list", summary: "Locales (the default one is the translation source)." },
    { name: "add", usage: "locales add <code> --label <l> [--direction ltr|rtl]", summary: "Add a locale.", writes: true },
    { name: "update", usage: "locales update <code> [--label <l>] [--direction ltr|rtl]", summary: "Change a locale's label or direction.", writes: true },
    { name: "remove", usage: "locales remove <code> [--delete-translations] [--yes]", summary: "Remove a locale (plan unless --yes).", writes: true, destructive: true },
    { name: "status", usage: "locales status <code> [--pending]", summary: "Translation status of every doc for a locale." },
    { name: "save", usage: "locales save <code> --source <ref> --body <text|@file|-> [--title <t>] [--front-matter <json>]", summary: "Save the translation of one source doc (records the source hash for staleness).", writes: true },
  ],
  options: [
    ...PROJECT_OPTIONS,
    VERSION_OPTION,
    { name: "label", type: "string", description: "add / update: display label (e.g. Français)." },
    { name: "direction", type: "string", description: "add / update: ltr | rtl." },
    { name: "delete-translations", type: "boolean", description: "remove: delete the translated files too." },
    { name: "pending", type: "boolean", description: "status: only missing and stale docs." },
    { name: "source", type: "string", description: "save: the source doc (doc id, path or store id)." },
    { name: "title", type: "string", description: "save: translated title." },
    ...FRONT_MATTER_OPTIONS,
    YES_OPTION,
  ],
  async run({ io, options, positionals }) {
    const [action = "list", code] = positionals;
    if (action === "list") return withSession(io, options, {}, async ({ ctx }) => ({ locales: (await ops()).listLocales(ctx) }), (r) => table(r.locales as unknown as Record<string, unknown>[], ["code", "label", "direction"]));
    if (!code) usage(`locales ${action} needs a locale code.`);
    const direction = strOpt(options, "direction");
    if (direction && direction !== "ltr" && direction !== "rtl") usage("--direction must be ltr or rtl.");
    switch (action) {
      case "add":
        return withSession(io, options, { write: true }, async ({ ctx }) => (await ops()).addLocale(ctx, { code, label: strOpt(options, "label") ?? code, ...(direction ? { direction: direction as "ltr" | "rtl" } : {}) }), (r) => `Locale ${r.code} added.`);
      case "update": {
        const patch: Record<string, unknown> = {};
        if (strOpt(options, "label") !== undefined) patch.label = strOpt(options, "label");
        if (direction) patch.direction = direction;
        return withSession(io, options, { write: true }, async ({ ctx }) => (await ops()).updateLocale(ctx, code, patch), (r) => `Locale ${r.code} updated.`);
      }
      case "remove":
        return withSession(io, options, { write: true }, async ({ ctx }) => {
          const o = await ops();
          const del = boolOpt(options, "delete-translations");
          const translated = o.translationStatus(ctx, code).filter((e) => e.translationStoreId).length;
          if (!confirmOrPlan(io, options, { remove: code, translations: translated, deleteTranslations: del }, () => `Remove locale ${code} (${translated} translated doc(s) ${del ? "DELETED" : "kept on disk"}).`)) return undefined;
          return o.removeLocale(ctx, code, { deleteTranslations: del });
        }, (r) => `Removed ${code} (${r!.deletedDocs} docs deleted).`);
      case "status":
        return withSession(io, options, {}, async ({ ctx }) => {
          const all = (await ops()).translationStatus(ctx, code, refOpts(options).version ? { version: refOpts(options).version } : {});
          const count = (s: string) => all.filter((e) => e.status === s).length;
          return { locale: code, summary: { total: all.length, missing: count("missing"), stale: count("stale"), upToDate: count("upToDate") }, entries: boolOpt(options, "pending") ? all.filter((e) => e.status !== "upToDate") : all };
        }, (r) => `${code}: ${r.summary.upToDate}/${r.summary.total} up to date, ${r.summary.missing} missing, ${r.summary.stale} stale\n${table(r.entries as unknown as Record<string, unknown>[], ["docId", "status"])}`);
      case "save": {
        const source = strOpt(options, "source") ?? usage("locales save needs --source <ref>.");
        const body = bodyOpt(options) ?? usage("locales save needs --body <text|@file|->.");
        const fm = frontMatterOpt(options);
        return withSession(io, options, { write: true }, async ({ ctx }) => {
          const { saveTranslation } = await ops();
          const { docDetails } = await import("../../src/ai/tools");
          return docDetails(await saveTranslation(ctx, { source, locale: code, body, ...(refOpts(options).version ? { version: refOpts(options).version } : {}), ...(strOpt(options, "title") ? { title: strOpt(options, "title") } : {}), ...(fm ? { frontMatter: fm } : {}) }), { body: false });
        }, (r) => `Saved ${String(r.filePath)}`);
      }
      default:
        usage(`Unknown locales action "${action}".`, "Use list, add, update, remove, status or save.");
    }
  },
};

// Translatable front matter keys (sent to the agent with the body).
const TRANSLATABLE = ["title", "sidebar_label", "description", "pagination_label", "keywords"];

export const translateCommand: Command = {
  name: "translate",
  usage: "translate --to <locale> [--only-stale] [--limit <n>] [--version <v>] [--doc <ref>]",
  summary:
    "Translation work list for an agent: the docs of the default locale that are missing (or stale) in <locale>, each with its source title, translatable front matter and Markdown body. Translate each one and save it with `locales save <locale> --source <ref> --body @file --title …`, then run translate again until `remaining` is 0. Writes nothing.",
  options: [
    ...PROJECT_OPTIONS,
    VERSION_OPTION,
    { name: "to", type: "string", description: "Target locale code." },
    { name: "only-stale", type: "boolean", description: "Only translations whose source changed since they were made." },
    { name: "limit", type: "string", description: "Docs per batch (default 10): keep the batch small enough to translate in one go." },
    { name: "doc", type: "string", description: "Only this source doc." },
  ],
  async run({ io, options }) {
    const to = strOpt(options, "to") ?? usage("translate needs --to <locale>.", "e.g. agentdoc translate --to fr");
    const limit = numOpt(options, "limit") ?? 10;
    const version = refOpts(options).version;
    return withSession(io, options, {}, async ({ ctx }) => {
      const o = await ops();
      const site = o.getSiteConfig(ctx);
      const status = o.translationStatus(ctx, to, version ? { version } : {});
      const only = strOpt(options, "doc");
      const onlyId = only ? o.getDoc(ctx, only, { ...(version ? { version } : {}) }).storeId : null;
      const pending = status.filter((e) => (boolOpt(options, "only-stale") ? e.status === "stale" : e.status !== "upToDate")).filter((e) => !onlyId || e.sourceStoreId === onlyId);
      const batch = pending.slice(0, Math.max(1, limit));
      const items = batch.map((e) => {
        const d = o.getDoc(ctx, e.sourceStoreId, version ? { version } : {});
        const fm = d.page.frontMatter as Record<string, unknown>;
        return {
          source: d.storeId,
          docId: d.docId,
          status: e.status,
          filePath: d.filePath,
          title: d.title,
          frontMatter: Object.fromEntries(TRANSLATABLE.filter((k) => fm[k] !== undefined).map((k) => [k, fm[k]])),
          body: d.page.body,
          save: `locales save ${to} --source ${d.storeId} --title <translated title> --body @<file with the translated body>`,
        };
      });
      return {
        locale: to,
        sourceLocale: site.i18n.defaultLocale,
        total: status.length,
        pending: pending.length,
        remaining: Math.max(0, pending.length - items.length),
        items,
        instructions: [
          `Translate each item from ${site.i18n.defaultLocale} to ${to}: the title, the frontMatter values and the body.`,
          "Keep unchanged: code blocks and inline code, link targets (only translate the link text), heading anchors {#id}, admonition keywords (:::note), component names and props, front matter keys.",
          "Save each one with the `save` command shown (or the save_translation tool), then run `translate` again until remaining is 0, and finish with `lint --locale " + to + "`.",
          ...(site.styleGuide?.notes ? [`Style guide: ${site.styleGuide.notes}`] : []),
        ],
      };
    }, (r) => [`${r.pending} doc(s) to translate into ${r.locale} (showing ${r.items.length}, ${r.remaining} more after these):`, ...r.items.map((i) => `  - ${i.docId} [${i.status}] ${i.title}`), "", "Use --json to get the bodies."].join("\n"));
  },
};

export const blogCommand: Command = {
  name: "blog",
  usage: "blog <list|get|create|update|delete|authors|set-author> [args]",
  summary: "Blog posts (blog/) and authors (blog/authors.yml).",
  subcommands: [
    { name: "list", usage: "blog list [--drafts]", summary: "Posts, newest first." },
    { name: "get", usage: "blog get <ref>", summary: "One post with its body." },
    { name: "create", usage: "blog create <slug> --title <t> --body <text|@file|-> [--date YYYY-MM-DD] [--authors a,b] [--tags x,y]", summary: "Create a post.", writes: true },
    { name: "update", usage: "blog update <ref> [--body …] [--front-matter <json>] [--set k=v]", summary: "Patch a post.", writes: true },
    { name: "delete", usage: "blog delete <ref> [--yes]", summary: "Delete a post (plan unless --yes).", writes: true, destructive: true },
    { name: "authors", usage: "blog authors", summary: "Authors of blog/authors.yml." },
    { name: "set-author", usage: "blog set-author <id> --name <n> [--title <t>] [--url <u>] [--image-url <u>]", summary: "Create or update an author.", writes: true },
  ],
  options: [
    ...PROJECT_OPTIONS,
    LOCALE_OPTION,
    { name: "drafts", type: "boolean", description: "list: include drafts." },
    { name: "title", type: "string", description: "create: post title; set-author: author title." },
    { name: "date", type: "string", description: "create: YYYY-MM-DD (default today)." },
    { name: "authors", type: "string", description: "create: author ids, comma separated." },
    { name: "tags", type: "string", description: "create: tags, comma separated." },
    { name: "name", type: "string", description: "set-author: display name." },
    { name: "url", type: "string", description: "set-author: link." },
    { name: "image-url", type: "string", description: "set-author: avatar URL." },
    ...FRONT_MATTER_OPTIONS,
    YES_OPTION,
  ],
  async run({ io, options, positionals }) {
    const [action = "list", ref] = positionals;
    const locale = strOpt(options, "locale");
    const lo = locale ? { locale } : {};
    switch (action) {
      case "list":
        return withSession(io, options, {}, async ({ ctx }) => ({ posts: (await ops()).listBlogPosts(ctx, { ...lo, includeDrafts: boolOpt(options, "drafts") }).map((p) => ({ id: p.id, path: p.path, title: p.frontMatter.title, date: p.frontMatter.date, draft: p.frontMatter.draft === true })) }), (r) => table(r.posts, ["id", "title", "date"]));
      case "get":
        return withSession(io, options, {}, async ({ ctx }) => (await ops()).getBlogPost(ctx, positional(positionals, 1, "post ref", "blog get <ref>"), lo));
      case "create": {
        const slug = positional(positionals, 1, "slug", "blog create <slug> --title <t> --body …");
        const title = strOpt(options, "title") ?? usage("blog create needs --title.");
        const body = bodyOpt(options) ?? usage("blog create needs --body <text|@file|->.");
        const fm = frontMatterOpt(options);
        return withSession(io, options, { write: true }, async ({ ctx }) => (await ops()).createBlogPost(ctx, { slug, title, body, ...lo, ...(strOpt(options, "date") ? { date: strOpt(options, "date") } : {}), ...(listOpt(options, "authors") ? { authors: listOpt(options, "authors") } : {}), ...(listOpt(options, "tags") ? { tags: listOpt(options, "tags") } : {}), ...(fm ? { frontMatter: fm } : {}) }), (r) => `Created blog/${r.path}`);
      }
      case "update": {
        if (!ref) usage("blog update needs a post ref.");
        const fm = frontMatterOpt(options);
        const body = bodyOpt(options);
        if (!fm && body === undefined) usage("blog update needs --body, --front-matter or --set.");
        return withSession(io, options, { write: true }, async ({ ctx }) => (await ops()).updateBlogPost(ctx, ref, { ...(fm ? { frontMatter: fm } : {}), ...(body !== undefined ? { body } : {}) }, lo), (r) => `Updated blog/${r.path}`);
      }
      case "delete":
        if (!ref) usage("blog delete needs a post ref.");
        return withSession(io, options, { write: true }, async ({ ctx }) => {
          const o = await ops();
          const post = o.getBlogPost(ctx, ref, lo);
          if (!confirmOrPlan(io, options, { delete: `blog/${post.path}`, title: post.frontMatter.title }, () => `Delete the post blog/${post.path} (${String(post.frontMatter.title ?? "")}).`)) return undefined;
          await o.deleteBlogPost(ctx, post.id, lo);
          return { deleted: post.id };
        }, () => "Deleted.");
      case "authors":
        return withSession(io, options, {}, async ({ ctx }) => ({ authors: (await ops()).listAuthors(ctx) }), (r) => table(r.authors as unknown as Record<string, unknown>[], ["id", "name", "title"]));
      case "set-author": {
        if (!ref) usage("blog set-author needs an author id.");
        const name = strOpt(options, "name") ?? usage("blog set-author needs --name.");
        return withSession(io, options, { write: true }, async ({ ctx }) => (await ops()).setAuthor(ctx, { id: ref, name, ...(strOpt(options, "title") ? { title: strOpt(options, "title") } : {}), ...(strOpt(options, "url") ? { url: strOpt(options, "url") } : {}), ...(strOpt(options, "image-url") ? { image_url: strOpt(options, "image-url") } : {}) }), (r) => `Author ${r.id} saved.`);
      }
      default:
        usage(`Unknown blog action "${action}".`, "Use list, get, create, update, delete, authors or set-author.");
    }
  },
};

export const pagesCommand: Command = {
  name: "pages",
  usage: "pages <list|get|create|update|delete> [args]",
  summary: "Standalone Markdown pages (src/pages/*.md): home, about, changelog… Not part of any sidebar.",
  subcommands: [
    { name: "list", usage: "pages list", summary: "Pages with id, path and title." },
    { name: "get", usage: "pages get <ref>", summary: "One page with its body." },
    { name: "create", usage: "pages create <path> --body <text|@file|-> [--title <t>]", summary: "Create a page (path relative to src/pages/).", writes: true },
    { name: "update", usage: "pages update <ref> [--body …] [--front-matter <json>] [--set k=v]", summary: "Patch a page.", writes: true },
    { name: "delete", usage: "pages delete <ref> [--yes]", summary: "Delete a page (plan unless --yes).", writes: true, destructive: true },
  ],
  options: [...PROJECT_OPTIONS, LOCALE_OPTION, { name: "title", type: "string", description: "create: page title." }, ...FRONT_MATTER_OPTIONS, YES_OPTION],
  async run({ io, options, positionals }) {
    const [action = "list", ref] = positionals;
    const locale = strOpt(options, "locale");
    const lo = locale ? { locale } : {};
    switch (action) {
      case "list":
        return withSession(io, options, {}, async ({ ctx }) => ({ pages: (await ops()).listPages(ctx, lo).map((p) => ({ id: p.id, path: p.path, title: p.frontMatter.title })) }), (r) => table(r.pages, ["id", "path", "title"]));
      case "get":
        return withSession(io, options, {}, async ({ ctx }) => (await ops()).getPage(ctx, positional(positionals, 1, "page ref", "pages get <ref>"), lo));
      case "create": {
        const path = positional(positionals, 1, "page path", "pages create <path> --body …");
        const body = bodyOpt(options) ?? usage("pages create needs --body <text|@file|->.");
        const fm = frontMatterOpt(options);
        return withSession(io, options, { write: true }, async ({ ctx }) => (await ops()).createPage(ctx, { path, body, ...lo, ...(strOpt(options, "title") ? { title: strOpt(options, "title") } : {}), ...(fm ? { frontMatter: fm } : {}) }), (r) => `Created src/pages/${r.path}`);
      }
      case "update": {
        if (!ref) usage("pages update needs a page ref.");
        const fm = frontMatterOpt(options);
        const body = bodyOpt(options);
        if (!fm && body === undefined) usage("pages update needs --body, --front-matter or --set.");
        return withSession(io, options, { write: true }, async ({ ctx }) => (await ops()).updatePage(ctx, ref, { ...(fm ? { frontMatter: fm } : {}), ...(body !== undefined ? { body } : {}) }, lo), (r) => `Updated src/pages/${r.path}`);
      }
      case "delete":
        if (!ref) usage("pages delete needs a page ref.");
        return withSession(io, options, { write: true }, async ({ ctx }) => {
          const o = await ops();
          const page = o.getPage(ctx, ref, lo);
          if (!confirmOrPlan(io, options, { delete: `src/pages/${page.path}` }, () => `Delete src/pages/${page.path}.`)) return undefined;
          await o.deletePage(ctx, page.id, lo);
          return { deleted: page.id };
        }, () => "Deleted.");
      default:
        usage(`Unknown pages action "${action}".`, "Use list, get, create, update or delete.");
    }
  },
};

export const assetsCommand: Command = {
  name: "assets",
  usage: "assets <list|upload|download|usage|delete> [args]",
  summary: "Static files (static/**, images next to docs): list, upload a local file, download one, see which docs use it, delete it.",
  subcommands: [
    { name: "list", usage: "assets list [--prefix <p>]", summary: "Files with path, MIME type and size." },
    { name: "upload", usage: "assets upload <local-file> [--path static/img/x.png]", summary: "Upload a file (default path static/img/<name>).", writes: true },
    { name: "download", usage: "assets download <ref> --out <file>", summary: "Save a file's bytes locally." },
    { name: "usage", usage: "assets usage <ref>", summary: "Docs that reference the file." },
    { name: "delete", usage: "assets delete <ref> [--force] [--yes]", summary: "Delete a file (refused while used unless --force; plan unless --yes).", writes: true, destructive: true },
  ],
  options: [...PROJECT_OPTIONS, { name: "prefix", type: "string", description: "list: path prefix." }, { name: "path", type: "string", description: "upload: project path of the file." }, { name: "out", type: "string", description: "download: local file to write." }, { name: "force", type: "boolean", description: "delete: even when docs use it." }, YES_OPTION],
  async run({ io, options, positionals }) {
    const [action = "list", ref] = positionals;
    switch (action) {
      case "list":
        return withSession(io, options, {}, async ({ ctx }) => ({ assets: (await ops()).listAssets(ctx, strOpt(options, "prefix") ? { prefix: strOpt(options, "prefix") } : {}).map((a) => ({ id: a.id, path: a.path, mime: a.mime, size: a.size })) }), (r) => table(r.assets, ["path", "mime", "size"], { right: ["size"] }));
      case "upload": {
        const file = positional(positionals, 1, "local file", "assets upload <local-file>");
        let bytes: Uint8Array;
        try {
          bytes = new Uint8Array(readFileSync(file));
        } catch (err) {
          usage(`Cannot read ${file}: ${(err as Error).message}`);
        }
        const path = strOpt(options, "path") ?? `static/img/${basename(file)}`;
        return withSession(io, options, { write: true }, async ({ ctx }) => (await ops()).uploadAsset(ctx, { path, bytes }), (r) => `Uploaded ${r.path} (${r.size} bytes)`);
      }
      case "download": {
        if (!ref) usage("assets download needs a ref.");
        const out = strOpt(options, "out") ?? usage("assets download needs --out <file>.");
        return withSession(io, options, {}, async ({ ctx }) => {
          const bytes = await (await ops()).getAssetBytes(ctx, ref);
          return { file: writeOutFile(out, bytes), size: bytes.length };
        }, (r) => `Saved ${r.file}`);
      }
      case "usage":
        if (!ref) usage("assets usage needs a ref.");
        return withSession(io, options, {}, async ({ ctx }) => ({ usedBy: (await ops()).assetUsage(ctx, ref) }), (r) => table(r.usedBy, ["storeId", "title"]));
      case "delete":
        if (!ref) usage("assets delete needs a ref.");
        return withSession(io, options, { write: true }, async ({ ctx }) => {
          const o = await ops();
          const used = o.assetUsage(ctx, ref);
          if (!confirmOrPlan(io, options, { delete: ref, usedBy: used }, () => `Delete ${ref}${used.length ? ` — used by ${used.map((u) => u.title).join(", ")} (needs --force)` : ""}.`)) return undefined;
          await o.deleteAsset(ctx, ref, { force: boolOpt(options, "force") });
          return { deleted: ref };
        }, () => "Deleted.");
      default:
        usage(`Unknown assets action "${action}".`, "Use list, upload, download, usage or delete.");
    }
  },
};

export const configCommand: Command = {
  name: "config",
  usage: "config <get|set> [<key.path>] [--patch <json|@file>] [--set key.path=value] [--yes]",
  summary: "The site configuration (agentdoc.config.json): title, url / baseUrl, navbar, footer, i18n, blog, theme, llms.txt, style guide. `set` deep-merges a patch (null resets a key) and is site-wide: plan unless --yes.",
  subcommands: [
    { name: "get", usage: "config get [<key.path>]", summary: "The whole config, or one key (navbar.items, styleGuide…)." },
    { name: "set", usage: "config set [--patch <json|@file>] [--set navbar.title=Docs] [--yes]", summary: "Patch the config (plan unless --yes).", writes: true, destructive: true },
  ],
  options: [...PROJECT_OPTIONS, { name: "patch", type: "string", description: "set: partial config as JSON or @file." }, { name: "set", type: "string", multiple: true, description: "set: one key by dot path: --set tagline=\"Fast docs\" --set navbar.title=Docs." }, YES_OPTION],
  async run({ io, options, positionals }) {
    const [action = "get", key] = positionals;
    if (action === "get") {
      return withSession(io, options, {}, async ({ ctx }) => {
        const config = (await ops()).getSiteConfig(ctx) as unknown as Record<string, unknown>;
        if (!key) return config;
        let cur: unknown = config;
        for (const k of key.split(".")) cur = cur && typeof cur === "object" ? (cur as Record<string, unknown>)[k] : undefined;
        return { key, value: cur ?? null };
      });
    }
    if (action === "set") {
      const patch = { ...(jsonObjectOpt(options, "patch") ?? {}), ...dotPatch(multiOpt(options, "set").map((p) => {
        const i = p.indexOf("=");
        if (i <= 0) usage(`--set expects key.path=value, got "${p}".`);
        return [p.slice(0, i).trim(), parseScalar(p.slice(i + 1))] as [string, unknown];
      })) };
      if (!Object.keys(patch).length) usage("config set needs --patch <json> or --set key=value.");
      return withSession(io, options, { write: true }, async ({ ctx }) => {
        const o = await ops();
        const before = o.getSiteConfig(ctx) as unknown as Record<string, unknown>;
        const changes = Object.keys(patch).map((k) => ({ key: k, before: before[k] ?? null, after: patch[k] }));
        if (!confirmOrPlan(io, options, { patch, changes }, () => changes.map((c) => `${c.key}: ${JSON.stringify(c.before)} → ${JSON.stringify(c.after)}`).join("\n") + "\nEvery page changes on the next publish.")) return undefined;
        return o.updateSiteConfig(ctx, patch);
      }, () => "Site config updated.");
    }
    usage(`Unknown config action "${action}".`, "Use get or set.");
  },
};

export const redirectsCommand: Command = {
  name: "redirects",
  usage: "redirects <list|add|remove> [<from>] [<to>]",
  summary: "Redirects (old site path → new path or URL), published as small HTML pages. Moves add them automatically.",
  subcommands: [
    { name: "list", usage: "redirects list", summary: "Every redirect." },
    { name: "add", usage: "redirects add <from> <to> [--reason <r>]", summary: "Add a redirect.", writes: true },
    { name: "remove", usage: "redirects remove <from>", summary: "Remove a redirect.", writes: true },
  ],
  options: [...PROJECT_OPTIONS, { name: "reason", type: "string", description: "add: why (shown in the admin)." }],
  async run({ io, options, positionals }) {
    const [action = "list", from, to] = positionals;
    if (action === "list") return withSession(io, options, {}, async ({ ctx }) => ({ redirects: (await ops()).listRedirects(ctx) }), (r) => table(r.redirects as unknown as Record<string, unknown>[], ["from", "to", "reason"]));
    if (action === "add") {
      if (!from || !to) usage("redirects add needs <from> <to>.");
      return withSession(io, options, { write: true }, async ({ ctx }) => (await ops()).addRedirect(ctx, { from, to, ...(strOpt(options, "reason") ? { reason: strOpt(options, "reason") } : {}) }), (r) => `${r.from} → ${r.to}`);
    }
    if (action === "remove") {
      if (!from) usage("redirects remove needs <from>.");
      return withSession(io, options, { write: true }, async ({ ctx }) => {
        await (await ops()).removeRedirect(ctx, from);
        return { removed: from };
      }, () => `Removed ${from}.`);
    }
    usage(`Unknown redirects action "${action}".`, "Use list, add or remove.");
  },
};

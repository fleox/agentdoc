import { resolve } from "node:path";
import { isProjectDir, withSession } from "../ops/session";
import type { Command } from "./types";
import {
  bodyOpt,
  boolOpt,
  confirmOrPlan,
  FRONT_MATTER_OPTIONS,
  frontMatterOpt,
  jsonObjectOpt,
  LOCALE_OPTION,
  numOpt,
  positional,
  PROJECT_OPTIONS,
  refOpts,
  strOpt,
  table,
  usage,
  VERSION_OPTION,
  YES_OPTION,
} from "./util";

// docs, categories and sidebars: the content structure, all through src/ops.

const ops = () => import("../../src/ops");
const tools = () => import("../../src/ai/tools");

export const docsCommand: Command = {
  name: "docs",
  usage: "docs <list|get|create|update|delete|move|reorder|search> [args] [--version <v>] [--locale <l>]",
  summary: "Read and write doc pages of the project (Docusaurus docs/ folder): list, read (front matter + body + headings + inbound links), create, update, delete, move with link rewriting + redirect, reorder a folder, full-text search.",
  subcommands: [
    { name: "list", usage: "docs list [--dir <folder>] [--query <text>] [--no-drafts]", summary: "Docs of one version × locale with ref, title, permalink, file and position." },
    { name: "get", usage: "docs get <ref> [--body-only]", summary: "One doc: front matter, body, permalink, headings, sidebar, inbound links. <ref> = doc id, path, permalink or store id." },
    { name: "search", usage: "docs search <query> [--limit <n>]", summary: "Full-text search with excerpts." },
    { name: "create", usage: "docs create <path> [--title <t>] [--body <text|@file|->] [--front-matter <json>] [--set k=v] [--format md|mdx]", summary: "Create a doc (path relative to the docs folder).", writes: true },
    { name: "update", usage: "docs update <ref> [--body <text|@file|->] [--front-matter <json>] [--set k=v] [--replace-front-matter]", summary: "Patch the front matter and / or replace the body.", writes: true },
    { name: "delete", usage: "docs delete <ref> [--redirect-to <path>] [--yes]", summary: "Delete a doc (plan with its inbound links unless --yes).", writes: true, destructive: true },
    { name: "move", usage: "docs move <ref> <new-path> [--no-rewrite-links] [--no-redirect] [--yes]", summary: "Move / rename a doc, rewrite inbound links, add a redirect (plan unless --yes).", writes: true, destructive: true },
    { name: "reorder", usage: "docs reorder <dir> <path> <path>…", summary: "Order a folder's docs (sidebar_position 1..n).", writes: true },
  ],
  options: [
    ...PROJECT_OPTIONS.filter((o) => o.name !== "dir"),
    VERSION_OPTION,
    LOCALE_OPTION,
    { name: "dir", type: "string", description: "list: only docs under this folder (relative to the docs folder). A project folder (agentdoc.config.json) is taken as --project." },
    { name: "project", type: "string", description: "Work on the local AgentDoc project in this folder (what --dir means for the other commands)." },
    { name: "query", type: "string", description: "list: substring of title / id / path." },
    { name: "no-drafts", type: "boolean", description: "list: hide draft docs." },
    { name: "limit", type: "string", description: "search: maximum hits." },
    { name: "body-only", type: "boolean", description: "get: print only the Markdown body." },
    { name: "title", type: "string", description: "create: page title." },
    { name: "format", type: "string", description: "create: md (default) or mdx." },
    ...FRONT_MATTER_OPTIONS,
    { name: "replace-front-matter", type: "boolean", description: "update: replace the whole front matter." },
    { name: "redirect-to", type: "string", description: "delete: redirect the old URL here." },
    { name: "no-rewrite-links", type: "boolean", description: "move: don't rewrite links in other docs." },
    { name: "no-redirect", type: "boolean", description: "move: don't add a redirect from the old URL." },
    YES_OPTION,
  ],
  async run({ io, options, positionals }) {
    const [action = "list", a, b] = positionals;
    const ro = refOpts(options);
    // `docs list --dir x` filters by docs folder; the project folder is
    // --project — or --dir when it names a project folder (agentdoc.config.json),
    // like every other command.
    const dirOpt = strOpt(options, "dir");
    const dirIsProject = !!dirOpt && !strOpt(options, "project") && isProjectDir(resolve(dirOpt));
    if (dirOpt && !dirIsProject && action !== "list") {
      usage(`--dir ${dirOpt} is not an AgentDoc project folder.`, "The project folder of docs commands is --project <dir> (or --dir <project folder>); a docs sub-folder filter (--dir guides) only applies to `docs list`.");
    }
    const listDir = dirIsProject ? undefined : dirOpt;
    const sessionOpts = { ...options, dir: strOpt(options, "project") ?? (dirIsProject ? dirOpt : undefined) };
    switch (action) {
      case "list":
        return withSession(io, sessionOpts, {}, async ({ ctx }) => {
          const { listDocs } = await ops();
          const { summarizeDoc } = await tools();
          const docs = listDocs(ctx, { ...ro, ...(listDir ? { dir: listDir } : {}), ...(strOpt(options, "query") ? { query: strOpt(options, "query") } : {}), ...(boolOpt(options, "no-drafts") ? { includeDrafts: false } : {}) });
          return { total: docs.length, docs: docs.map(summarizeDoc) };
        }, (r) => {
          const rows = (r.docs as Record<string, unknown>[]).map((d) => ({ ...d, title: d.draft === true ? `${String(d.title ?? "")} (draft)` : d.title, position: d.sidebarPosition }));
          return `${table(rows, ["ref", "title", "permalink", "position"], { right: ["position"] })}\n${r.total} doc(s).`;
        });
      case "get": {
        const ref = positional(positionals, 1, "doc ref", "docs get <ref>");
        return withSession(io, sessionOpts, {}, async ({ ctx }) => {
          const { getDoc } = await ops();
          const { docDetails } = await tools();
          return docDetails(getDoc(ctx, ref, ro));
        }, (r) => (boolOpt(options, "body-only") ? String(r.body ?? "") : `${String(r.title)} — ${String(r.permalink)} (${String(r.filePath)})\n---\n${JSON.stringify(r.frontMatter, null, 2)}\n---\n${String(r.body ?? "")}`));
      }
      case "search": {
        const query = positionals.slice(1).join(" ");
        if (!query) usage("docs search needs a query.");
        return withSession(io, sessionOpts, {}, async ({ ctx }) => ({ hits: (await ops()).searchDocs(ctx, query, { ...ro, limit: numOpt(options, "limit") ?? 20 }) }), (r) => table(r.hits as unknown as Record<string, unknown>[], ["docId", "title", "permalink", "excerpt"]));
      }
      case "create": {
        const path = positional(positionals, 1, "doc path", "docs create <path>");
        const format = strOpt(options, "format");
        if (format && format !== "md" && format !== "mdx") usage("--format must be md or mdx.");
        return withSession(io, sessionOpts, { write: true }, async ({ ctx }) => {
          const { createDoc } = await ops();
          const { docDetails } = await tools();
          const fm = frontMatterOpt(options);
          const body = bodyOpt(options);
          return docDetails(await createDoc(ctx, { path, ...ro, ...(strOpt(options, "title") ? { title: strOpt(options, "title") } : {}), ...(fm ? { frontMatter: fm } : {}), ...(body !== undefined ? { body } : {}), ...(format ? { format: format as "md" | "mdx" } : {}) }), { body: false });
        }, (r) => `Created ${String(r.filePath)} → ${String(r.permalink)}`);
      }
      case "update": {
        const ref = positional(positionals, 1, "doc ref", "docs update <ref>");
        const fm = frontMatterOpt(options);
        const body = bodyOpt(options);
        if (!fm && body === undefined) usage("docs update needs --body, --front-matter or --set.");
        return withSession(io, sessionOpts, { write: true }, async ({ ctx }) => {
          const { updateDoc } = await ops();
          const { docDetails } = await tools();
          return docDetails(await updateDoc(ctx, ref, { ...(fm ? { frontMatter: fm } : {}), ...(body !== undefined ? { body } : {}), ...(boolOpt(options, "replace-front-matter") ? { replaceFrontMatter: true } : {}) }, ro), { body: false });
        }, (r) => `Updated ${String(r.filePath)}`);
      }
      case "delete": {
        const ref = positional(positionals, 1, "doc ref", "docs delete <ref>");
        return withSession(io, sessionOpts, { write: true }, async ({ ctx }) => {
          const { getDoc, deleteDoc } = await ops();
          const doc = getDoc(ctx, ref, ro);
          const redirectTo = strOpt(options, "redirect-to");
          const plan = { delete: doc.filePath, permalink: doc.permalink, inboundLinks: doc.inboundLinks, redirectTo: redirectTo ?? null };
          if (!confirmOrPlan(io, options, plan, () => [`Delete ${doc.filePath} (${doc.permalink}).`, doc.inboundLinks.length ? `${doc.inboundLinks.length} doc(s) link to it and will have broken links: ${doc.inboundLinks.map((l) => l.title).join(", ")}.` : "No doc links to it.", redirectTo ? `Redirect ${doc.permalink} → ${redirectTo}.` : "No redirect (pass --redirect-to to keep the URL working)."].join("\n"))) return undefined;
          return deleteDoc(ctx, doc.storeId, { ...ro, ...(redirectTo ? { redirectTo } : {}) });
        }, (r) => `Deleted ${String((r as { storeId: string }).storeId)}`);
      }
      case "move": {
        const ref = positional(positionals, 1, "doc ref", "docs move <ref> <new-path>");
        const to = positional(positionals, 2, "new path", "docs move <ref> <new-path>");
        const moveOpts = { ...ro, ...(boolOpt(options, "no-rewrite-links") ? { rewriteLinks: false } : {}), ...(boolOpt(options, "no-redirect") ? { redirect: false } : {}) };
        return withSession(io, sessionOpts, { write: true }, async ({ ctx }) => {
          const { moveDoc } = await ops();
          if (options.yes !== true) {
            const { dryRun } = await import("../ops/dryRun");
            const { result, changed } = await dryRun(ctx, (copy) => moveDoc(copy, ref, to, moveOpts));
            confirmOrPlan(io, options, { ...result, changedDocuments: changed.length }, () =>
              [`Move ${result.from.permalink} → ${result.to.permalink}.`, `Links rewritten in ${result.rewritten.length} doc(s)${result.rewritten.length ? `: ${result.rewritten.map((r) => `${r.storeId} (${r.links})`).join(", ")}` : ""}.`, result.redirect ? `Redirect ${result.redirect.from} → ${result.redirect.to}.` : "No redirect."].join("\n"),
            );
            return undefined;
          }
          return moveDoc(ctx, ref, to, moveOpts);
        }, (r) => `Moved ${r!.from.permalink} → ${r!.to.permalink} (${r!.rewritten.length} doc(s) rewritten)`);
      }
      case "reorder": {
        const dir = a ?? usage("docs reorder needs <dir> and the paths in order.");
        const paths = positionals.slice(2);
        if (!paths.length || !b) usage("docs reorder needs the doc paths in the wanted order.", "e.g. docs reorder guides guides/install.md guides/configure.md");
        return withSession(io, sessionOpts, { write: true }, async ({ ctx }) => (await ops()).reorderDocs(ctx, dir === "." ? "" : dir, paths, ro), (r) => `Reordered: ${r.updated} doc(s) updated.`);
      }
      default:
        usage(`Unknown docs action "${action}".`, "Use list, get, search, create, update, delete, move or reorder.");
    }
  },
};

export const categoriesCommand: Command = {
  name: "categories",
  usage: "categories <list|set|delete> [<dir>] [--label <l>] [--position <n>] …",
  summary: "Docs folders' _category_.json: label, position, collapsed state, description and link (generated index or a doc).",
  subcommands: [
    { name: "list", usage: "categories list", summary: "Category metadata of every docs folder." },
    { name: "set", usage: "categories set <dir> [--label <l>] [--position <n>] [--collapsed true|false] [--description <d>] [--link <json>]", summary: "Create or patch a folder's _category_.json.", writes: true },
    { name: "delete", usage: "categories delete <dir> [--yes]", summary: "Remove a folder's _category_.json (the docs stay).", writes: true, destructive: true },
  ],
  options: [
    ...PROJECT_OPTIONS,
    VERSION_OPTION,
    LOCALE_OPTION,
    { name: "label", type: "string", description: "set: sidebar label." },
    { name: "position", type: "string", description: "set: position among siblings." },
    { name: "collapsed", type: "string", description: "set: true / false." },
    { name: "collapsible", type: "string", description: "set: true / false." },
    { name: "description", type: "string", description: "set: description (generated index)." },
    { name: "link", type: "string", description: 'set: category link JSON, e.g. {"type":"generated-index"} or {"type":"doc","id":"guides/index"}; "null" removes it.' },
    YES_OPTION,
  ],
  async run({ io, options, positionals }) {
    const [action = "list", dir] = positionals;
    const ro = refOpts(options);
    if (action === "list") return withSession(io, options, {}, async ({ ctx }) => ({ categories: (await ops()).listCategories(ctx, ro) }), (r) => table(r.categories as unknown as Record<string, unknown>[], ["dir", "label", "position", "collapsed"]));
    if (action === "set") {
      if (!dir) usage("categories set needs a folder.");
      const patch: Record<string, unknown> = {};
      if (strOpt(options, "label") !== undefined) patch.label = strOpt(options, "label");
      if (numOpt(options, "position") !== undefined) patch.position = numOpt(options, "position");
      for (const k of ["collapsed", "collapsible"]) if (strOpt(options, k) !== undefined) patch[k] = strOpt(options, k) === "true";
      if (strOpt(options, "description") !== undefined) patch.description = strOpt(options, "description");
      if (strOpt(options, "link") !== undefined) patch.link = strOpt(options, "link") === "null" ? null : jsonObjectOpt(options, "link");
      return withSession(io, options, { write: true }, async ({ ctx }) => (await ops()).setCategory(ctx, { dir, ...ro, ...patch }), (r) => `Category ${r.dir}: ${r.label ?? "(no label)"}`);
    }
    if (action === "delete") {
      if (!dir) usage("categories delete needs a folder.");
      return withSession(io, options, { write: true }, async ({ ctx }) => {
        if (!confirmOrPlan(io, options, { delete: `${dir}/_category_.json` }, () => `Remove ${dir}/_category_.json (the docs in the folder stay).`)) return undefined;
        await (await ops()).deleteCategory(ctx, dir, ro);
        return { deleted: dir };
      }, () => `Removed the category metadata of ${dir}.`);
    }
    usage(`Unknown categories action "${action}".`, "Use list, set or delete.");
  },
};

export const sidebarsCommand: Command = {
  name: "sidebars",
  usage: "sidebars <get|set> [--version <v>] [--resolved] [--file <json|@file>]",
  summary: "The sidebars of a version (sidebars.json, Docusaurus shape): read them as written or resolved, or replace them.",
  subcommands: [
    { name: "get", usage: "sidebars get [--resolved]", summary: "sidebars.json content, or the resolved tree (labels + hrefs) with --resolved." },
    { name: "set", usage: "sidebars set --file <json|@file> [--yes]", summary: "Replace the sidebars of a version (plan unless --yes).", writes: true, destructive: true },
  ],
  options: [...PROJECT_OPTIONS, VERSION_OPTION, LOCALE_OPTION, { name: "resolved", type: "boolean", description: "get: the resolved tree." }, { name: "file", type: "string", description: "set: the sidebars object as JSON or @file." }, YES_OPTION],
  async run({ io, options, positionals }) {
    const [action = "get"] = positionals;
    const ro = refOpts(options);
    if (action === "get") {
      return withSession(io, options, {}, async ({ ctx }) => {
        const o = await ops();
        return boolOpt(options, "resolved") ? { resolved: o.getResolvedSidebars(ctx, ro) } : o.getSidebars(ctx, ro.version);
      });
    }
    if (action === "set") {
      const sidebars = jsonObjectOpt(options, "file");
      if (!sidebars) usage("sidebars set needs --file <json|@file>.");
      return withSession(io, options, { write: true }, async ({ ctx }) => {
        const o = await ops();
        const before = o.getSidebars(ctx, ro.version);
        if (!confirmOrPlan(io, options, { version: ro.version ?? "current", before: before.sidebars, after: sidebars }, () => `Replace the sidebars of ${ro.version ?? "current"}: ${Object.keys(before.sidebars).join(", ") || "(none)"} → ${Object.keys(sidebars).join(", ")}.`)) return undefined;
        return o.setSidebars(ctx, ro.version ?? "current", sidebars as never);
      }, () => "Sidebars saved.");
    }
    usage(`Unknown sidebars action "${action}".`, "Use get or set.");
  },
};

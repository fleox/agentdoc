#!/usr/bin/env node
// Extracts the golden references of a REAL Docusaurus build, for the AgentDoc
// golden tests (src/core/project.test.ts, src/publish/build.test.ts…).
//
//   node scripts/extract-docusaurus-golden.mjs <site-dir> <out-prefix>
//
// <site-dir> is a Docusaurus project on which `npx docusaurus build` has just
// run (it holds build/ and .docusaurus/). Writes:
//
//   <out-prefix>.sitemap.xml   build/sitemap.xml, verbatim
//   <out-prefix>.sidebar.json  the version metadata's `docsSidebars`
//   <out-prefix>.docs.json     the version metadata's `docs` (id, title,
//                              description, sidebar per doc id)
//   <out-prefix>.pages.json    what each built page shows, per doc id: its
//                              permalink, sidebar position, unlisted flag, tags,
//                              previous / next links (the doc metadata files of
//                              .docusaurus/…/default/*.json), heading ids and
//                              TOC ids (read from build/<permalink>/index.html);
//                              per generated index: title, description,
//                              previous / next; per tag page: label and doc ids
//
// The version metadata is the props JSON of the docs version route, which
// Docusaurus writes to .docusaurus/docusaurus-plugin-content-docs/default/p/
// (`{ "version": { …, "docsSidebars": {…}, "docs": {…} } }`). JSON files are
// written with JSON.stringify(value, null, 2) + "\n", keys in Docusaurus order.
// See fixtures/README.md.

import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const [siteArg, outArg] = process.argv.slice(2);
if (!siteArg || !outArg) {
  console.error("usage: node scripts/extract-docusaurus-golden.mjs <site-dir> <out-prefix>");
  process.exit(2);
}
const site = resolve(siteArg);
const out = resolve(outArg);

const sitemap = join(site, "build", "sitemap.xml");
if (!existsSync(sitemap)) throw new Error(`${sitemap} not found: run \`npx docusaurus build\` in ${site} first`);

const propsDir = join(site, ".docusaurus", "docusaurus-plugin-content-docs", "default", "p");
let version = null;
for (const name of readdirSync(propsDir).sort()) {
  if (!name.endsWith(".json")) continue;
  const data = JSON.parse(readFileSync(join(propsDir, name), "utf8"));
  if (data && typeof data === "object" && data.version && data.version.docsSidebars && data.version.docs) {
    version = data.version;
    break;
  }
}
if (!version) throw new Error(`No version metadata (docsSidebars + docs) found in ${propsDir}`);

// ── Per-page details ──
const metaDir = join(site, ".docusaurus", "docusaurus-plugin-content-docs", "default");
const nav = (n) => (n ? { title: n.title, permalink: n.permalink } : undefined);
const htmlOf = (permalink) => {
  const file = join(site, "build", ...permalink.split("/").filter(Boolean), "index.html");
  return existsSync(file) ? readFileSync(file, "utf8") : "";
};
const decode = (s) => s.replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
const docs = {};
for (const name of readdirSync(metaDir).sort()) {
  if (!name.startsWith("site-docs-") || !name.endsWith(".json")) continue;
  const m = JSON.parse(readFileSync(join(metaDir, name), "utf8"));
  const html = htmlOf(m.permalink);
  const article = html.slice(html.indexOf("<article"), html.indexOf("</article>"));
  const headings = [...article.matchAll(/<h([2-6]) class="anchor[^"]*" id="([^"]+)"/g)].map((h) => [Number(h[1]), decode(h[2])]);
  const toc = [...new Set([...html.matchAll(/<a href="#([^"]+)" class="table-of-contents__link/g)].map((t) => decode(t[1])))];
  docs[m.id] = {
    permalink: m.permalink,
    ...(m.sidebarPosition !== undefined ? { sidebarPosition: m.sidebarPosition } : {}),
    unlisted: m.unlisted,
    tags: m.tags.map((t) => ({ label: t.label, permalink: t.permalink })),
    ...(m.previous ? { previous: nav(m.previous) } : {}),
    ...(m.next ? { next: nav(m.next) } : {}),
    headings,
    toc,
  };
}
const generatedIndexes = {};
const tags = {};
for (const name of readdirSync(propsDir).sort()) {
  if (!name.endsWith(".json")) continue;
  const data = JSON.parse(readFileSync(join(propsDir, name), "utf8"));
  const gi = data.categoryGeneratedIndex;
  if (gi) generatedIndexes[gi.permalink] = { title: gi.title, ...(gi.description ? { description: gi.description } : {}), ...(gi.navigation.previous ? { previous: nav(gi.navigation.previous) } : {}), ...(gi.navigation.next ? { next: nav(gi.navigation.next) } : {}) };
  if (data.tag) tags[data.tag.permalink] = { label: data.tag.label, docIds: data.tag.items.map((i) => i.id) };
}
const sortKeys = (o) => Object.fromEntries(Object.keys(o).sort().map((k) => [k, o[k]]));

const write = (path, value) => writeFileSync(path, JSON.stringify(value, null, 2) + "\n");
writeFileSync(`${out}.sitemap.xml`, readFileSync(sitemap));
write(`${out}.sidebar.json`, version.docsSidebars);
write(`${out}.docs.json`, version.docs);
write(`${out}.pages.json`, { docs: sortKeys(docs), generatedIndexes: sortKeys(generatedIndexes), tags: sortKeys(tags) });
console.log(`Wrote ${out}.sitemap.xml, ${out}.sidebar.json, ${out}.docs.json, ${out}.pages.json (${Object.keys(version.docs).length} docs, sidebars: ${Object.keys(version.docsSidebars).join(", ")})`);

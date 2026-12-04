import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Window } from "happy-dom";
import { describe, expect, it } from "vitest";
import { createDoc } from "../ops/docs";
import { createPage } from "../ops/pages";
import { buildSite } from "../ops/publish";
import { updateSiteConfig } from "../ops/site";
import { setupTestDocs } from "../ops/testing";
import { splitFrontMatter } from "../core/frontMatter";

// Security pass on the publisher output: Markdown, raw HTML, link hrefs,
// front matter, MDX attributes, admonition titles, code titles and mermaid
// written by an attacker (xss-payload.fixture.mdx) must not produce
// anything executable in the built site. Every HTML file is parsed and
// checked: no script except the theme's own, no event handler attribute,
// no javascript: / vbscript: / data:text/html URL, no active embedding tag.

const PAYLOAD = readFileSync(join(__dirname, "xss-payload.fixture.mdx"), "utf8");
const THEME_INLINE_SCRIPT = "(function(){try{var d=document.documentElement";
const URL_ATTRS = ["href", "src", "action", "formaction", "data", "xlink:href", "poster", "srcset", "background", "content"];

function scan(path: string, html: string, allow: { form?: boolean; refresh?: boolean; redirectScript?: boolean } = {}): string[] {
  const findings: string[] = [];
  const window = new Window();
  window.document.write(html);
  for (const el of window.document.querySelectorAll("*")) {
    const tag = el.tagName.toLowerCase();
    if (tag === "script") {
      const src = el.getAttribute("src");
      const text = el.textContent ?? "";
      const ok = (src && /^\/(?:[\w-]+\/)*theme-assets\/[\w.-]+\.js$/.test(src)) || (!src && text.startsWith(THEME_INLINE_SCRIPT)) || (allow.redirectScript && !src && /^location\.replace\(/.test(text));
      if (!ok) findings.push(`${path}: <script ${src ?? text.slice(0, 60)}>`);
    }
    if (["iframe", "object", "embed", "base", "frame", "frameset", "applet", "link"].includes(tag)) {
      if (!(tag === "link" && /^(stylesheet|canonical|alternate|icon|preload|manifest)$/.test(el.getAttribute("rel") ?? ""))) findings.push(`${path}: <${tag}>`);
    }
    if (tag === "form" && !allow.form) findings.push(`${path}: <form>`);
    if (tag === "meta" && /refresh/i.test(el.getAttribute("http-equiv") ?? "") && !allow.refresh) findings.push(`${path}: meta refresh`);
    if (tag === "style" && /javascript:|expression\(|@import/i.test(el.textContent ?? "")) findings.push(`${path}: <style> with script`);
    for (const attr of Array.from(el.attributes)) {
      const name = attr.name.toLowerCase();
      const value = (attr.value ?? "").replace(/[\u0000- ]/g, "");
      if (name.startsWith("on")) findings.push(`${path}: ${tag}[${name}]`);
      if (URL_ATTRS.includes(name) && /^(javascript|vbscript|data:text\/html|data:image\/svg)/i.test(value)) findings.push(`${path}: ${tag}[${name}=${value.slice(0, 40)}]`);
      if (name === "style" && /javascript:|expression\(|url\(/i.test(value)) findings.push(`${path}: ${tag}[style=${value.slice(0, 40)}]`);
      if (name === "srcdoc") findings.push(`${path}: ${tag}[srcdoc]`);
    }
  }
  window.close();
  return findings;
}

describe("publisher output is inert for hostile content", () => {
  it("escapes or drops every XSS payload (Markdown, raw HTML, hrefs, front matter, MDX attributes, mermaid)", async () => {
    const t = await setupTestDocs({ fixture: "starter" });
    await updateSiteConfig(t.ctx, {
      title: 'Docs </title><script>alert("site")</script>',
      favicon: "javascript:alert('favicon')",
      image: "javascript:alert('image')",
      docs: { routeBasePath: "docs", editUrl: "javascript:alert('editUrl')/", showLastUpdateAuthor: true, showLastUpdateTime: true },
      tagline: '<img src=x onerror=alert("tagline")>',
      navbar: { title: '<script>alert("nav")</script>', logo: { alt: '"><script>alert("alt")</script>', src: "javascript:alert('logo')", href: "javascript:alert('logohref')" }, items: [{ label: "evil", href: "javascript:alert('nav')" }, { type: "html", value: '<img src=x onerror=alert("navhtml")><a href="javascript:alert(1)">x</a>' }] },
      footer: { style: "dark", links: [{ title: "x", items: [{ label: "f", href: "javascript:alert('foot')" }, { html: '<script>alert("foothtml")</script><a href="javascript:x">y</a>' }] }], copyright: '<img src=x onerror=alert("copy")>' },
      announcementBar: { id: "a", content: '<script>alert("ann")</script><a href="javascript:alert(1)" onclick="alert(2)">x</a>' },
    });
    const { frontMatter, body } = splitFrontMatter(PAYLOAD);
    await createDoc(t.ctx, { path: "x/evil.mdx", format: "mdx", frontMatter: frontMatter as Record<string, unknown>, body });
    await createPage(t.ctx, { path: "evil.md", frontMatter: { title: '"><script>alert("page")</script>' }, body: '<script>alert("pagebody")</script>\n\n[x](javascript:alert(1))\n' });

    const build = await buildSite(t.ctx);
    const html = [...build.files].filter(([p]) => p.endsWith(".html"));
    expect(html.map(([p]) => p)).toEqual(expect.arrayContaining(["docs/x/evil/index.html", "evil/index.html"]));
    const findings: string[] = [];
    for (const [path, content] of html) {
      const text = typeof content === "string" ? content : new TextDecoder().decode(content);
      const isRedirect = /http-equiv="refresh"/i.test(text) && text.length < 2000;
      findings.push(...scan(path, text, { form: path.endsWith("search/index.html"), refresh: isRedirect, redirectScript: isRedirect }));
    }
    expect(findings).toEqual([]);

    // The payloads are still visible as text where they were text.
    const page = String(build.files.get("docs/x/evil/index.html"));
    expect(page).toContain("&lt;script&gt;alert(&quot;fmtitle&quot;)&lt;/script&gt;");
    expect(page).toContain('<pre class="mermaid">graph TD; A[&quot;&lt;img src=x onerror=alert(&#39;mermaid&#39;)&gt;&quot;]');
    // The search index is data (titles verbatim); the theme's search UI
    // escapes every field before inserting results.
    const search = String(build.files.get("search-index-en.json"));
    expect(search).toContain('alert(\\"fmtitle\\")');
    const client = String(build.files.get("theme-assets/default.js"));
    expect(client).toContain("esc(doc.t)");
    expect(client).toContain("esc(doc.b)");
  });

  it("keeps a <summary> that carries attributes as the summary (attributes dropped)", async () => {
    const t = await setupTestDocs({ fixture: "starter" });
    await createDoc(t.ctx, { path: "d.md", title: "D", body: '<details><summary onclick="alert(1)">Open me</summary>Hidden</details>\n' });
    const build = await buildSite(t.ctx, { only: ["/docs/d"] });
    const page = String(build.files.get("docs/d/index.html"));
    expect(page).toContain('<details class="details"><summary>Open me</summary>');
    expect(page).not.toContain("onclick");
  });
});

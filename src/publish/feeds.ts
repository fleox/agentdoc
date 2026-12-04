// Blog RSS 2.0 and Atom feeds (`<blogBase>/rss.xml`, `<blogBase>/atom.xml`).
// Deterministic: dates come from the posts, never from the clock.

import { joinUrl, stripBaseUrl, trimSlashes } from "../core/routes";
import { escapeHtml } from "./html";
import { absoluteUrl, publicPath, type RenderContext } from "./render";
import { renderMarkdown } from "./markdown";

const FEED_LIMIT = 20;

function isoDate(date: string): string {
  const d = new Date(date.length === 10 ? `${date}T00:00:00Z` : date);
  return Number.isNaN(d.getTime()) ? "1970-01-01T00:00:00.000Z" : d.toISOString();
}

function rfc822(date: string): string {
  return new Date(isoDate(date)).toUTCString();
}

const cdata = (s: string) => `<![CDATA[${s.replace(/\]\]>/g, "]]]]><![CDATA[>")}]]>`;

/** Feed files of the context's locale: [uploadPath, content][]. Empty when the blog or feeds are off. */
export async function renderFeedsAsync(ctx: RenderContext): Promise<[string, string][]> {
  const { model } = ctx;
  const site = model.site;
  if (!site.blog || site.blog.enabled === false || site.blog.feed === false || !model.blogBase) return [];
  const posts = (model.blog ?? []).filter((p) => !p.draft && !p.unlisted).slice(0, FEED_LIMIT);
  const blogUrl = absoluteUrl(site, publicPath(site, model.blogBase));
  const title = site.blog.title ?? `${site.title} Blog`;
  const description = site.blog.description ?? `${site.title} Blog`;
  const updated = posts.length ? isoDate(posts[0].date) : "1970-01-01T00:00:00.000Z";
  const dir = trimSlashes(stripBaseUrl(model.blogBase, site.baseUrl) ?? model.blogBase);
  const items: { title: string; url: string; date: string; html: string; summary?: string; authors: string[]; tags: string[] }[] = [];
  for (const post of posts) {
    const raw = ctx.source.blog.find((b) => b.id === post.storeId);
    const md = await renderMarkdown(raw?.body ?? "", { strings: ctx.strings, resolveAsset: (src) => (src.startsWith("/") ? absoluteUrl(site, joinUrl(site.baseUrl, src)) : src) });
    items.push({ title: post.title, url: absoluteUrl(site, publicPath(site, post.permalink)), date: post.date, html: md.html, summary: post.description, authors: post.authors.map((a) => a.name), tags: post.tags.map((t) => t.label) });
  }
  const rss =
    `<?xml version="1.0" encoding="utf-8"?>\n<rss version="2.0" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:content="http://purl.org/rss/1.0/modules/content/">\n<channel>\n` +
    `<title>${escapeHtml(title)}</title>\n<link>${escapeHtml(blogUrl)}</link>\n<description>${escapeHtml(description)}</description>\n<lastBuildDate>${rfc822(updated)}</lastBuildDate>\n<language>${escapeHtml(model.locale.htmlLang ?? model.locale.code)}</language>\n` +
    items
      .map(
        (i) =>
          `<item>\n<title>${escapeHtml(i.title)}</title>\n<link>${escapeHtml(i.url)}</link>\n<guid>${escapeHtml(i.url)}</guid>\n<pubDate>${rfc822(i.date)}</pubDate>\n` +
          (i.summary ? `<description>${escapeHtml(i.summary)}</description>\n` : "") +
          `<content:encoded>${cdata(i.html)}</content:encoded>\n` +
          i.authors.map((a) => `<dc:creator>${escapeHtml(a)}</dc:creator>\n`).join("") +
          i.tags.map((t) => `<category>${escapeHtml(t)}</category>\n`).join("") +
          `</item>\n`,
      )
      .join("") +
    `</channel>\n</rss>\n`;
  const atom =
    `<?xml version="1.0" encoding="utf-8"?>\n<feed xmlns="http://www.w3.org/2005/Atom">\n<id>${escapeHtml(blogUrl)}</id>\n<title>${escapeHtml(title)}</title>\n<updated>${updated}</updated>\n` +
    `<link rel="alternate" href="${escapeHtml(blogUrl)}"/>\n<subtitle>${escapeHtml(description)}</subtitle>\n` +
    items
      .map(
        (i) =>
          `<entry>\n<title type="html">${escapeHtml(i.title)}</title>\n<id>${escapeHtml(i.url)}</id>\n<link href="${escapeHtml(i.url)}"/>\n<updated>${isoDate(i.date)}</updated>\n` +
          (i.summary ? `<summary type="html">${escapeHtml(i.summary)}</summary>\n` : "") +
          `<content type="html">${escapeHtml(i.html)}</content>\n` +
          i.authors.map((a) => `<author><name>${escapeHtml(a)}</name></author>\n`).join("") +
          i.tags.map((t) => `<category term="${escapeHtml(t)}"/>\n`).join("") +
          `</entry>\n`,
      )
      .join("") +
    `</feed>\n`;
  return [
    [`${dir ? dir + "/" : ""}rss.xml`, rss],
    [`${dir ? dir + "/" : ""}atom.xml`, atom],
  ];
}

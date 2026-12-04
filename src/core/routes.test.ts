import { describe, expect, it } from "vitest";
import {
  applyTrailingSlash,
  blogPathInfo,
  canonicalPath,
  docFilePath,
  docIdOf,
  docSlug,
  docStoreId,
  docPermalink,
  isDocFile,
  joinDocUrl,
  pageSlug,
  parseDocStoreId,
  parseNumberPrefix,
  relativePath,
  resolvePathname,
  routeToFilePath,
  routeToFilePaths,
  normalizeTag,
} from "./routes";
import type { SiteConfig } from "./types";

describe("number prefixes (DefaultNumberPrefixParser)", () => {
  it.each([
    ["01-intro", "intro", 1],
    ["1.intro", "intro", 1],
    ["1_intro", "intro", 1],
    ["1 - intro", "intro", 1],
    ["001 -- intro", "intro", 1],
    ["12345-x", "x", 12345],
    ["intro", "intro", undefined],
    ["2021-01-31-blog", "2021-01-31-blog", undefined],
    ["2021_01_31", "2021_01_31", undefined],
    ["1.0-beta", "1.0-beta", undefined],
    
    ["1-", "1-", undefined],
    ["1", "1", undefined],
  ])("%s", (input, filename, prefix) => {
    expect(parseNumberPrefix(input)).toEqual(prefix === undefined ? { filename } : { filename, numberPrefix: prefix });
  });
});

describe("doc ids and slugs", () => {
  it("derives ids like Docusaurus", () => {
    expect(docIdOf("01-guides/02-install.md")).toBe("guides/install");
    expect(docIdOf("01-guides/02-install.md", { parse_number_prefixes: false })).toBe("01-guides/02-install");
    expect(docIdOf("guides/install.mdx", { id: "setup" })).toBe("guides/setup");
    expect(docIdOf("intro.md")).toBe("intro");
  });

  it("computes slugs", () => {
    expect(docSlug("guides/install.md")).toBe("/guides/install");
    expect(docSlug("01-guides/02-install.md")).toBe("/guides/install");
    expect(docSlug("guides/index.md")).toBe("/guides/");
    expect(docSlug("guides/README.md")).toBe("/guides/");
    expect(docSlug("guides/guides.md")).toBe("/guides/");
    expect(docSlug("index.md")).toBe("/");
    expect(docSlug("guides/install.md", { slug: "/custom" })).toBe("/custom");
    expect(docSlug("guides/install.md", { slug: "setup" })).toBe("/guides/setup");
    expect(docSlug("guides/install.md", { slug: "../top" })).toBe("/top");
    expect(docSlug("guides/install.md", { id: "setup" })).toBe("/guides/setup");
    expect(docSlug("guides/index.md", { slug: "home" })).toBe("/guides/home");
  });

  it("resolves pathnames", () => {
    expect(resolvePathname("b", "/a/")).toBe("/a/b");
    expect(resolvePathname("../b", "/a/c/")).toBe("/a/b");
    expect(resolvePathname("b", "/a/x")).toBe("/a/b");
    expect(relativePath("a/b", "a/c/d.md")).toBe("../c/d.md");
    expect(relativePath("a", "a/d.md")).toBe("./d.md");
    expect(relativePath("", "x.md")).toBe("./x.md");
  });
});

const site = (over: Partial<SiteConfig> = {}) => ({ baseUrl: "/", i18n: { defaultLocale: "en", locales: ["en", "fr"] }, docs: { routeBasePath: "docs" }, ...over }) as SiteConfig;

describe("permalinks", () => {
  const versions = [{ id: "2.0", name: "2.0" }, { id: "1.0", name: "1.0" }];
  it("adds baseUrl, locale, routeBasePath and version segments", () => {
    expect(docPermalink({ site: site(), versions: [], version: { name: "current" }, locale: "en" }, "/intro")).toBe("/docs/intro");
    expect(docPermalink({ site: site({ baseUrl: "/b/" }), versions: [], version: { name: "current" }, locale: "fr" }, "/intro")).toBe("/b/fr/docs/intro");
    expect(docPermalink({ site: site(), versions, version: { name: "current" }, locale: "en" }, "/intro")).toBe("/docs/next/intro");
    expect(docPermalink({ site: site(), versions, version: { name: "2.0" }, locale: "en" }, "/intro")).toBe("/docs/intro");
    expect(docPermalink({ site: site(), versions, version: { name: "1.0" }, locale: "en" }, "/intro")).toBe("/docs/1.0/intro");
    expect(docPermalink({ site: site({ docs: { routeBasePath: "/" } }), versions: [], version: { name: "current" }, locale: "en" }, "/")).toBe("/");
    expect(docPermalink({ site: site({ docs: { routeBasePath: "docs", lastVersion: "current" } }), versions, version: { name: "current" }, locale: "en" }, "/x")).toBe("/docs/x");
  });

  it("keeps the trailing slash of category index slugs (Docusaurus normalizeUrl)", () => {
    const c = { site: site(), versions: [], version: { name: "current" }, locale: "en" };
    expect(docPermalink(c, docSlug("guides/index.md"))).toBe("/docs/guides/");
    expect(docPermalink(c, docSlug("02-guides/widgets/widgets.md"))).toBe("/docs/guides/widgets/");
    expect(docPermalink(c, docSlug("guides/a.md", { slug: "/custom/" }))).toBe("/docs/custom/");
    expect(docPermalink(c, docSlug("index.md"))).toBe("/docs");
    expect(docPermalink({ ...c, site: site({ docs: { routeBasePath: "/" } }) }, docSlug("index.md"))).toBe("/");
    expect(joinDocUrl("/", "/guides/")).toBe("/guides/");
  });

  it("tags", () => {
    expect(normalizeTag("Getting Started", "/docs/tags")).toEqual({ label: "Getting Started", permalink: "/docs/tags/getting-started" });
    expect(normalizeTag({ label: "API", permalink: "/api" }, "/docs/tags")).toEqual({ label: "API", permalink: "/docs/tags/api" });
  });
});

describe("files and store ids", () => {
  it("maps routes to files", () => {
    expect(routeToFilePath("/")).toBe("index.html");
    expect(routeToFilePath("/a/b")).toBe("a/b/index.html");
    expect(routeToFilePath("/a/b", { trailingSlash: false })).toBe("a/b.html");
    expect(routeToFilePaths("/a/b", { trailingSlash: false })).toEqual(["a/b/index.html", "a/b.html"]);
    expect(routeToFilePath("/base/a", { baseUrl: "/base/" })).toBe("a/index.html");
    expect(routeToFilePath("/404")).toBe("404.html");
    expect(applyTrailingSlash("/a", true)).toBe("/a/");
    expect(applyTrailingSlash("/a/", true)).toBe("/a/");
    expect(applyTrailingSlash("/a/", false)).toBe("/a");
    expect(applyTrailingSlash("/a/", undefined)).toBe("/a/");
    expect(applyTrailingSlash("/", false)).toBe("/");
    expect(applyTrailingSlash("/a/feed.xml", true)).toBe("/a/feed.xml");
    expect(routeToFilePath("/guides/")).toBe("guides/index.html");
    expect(canonicalPath("/a/b/?x#y")).toBe("/a/b");
  });

  it("store ids", () => {
    expect(docStoreId("current", "en", "a/b.md")).toBe("current:en:a/b.md");
    expect(parseDocStoreId("1.0:fr:a:b.md")).toEqual({ version: "1.0", locale: "fr", path: "a:b.md" });
    expect(parseDocStoreId("nope")).toBeNull();
    expect(docFilePath({ version: "1.0", locale: "fr", path: "x.md" }, "en")).toBe("i18n/fr/docusaurus-plugin-content-docs/version-1.0/x.md");
    expect(docFilePath({ version: "1.0", locale: "en", path: "x.md" }, "en")).toBe("versioned_docs/version-1.0/x.md");
    expect(isDocFile("a/_partial.md")).toBe(false);
    expect(isDocFile("_dir/x.md")).toBe(false);
    expect(isDocFile("a/b.mdx")).toBe(true);
  });

  it("blog and page slugs", () => {
    expect(blogPathInfo("2024-01-02-hello.md")).toEqual({ date: "2024-01-02", slug: "2024/01/02/hello" });
    expect(blogPathInfo("2024-01-02-hello/index.md")).toEqual({ date: "2024-01-02", slug: "2024/01/02/hello" });
    expect(blogPathInfo("post.md")).toEqual({ slug: "post" });
    expect(pageSlug("index.md")).toBe("/");
    expect(pageSlug("a/index.mdx")).toBe("/a");
    expect(pageSlug("about.md")).toBe("/about");
  });
});

describe("tag permalinks are file-safe", () => {
  it("keeps file-safe explicit permalinks verbatim (Docusaurus normalizeUrl)", () => {
    expect(normalizeTag({ label: "API", permalink: "/Api_v2/sub" }, "/t").permalink).toBe("/t/Api_v2/sub");
    expect(normalizeTag({ label: "x", permalink: "a--b" }, "/t").permalink).toBe("/t/a--b");
  });
  it.each([
    ["c:plus", "c-plus"],
    ["/ns:tag/", "ns-tag"],
    ['what?*"<>|', "what"],
    ["a\\b", "a-b"],
    ["50%", "50"],
    ["c#", "c"],
    ["trailing.", "trailing"],
    ["../../etc", "etc"],
    ["group/sub:x", "group/sub-x"],
    ["CON", "con-tag"],
    ["lpt1.txt", "lpt-1-txt"],
  ])("slugifies %s", (permalink, out) => {
    expect(normalizeTag({ label: "L", permalink }, "/t").permalink).toBe(`/t/${out}`);
  });
  it("falls back to the label, then to a stable slug, never to the tags index", () => {
    expect(normalizeTag({ label: "My Tag", permalink: "/../." }, "/t").permalink).toBe("/t/my-tag");
    expect(normalizeTag({ label: "My Tag", permalink: "::" }, "/t").permalink).toMatch(/^\/t\/tag-[0-9a-f]{8}$/);
    const odd = normalizeTag("++", "/t").permalink;
    expect(odd).toMatch(/^\/t\/tag-[0-9a-f]{8}$/);
    expect(normalizeTag("++", "/t").permalink).toBe(odd);
    expect(normalizeTag(":", "/t").permalink).not.toBe(odd);
    expect(normalizeTag("Con", "/t").permalink).toBe("/t/con-tag");
  });
  it("produces file paths without characters unsafe on Windows", () => {
    for (const permalink of ["a:b", "x?y", "q*r", "<h>", "p|q", "dir/na:me", "50%off", "C#"]) {
      const route = normalizeTag({ label: "L", permalink }, "/docs/tags").permalink;
      for (const file of routeToFilePaths(route)) expect(file).not.toMatch(/[<>:"\\|?*#%]/);
    }
  });
});

describe("tag slugs (lodash kebabCase)", () => {
  it.each([
    ["Getting Started", "getting-started"],
    ["API", "api"],
    ["fooBar", "foo-bar"],
    ["version2", "version-2"],
    ["Café crème", "cafe-creme"],
    ["__FOO_BAR__", "foo-bar"],
  ])("%s", (input, out) => {
    expect(normalizeTag(input, "/t").permalink).toBe(`/t/${out}`);
  });
});

import { describe, expect, it } from "vitest";
import { assetForSitePath, htmlFileFor, inlineAssets } from "./preview";
import type { AssetMeta } from "../../core/types";

describe("preview helpers", () => {
  const files = new Map<string, string | Uint8Array>([
    ["docs/intro/index.html", '<html><head><link rel="stylesheet" href="/docs-site/theme-assets/default.css"></head><body><img src="/docs-site/img/a.png"><script src="/docs-site/theme-assets/default.js"></script></body></html>'],
    ["theme-assets/default.css", "body{color:red}"],
    ["theme-assets/default.js", "console.log(1)"],
    ["img/a.png", new Uint8Array([1, 2, 3])],
  ]);
  it("finds the html of a route (with or without baseUrl)", () => {
    expect(htmlFileFor(files, "/docs-site/docs/intro", "/docs-site/")).toBe("docs/intro/index.html");
    expect(htmlFileFor(files, "/nope", "/")).toBeNull();
  });
  it("inlines css, js and images", () => {
    const html = inlineAssets(files.get("docs/intro/index.html") as string, files, "/docs-site/");
    expect(html).toContain("<style");
    expect(html).toContain("body{color:red}");
    expect(html).toContain("console.log(1)");
    expect(html).toContain('src="data:image/png;base64,AQID"');
    expect(html).toContain('<base target="_blank">');
  });

  it("runs deferred scripts after the body once inlined", () => {
    const f = new Map<string, string | Uint8Array>([["a.js", "document.body.dataset.x = '$&'"]]);
    const html = inlineAssets('<html><head><script defer src="/a.js"></script></head><body><p>x</p></body></html>', f, "/");
    expect(html).toMatch(/<p>x<\/p><script>document\.body\.dataset\.x = '\$&'<\/script><\/body>/);
    expect(html).not.toContain("defer");
  });
  it("maps site paths to stored assets", () => {
    const a = (path: string) => ({ id: path, path }) as AssetMeta;
    const assets = [a("static/img/logo.png"), a("docs/guide/img/shot.png")];
    expect(assetForSitePath(assets, "img/logo.png")?.path).toBe("static/img/logo.png");
    expect(assetForSitePath(assets, "img/shot.png")?.path).toBe("docs/guide/img/shot.png");
    expect(assetForSitePath(assets, "img/none.png")).toBeUndefined();
  });
});

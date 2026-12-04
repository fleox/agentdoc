// @vitest-environment happy-dom
import { beforeAll, describe, expect, it, vi } from "vitest";
import { buildSiteFiles } from "../publish/build";
import { smallSource } from "../publish/testing";
import { defaultTheme } from "./default";
import { MERMAID_INTEGRITY, MERMAID_URL } from "./default/client";

let html = "";
let index = "";

beforeAll(async () => {
  const r = await buildSiteFiles({ source: smallSource() });
  html = String(r.files.get("docs/next/guides/install/index.html"));
  index = String(r.files.get("search-index-en.json"));
});

// A stand-in for the CDN build (tests never touch the network).
const fakeMermaid = { initialize: vi.fn(), run: vi.fn(async () => undefined) };

function load(page: string, opts: { mermaid?: boolean } = {}) {
  const w = window as unknown as { mermaid?: unknown };
  if (opts.mermaid === false) delete w.mermaid;
  else w.mermaid = fakeMermaid;
  const body = /<body[^>]*>([\s\S]*)<\/body>/.exec(page)![1];
  document.documentElement.setAttribute("data-theme", "light");
  document.head.innerHTML = '<meta name="agentdoc:search-index" content="/search-index-en.json"><meta name="agentdoc:search-page" content="/search">';
  document.body.innerHTML = body;
  localStorage.clear();
  new Function(defaultTheme.clientJs)();
}

describe("default theme client script", () => {
  it("loads mermaid with Subresource Integrity, only when the page has a diagram", async () => {
    const page = html.replace("<body", '<body data-mermaid="true"').replace("</article>", '<pre class="mermaid">graph TD; A-->B;</pre></article>');
    // Capture the injected <script> without connecting it (no network).
    const injected: Node[] = [];
    const append = vi.spyOn(document.head, "appendChild").mockImplementation(<T extends Node>(n: T) => (injected.push(n), n));
    try {
      load(page, { mermaid: false });
      // The toggle re-renders diagrams: the first render injects the script.
      (document.querySelector(".color-mode-toggle") as HTMLButtonElement).click();
      const scripts = injected.filter((n): n is HTMLScriptElement => n instanceof HTMLScriptElement);
      expect(scripts).toHaveLength(1);
      expect(scripts[0].getAttribute("src")).toBe(MERMAID_URL);
      expect(scripts[0].getAttribute("integrity")).toBe(MERMAID_INTEGRITY);
      expect(scripts[0].getAttribute("crossorigin")).toBe("anonymous");
    } finally {
      append.mockRestore();
    }
    // With the build available (window.mermaid), diagrams are rendered in strict mode.
    fakeMermaid.initialize.mockClear();
    load(page);
    (document.querySelector(".color-mode-toggle") as HTMLButtonElement).click();
    await new Promise((r) => setTimeout(r, 0));
    expect(fakeMermaid.initialize).toHaveBeenCalledWith(expect.objectContaining({ securityLevel: "strict", theme: "dark" }));
    expect(fakeMermaid.run).toHaveBeenCalled();
  });

  it("toggles the color mode and remembers it", () => {
    load(html);
    (document.querySelector(".color-mode-toggle") as HTMLButtonElement).click();
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
    expect(localStorage.getItem("theme")).toBe("dark");
  });
  it("switches tabs and remembers the group choice", () => {
    load(html);
    const linux = document.querySelector('.tabs-item[data-value="linux"]') as HTMLButtonElement;
    linux.click();
    expect(linux.getAttribute("aria-selected")).toBe("true");
    expect(document.querySelector('.tab-panel[data-value="linux"]')!.hasAttribute("hidden")).toBe(false);
    expect(document.querySelector('.tab-panel[data-value="mac"]')!.hasAttribute("hidden")).toBe(true);
    expect(localStorage.getItem("agentdoc.tab.os")).toBe("linux");
  });
  it("collapses sidebar categories and hides the sidebar", () => {
    load(html);
    const api = document.querySelector('[data-category-key="2:API"]')!;
    expect(api.classList.contains("is-collapsed")).toBe(true);
    (api.querySelector(".menu-caret") as HTMLButtonElement).click();
    expect(api.classList.contains("is-collapsed")).toBe(false);
    (document.querySelector(".sidebar-collapse-button") as HTMLButtonElement).click();
    expect(document.documentElement.getAttribute("data-sidebar-hidden")).toBe("true");
  });
  it("opens the mobile menu with a copy of the doc sidebar", () => {
    load(html);
    (document.querySelector(".navbar-toggle") as HTMLButtonElement).click();
    expect(document.documentElement.classList.contains("navbar-sidebar-open")).toBe(true);
    expect(document.querySelector("[data-mobile-sidebar] .menu")).not.toBeNull();
  });
  it("searches the index from the modal", async () => {
    globalThis.fetch = (async () => new Response(index, { headers: { "content-type": "application/json" } })) as typeof fetch;
    load(html);
    (document.querySelector("[data-search-open]") as HTMLAnchorElement).click();
    const input = document.querySelector(".search-modal-input") as HTMLInputElement;
    input.value = "requirements";
    input.dispatchEvent(new Event("input"));
    await new Promise((r) => setTimeout(r, 20));
    const first = document.querySelector(".search-result a") as HTMLAnchorElement;
    expect(first.getAttribute("href")).toBe("/docs/next/guides/install#requirements");
  });
});

// @vitest-environment happy-dom
import { beforeAll, describe, expect, it } from "vitest";
import { buildSiteFiles } from "../publish/build";
import { smallSource } from "../publish/testing";
import { defaultTheme } from "./default";

let html = "";
let index = "";

beforeAll(async () => {
  const r = await buildSiteFiles({ source: smallSource() });
  html = String(r.files.get("docs/next/guides/install/index.html"));
  index = String(r.files.get("search-index-en.json"));
});

function load(page: string) {
  const body = /<body[^>]*>([\s\S]*)<\/body>/.exec(page)![1];
  document.documentElement.setAttribute("data-theme", "light");
  document.head.innerHTML = '<meta name="agentdoc:search-index" content="/search-index-en.json"><meta name="agentdoc:search-page" content="/search">';
  document.body.innerHTML = body;
  localStorage.clear();
  new Function(defaultTheme.clientJs)();
}

describe("default theme client script", () => {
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

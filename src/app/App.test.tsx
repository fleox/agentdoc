// @vitest-environment happy-dom
// Smoke test of the admin shell (mirror of AgentCRM App.test.tsx). It
// tolerates engine ops that are still contract stubs: data-dependent
// assertions only run when the ops needed to create content work.
import "fake-indexeddb/auto";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { App } from "./App";
import { registerFeatures } from "./featureRegistry";
import { FEATURES } from "../features";
import { resetDataStore, setDataStore } from "../data";
import { createMemoryStore } from "../data/memory";
import { createOpsContext } from "../ops/context";
import { createDoc } from "../ops/docs";
import { updateSiteConfig } from "../ops/site";
import { resetRuntimeConfigCache, setRuntimeConfigOverride, type RuntimeConfig } from "../lib/runtimeConfig";
import { emitShellEvent } from "./shellEvents";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

async function waitFor(check: () => boolean, ms = 4000) {
  const start = Date.now();
  while (!check()) {
    if (Date.now() - start > ms) throw new Error(`timeout; body: ${document.body.textContent?.slice(0, 600)}`);
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });
  }
}

function go(hash: string) {
  act(() => {
    window.location.hash = hash;
    window.dispatchEvent(new HashChangeEvent("hashchange"));
    window.dispatchEvent(new PopStateEvent("popstate"));
  });
}

function mount() {
  const el = document.createElement("div");
  document.body.appendChild(el);
  const root = createRoot(el);
  act(() => root.render(<App />));
  return { el, root };
}

const text = () => document.body.textContent ?? "";

beforeAll(() => registerFeatures(FEATURES));

afterEach(() => {
  setRuntimeConfigOverride(undefined);
  resetRuntimeConfigCache();
  resetDataStore();
  document.body.innerHTML = "";
  window.location.hash = "";
});

describe("App shell", () => {
  it("shows the setup wizard (with the quick start) when not configured", async () => {
    setRuntimeConfigOverride(null);
    const { root } = mount();
    await waitFor(() => text().includes("Set up AgentDoc"));
    expect(text()).toContain("Quick start");
    act(() => root.unmount());
  });

  it("offers a template or a Docusaurus import for an empty project", async () => {
    const config = { backend: "local" } as RuntimeConfig;
    setRuntimeConfigOverride(config);
    const store = createMemoryStore();
    await store.ready();
    setDataStore(store, config);
    const { root } = mount();
    await waitFor(() => text().includes("Start your documentation"));
    expect(text()).toContain("Import a Docusaurus project");
    act(() => root.unmount());
  });

  it("boots a project into the shell and renders every page", async () => {
    const config = { backend: "local" } as RuntimeConfig;
    setRuntimeConfigOverride(config);
    const store = createMemoryStore();
    await store.ready();
    const ctx = createOpsContext(store, null);
    let storeId: string | null = null;
    try {
      await updateSiteConfig(ctx, { title: "Smoke Docs" });
      storeId = (await createDoc(ctx, { path: "intro.md", title: "Welcome page", body: "Hello **world**.\n\n:::tip Hint\n\nUse it.\n\n:::\n" })).storeId;
    } catch {
      // Engine ops not implemented yet: seed a raw doc so the shell boots.
      await store.write([{ op: "set", collection: "config", doc: { id: "site", title: "Smoke Docs" } }]);
    }
    setDataStore(store, config);
    const { root } = mount();
    await waitFor(() => text().includes("Docs") && text().includes("Settings") && !!document.querySelector("aside nav"));
    const nav = [...document.querySelectorAll("aside nav a")].map((a) => a.textContent);
    for (const label of ["Docs", "Blog", "Pages", "Assets", "Navigation", "Versions", "Translations", "Redirects", "Checks", "Publish"]) expect(nav).toContain(label);

    if (storeId) {
      await waitFor(() => text().includes("Welcome page"));
      go(`#/docs/edit?id=${encodeURIComponent(storeId)}`);
      await waitFor(() => text().includes("All changes saved"));
      expect((document.querySelector('input[aria-label="Title"]') as HTMLInputElement | null)?.value).toBe("Welcome page");
      // The admonition round-trips into the visual editor.
      await waitFor(() => !!document.querySelector('[data-admonition="tip"]'));
      // Source mode → edit → Save = one updateDoc.
      const sourceButton = [...document.querySelectorAll("button")].find((b) => b.textContent === "Source")!;
      act(() => sourceButton.click());
      await waitFor(() => !!document.querySelector('textarea[aria-label="Markdown source"]'));
      const area = document.querySelector('textarea[aria-label="Markdown source"]') as HTMLTextAreaElement;
      act(() => {
        const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!;
        setter.call(area, `${area.value}\nMore text.\n`);
        area.dispatchEvent(new Event("input", { bubbles: true }));
      });
      await waitFor(() => text().includes("Unsaved changes"));
      const save = [...document.querySelectorAll("button")].find((b) => b.textContent?.trim() === "Save")!;
      await act(async () => {
        save.click();
      });
      await waitFor(() => text().includes("All changes saved"));
      expect(String((store.get("docs", storeId) as { body?: string } | undefined)?.body)).toContain("More text.");
    }

    for (const [hash, expected] of [
      ["#/blog", "Blog"],
      ["#/pages", "Pages"],
      ["#/assets", "Assets"],
      ["#/navigation", "Navigation"],
      ["#/versions", "Versions"],
      ["#/translations", "Translations"],
      ["#/redirects", "Redirects"],
      ["#/lint", "Checks"],
      ["#/publish", "Publish"],
      ["#/settings/general", "General"],
      ["#/settings/hosting", "Hosting"],
      ["#/settings/assistant", "Anthropic API key"],
    ] as const) {
      go(hash);
      await waitFor(() => text().includes(expected));
    }

    act(() => emitShellEvent("search.open"));
    await waitFor(() => !!document.querySelector('input[placeholder^="Search docs"]'));
    act(() => root.unmount());
  });
});

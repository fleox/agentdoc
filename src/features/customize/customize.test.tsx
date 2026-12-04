// @vitest-environment happy-dom
// Settings → Design / Extensions on a memory project: presets + save write
// config/appearance; installed extensions are listed with their load
// status, enable / disable and "use as site theme" go through the ops; the
// ExtensionHost loads enabled extensions and applies the accent to the admin.
import { act } from "react";
import { createRoot } from "react-dom/client";
import { I18nextProvider } from "react-i18next";
import i18n from "../../i18n";
import { DocsDataProvider } from "../../app/DocsDataContext";
import { registerFeatures } from "../../app/featureRegistry";
import { setExtensionSync } from "../../extensions/assets";
import { deactivateAllExtensions } from "../../extensions/registry";
import { fakePackage } from "../../extensions/testing";
import { getAppearance, setAppearance } from "../../ops/appearance";
import { installExtension, listExtensions } from "../../ops/extensions";
import { setupTestDocs, TEST_USERS } from "../../ops/testing";
import { FEATURES } from "..";
import { DesignSection } from "./DesignSection";
import { ExtensionHost } from "./ExtensionHost";
import { ExtensionsSection } from "./ExtensionsSection";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

async function settle(ms = 60) {
  await act(async () => {
    await new Promise((r) => setTimeout(r, ms));
  });
}

beforeAll(() => registerFeatures(FEATURES));
afterEach(() => {
  document.body.innerHTML = "";
  setExtensionSync(null);
  deactivateAllExtensions();
});

async function mount(node: React.ReactNode) {
  const t = await setupTestDocs({ fixture: "starter" });
  const el = document.createElement("div");
  document.body.appendChild(el);
  const root = createRoot(el);
  const render = (n: React.ReactNode) =>
    act(() =>
      root.render(
        <I18nextProvider i18n={i18n}>
          <DocsDataProvider store={t.store} user={TEST_USERS.admin}>
            {n}
          </DocsDataProvider>
        </I18nextProvider>,
      ),
    );
  return { t, el, render: () => render(node) };
}

describe("customize feature", () => {
  it("Design: a preset then Save writes config/appearance", async () => {
    const { t, el, render } = await mount(<DesignSection />);
    render();
    await settle();
    expect(el.textContent).toContain("Ocean");
    const ocean = [...el.querySelectorAll("button")].find((b) => b.textContent === "Ocean")!;
    act(() => ocean.click());
    await settle();
    expect(el.textContent).toContain("Unsaved changes");
    const save = [...el.querySelectorAll("button")].find((b) => b.textContent === "Save")!;
    await act(async () => save.click());
    await settle();
    expect(getAppearance(t.admin).explicit).toMatchObject({ preset: "ocean", accent: "#0891b2" });
    expect(el.querySelector("iframe")).toBeTruthy();
  });

  it("Extensions: lists installed extensions and toggles them", async () => {
    const { t, el, render } = await mount(<ExtensionsSection />);
    await installExtension(t.admin, fakePackage("my-theme", { kind: "theme" }));
    await installExtension(t.admin, fakePackage("my-module"));
    render();
    await settle();
    expect(el.textContent).toContain("My Theme");
    expect(el.textContent).toContain("Use as site theme");
    expect(el.textContent).toContain("Drop an extension ZIP");
    const switches = el.querySelectorAll('[role="switch"], input[type="checkbox"]');
    expect(switches.length).toBeGreaterThanOrEqual(2);
    await act(async () => (switches[0] as HTMLElement).click());
    await settle();
    expect(listExtensions(t.admin).filter((e) => !e.enabled)).toHaveLength(1);
  });

  it("ExtensionHost applies the site accent to the admin", async () => {
    const { t, render } = await mount(<ExtensionHost />);
    await setAppearance(t.admin, { accent: "#0f766e" });
    render();
    await settle();
    expect(document.documentElement.style.getPropertyValue("--acc-500")).toBe("15 118 110");
  });
});

// @vitest-environment happy-dom
// Settings → Assistant: Save stays disabled until the form differs from
// what is saved (same rule as General / Docs / Hosting).
import { act } from "react";
import { createRoot } from "react-dom/client";
import { I18nextProvider } from "react-i18next";
import i18n from "../../i18n";
import { registerFeatures } from "../../app/featureRegistry";
import { FEATURES } from "..";
import { AssistantSettingsSection } from "./AssistantSettingsSection";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

beforeAll(() => registerFeatures(FEATURES));
afterEach(() => {
  document.body.innerHTML = "";
  localStorage.clear();
});

function setValue(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
  setter.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

describe("AssistantSettingsSection", () => {
  it("enables Save only when something changed", async () => {
    const el = document.createElement("div");
    document.body.appendChild(el);
    const root = createRoot(el);
    await act(async () => {
      root.render(
        <I18nextProvider i18n={i18n}>
          <AssistantSettingsSection />
        </I18nextProvider>,
      );
    });
    const save = [...el.querySelectorAll("button")].find((b) => b.textContent?.includes(i18n.t("assistant:settings.save")))!;
    expect(save).toBeTruthy();
    expect(save.disabled).toBe(true);

    const model = el.querySelectorAll("input")[1] as HTMLInputElement;
    await act(async () => setValue(model, "claude-test-model"));
    expect(save.disabled).toBe(false);

    await act(async () => save.click());
    expect(save.disabled).toBe(true);
    expect(JSON.parse(localStorage.getItem("agentdoc.assistant") ?? "{}").model).toBe("claude-test-model");
    await act(async () => root.unmount());
  });
});

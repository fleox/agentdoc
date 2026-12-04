// Assistant feature: Claude in the admin (the user's own API key), using
// the shared AI tool catalog with confirmation on mutating tools.
import { Sparkles } from "lucide-react";
import type { Feature } from "../types";
import en from "./i18n/en.json";
import fr from "./i18n/fr.json";
import { AssistantPanel } from "./AssistantPanel";
import { AssistantToggle } from "./AssistantToggle";
import { AssistantSettingsSection } from "./AssistantSettingsSection";
import { emitShellEvent } from "../../app/shellEvents";

const feature: Feature = {
  id: "assistant",
  routes: [],
  i18n: { en, fr },
  slots: {
    topBar: [AssistantToggle],
    globalOverlays: [AssistantPanel],
    settingsSections: [{ id: "assistant", label: "assistant:settings.title", icon: Sparkles, order: 65, component: AssistantSettingsSection }],
    paletteCommands: [{ id: "assistant", label: "assistant:toggle", icon: Sparkles, order: 30, run: () => emitShellEvent("assistant.toggle") }],
  },
};

export default feature;

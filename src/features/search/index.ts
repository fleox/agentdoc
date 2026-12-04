// Search feature: the Cmd+K command palette (docs, actions, navigation).
import type { Feature } from "../types";
import en from "./i18n/en.json";
import fr from "./i18n/fr.json";
import { CommandPalette } from "./CommandPalette";

const feature: Feature = {
  id: "search",
  routes: [],
  i18n: { en, fr },
  slots: { globalOverlays: [CommandPalette] },
};

export default feature;

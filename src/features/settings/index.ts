// Settings feature: site config sections (general, docs, appearance &
// theme, search & llms.txt, style guide), users, danger zone + sections
// contributed by other features through the settingsSections slot.
import { createElement } from "react";
import { Settings } from "lucide-react";
import type { Feature } from "../types";
import en from "./i18n/en.json";
import fr from "./i18n/fr.json";
import { SettingsPage } from "./SettingsPage";
import { go, paths } from "../../app/paths";

const feature: Feature = {
  id: "settings",
  routes: [
    { path: "/settings", element: createElement(SettingsPage) },
    { path: "/settings/:section", element: createElement(SettingsPage) },
  ],
  navItems: [{ id: "settings", label: "nav.settings", icon: Settings, to: paths.settings(), section: "bottom", order: 100 }],
  i18n: { en, fr },
  slots: {
    paletteCommands: [{ id: "settings", label: "nav.settings", icon: Settings, order: 90, run: () => go(paths.settings()) }],
  },
};

export default feature;

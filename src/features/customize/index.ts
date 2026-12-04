// Customize feature: the design of the PUBLISHED site (Settings → Design:
// accent, grays, radius, fonts, code colors, logo / favicon, custom CSS,
// presets, live preview) and extensions (Settings → Extensions: install a
// ZIP after a manifest review + trust checkbox, enable / disable, site theme,
// module settings pages, export, uninstall). ExtensionHost (always mounted)
// loads the enabled extensions and applies the accent to the admin.
import { Blocks, Paintbrush } from "lucide-react";
import type { Feature } from "../types";
import en from "./i18n/en.json";
import fr from "./i18n/fr.json";
import { DesignSection } from "./DesignSection";
import { ExtensionHost } from "./ExtensionHost";
import { ExtensionsSection } from "./ExtensionsSection";

const feature: Feature = {
  id: "customize",
  routes: [],
  i18n: { en, fr },
  slots: {
    globalOverlays: [ExtensionHost],
    settingsSections: [
      { id: "design", label: "customize:sections.design", icon: Paintbrush, order: 32, requires: "appearance.write", component: DesignSection },
      { id: "extensions", label: "customize:sections.extensions", icon: Blocks, order: 85, requires: "extensions.write", component: ExtensionsSection },
    ],
  },
};

export default feature;

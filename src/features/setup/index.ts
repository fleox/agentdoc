// Setup feature: the setup wizard shown while the admin is not configured
// (Terms → Content → Hosting → Install), the `loginScreen` slot (git token,
// folder access, journal secrets on a new browser) and two Settings
// sections (Data, Hosting & admin).
import { Database, Globe } from "lucide-react";
import type { Feature } from "../types";
import en from "./i18n/en.json";
import fr from "./i18n/fr.json";
import { lazyPage } from "../../app/lazy";
import { AccessScreen } from "./access/AccessScreen";
import { DataBackendSection } from "./settings/DataBackendSection";
import { HostingSection } from "./settings/HostingSection";

const feature: Feature = {
  id: "setup",
  routes: [],
  // Loaded only while the admin is not configured.
  unconfiguredRoutes: [{ path: "*", element: lazyPage(() => import("./SetupWizard"), "SetupWizard") }],
  i18n: { en, fr },
  slots: {
    loginScreen: AccessScreen,
    settingsSections: [
      { id: "hosting", label: "setup:settings.sections.hosting", icon: Globe, order: 60, component: HostingSection },
      { id: "data", label: "setup:settings.sections.data", icon: Database, order: 80, component: DataBackendSection },
    ],
  },
};

export default feature;

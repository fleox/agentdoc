// Publish feature: dry-run plan, publish with progress, ZIP export, and
// the top bar Publish button (pending changes count).
import { Rocket } from "lucide-react";
import type { Feature } from "../types";
import en from "./i18n/en.json";
import fr from "./i18n/fr.json";
import { lazyPage } from "../../app/lazy";
import { PublishButton } from "./PublishButton";
import { go, paths } from "../../app/paths";

const feature: Feature = {
  id: "publish",
  routes: [{ path: "/publish", element: lazyPage(() => import("./PublishPage"), "PublishPage") }],
  navItems: [{ id: "publish", label: "publish:nav", icon: Rocket, to: paths.publish(), section: "quality", order: 20 }],
  i18n: { en, fr },
  slots: {
    topBar: [PublishButton],
    paletteCommands: [{ id: "publish", label: "publish:palette", icon: Rocket, requires: "publish", order: 20, run: () => go(paths.publish()) }],
  },
};

export default feature;

// Versions feature: versioned docs snapshots.
import { createElement } from "react";
import { GitBranch } from "lucide-react";
import type { Feature } from "../types";
import en from "./i18n/en.json";
import fr from "./i18n/fr.json";
import { VersionsPage } from "./VersionsPage";
import { paths } from "../../app/paths";

const feature: Feature = {
  id: "versions",
  routes: [{ path: "/versions", element: createElement(VersionsPage) }],
  navItems: [{ id: "versions", label: "versions:nav", icon: GitBranch, to: paths.versions(), section: "structure", order: 20 }],
  i18n: { en, fr },
};

export default feature;

// Navigation feature: navbar, footer and announcement bar.
import { createElement } from "react";
import { Menu } from "lucide-react";
import type { Feature } from "../types";
import en from "./i18n/en.json";
import fr from "./i18n/fr.json";
import { NavigationPage } from "./NavigationPage";
import { paths } from "../../app/paths";

const feature: Feature = {
  id: "navigation",
  routes: [{ path: "/navigation", element: createElement(NavigationPage) }],
  navItems: [{ id: "navigation", label: "navigation:nav", icon: Menu, to: paths.navigation(), section: "structure", order: 10 }],
  i18n: { en, fr },
};

export default feature;

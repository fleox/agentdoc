// Redirects feature.
import { createElement } from "react";
import { CornerUpRight } from "lucide-react";
import type { Feature } from "../types";
import en from "./i18n/en.json";
import fr from "./i18n/fr.json";
import { RedirectsPage } from "./RedirectsPage";
import { paths } from "../../app/paths";

const feature: Feature = {
  id: "redirects",
  routes: [{ path: "/redirects", element: createElement(RedirectsPage) }],
  navItems: [{ id: "redirects", label: "redirects:nav", icon: CornerUpRight, to: paths.redirects(), section: "structure", order: 40 }],
  i18n: { en, fr },
};

export default feature;

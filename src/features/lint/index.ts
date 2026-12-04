// Lint feature: project-wide issues with a jump to the editor.
import { createElement } from "react";
import { ShieldCheck } from "lucide-react";
import type { Feature } from "../types";
import en from "./i18n/en.json";
import fr from "./i18n/fr.json";
import { LintPage, useLintCounts } from "./LintPage";
import { paths } from "../../app/paths";

const feature: Feature = {
  id: "lint",
  routes: [{ path: "/lint", element: createElement(LintPage) }],
  navItems: [{ id: "lint", label: "lint:nav", icon: ShieldCheck, to: paths.lint(), section: "quality", order: 10, useBadge: useLintCounts }],
  i18n: { en, fr },
};

export default feature;

// Translations feature: locales, coverage matrix, side-by-side editor.
import { createElement } from "react";
import { Languages } from "lucide-react";
import type { Feature } from "../types";
import en from "./i18n/en.json";
import fr from "./i18n/fr.json";
import { TranslationsPage } from "./TranslationsPage";
import { lazyPage } from "../../app/lazy";
import { paths } from "../../app/paths";

const feature: Feature = {
  id: "translations",
  routes: [
    { path: "/translations", element: createElement(TranslationsPage) },
    { path: "/translations/edit", element: lazyPage(() => import("./TranslateEditorPage"), "TranslateEditorPage") },
  ],
  navItems: [{ id: "translations", label: "translations:nav", icon: Languages, to: paths.translations(), section: "structure", order: 30 }],
  i18n: { en, fr },
};

export default feature;

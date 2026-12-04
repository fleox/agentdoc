// Pages feature: standalone Markdown pages (src/pages/).
import { StickyNote } from "lucide-react";
import type { Feature } from "../types";
import en from "./i18n/en.json";
import fr from "./i18n/fr.json";
import { lazyPage } from "../../app/lazy";
import { paths } from "../../app/paths";

const feature: Feature = {
  id: "pages",
  routes: [
    { path: "/pages", element: lazyPage(() => import("./PagesPage"), "PagesPage") },
    { path: "/pages/edit", element: lazyPage(() => import("./PagesPage"), "PageEditorPage") },
  ],
  navItems: [{ id: "pages", label: "pages:nav", icon: StickyNote, to: paths.pages(), section: "content", order: 30 }],
  i18n: { en, fr },
};

export default feature;

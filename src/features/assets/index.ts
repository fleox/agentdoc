// Assets feature: static files / images with drag & drop upload and usage.
import { createElement } from "react";
import { Images } from "lucide-react";
import type { Feature } from "../types";
import en from "./i18n/en.json";
import fr from "./i18n/fr.json";
import { AssetsPage } from "./AssetsPage";
import { paths } from "../../app/paths";

const feature: Feature = {
  id: "assets",
  routes: [{ path: "/assets", element: createElement(AssetsPage) }],
  navItems: [{ id: "assets", label: "assets:nav", icon: Images, to: paths.assets(), section: "content", order: 40 }],
  i18n: { en, fr },
};

export default feature;

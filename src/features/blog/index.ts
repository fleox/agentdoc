// Blog feature: posts list, post editor (shared ContentEditor), authors.
import { Newspaper } from "lucide-react";
import type { Feature } from "../types";
import en from "./i18n/en.json";
import fr from "./i18n/fr.json";
import { lazyPage } from "../../app/lazy";
import { paths } from "../../app/paths";

const feature: Feature = {
  id: "blog",
  routes: [
    { path: "/blog", element: lazyPage(() => import("./BlogPage"), "BlogPage") },
    { path: "/blog/edit", element: lazyPage(() => import("./BlogPage"), "BlogEditorPage") },
    { path: "/blog/authors", element: lazyPage(() => import("./AuthorsPage"), "AuthorsPage") },
  ],
  navItems: [{ id: "blog", label: "blog:nav", icon: Newspaper, to: paths.blog(), section: "content", order: 20 }],
  i18n: { en, fr },
};

export default feature;

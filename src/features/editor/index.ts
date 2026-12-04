// Editor feature: the doc editor route (Tiptap Markdown WYSIWYG + source
// mode, front matter inspector, lint / links / translations, live
// preview). ContentEditor is reused by blog, pages and translations.
import type { Feature } from "../types";
import en from "./i18n/en.json";
import fr from "./i18n/fr.json";
import { lazyPage } from "../../app/lazy";

const feature: Feature = {
  id: "editor",
  routes: [{ path: "/docs/edit", element: lazyPage(() => import("./DocEditorPage"), "DocEditorPage") }],
  i18n: { en, fr },
};

export default feature;

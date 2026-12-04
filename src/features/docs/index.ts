// Docs feature: the docs explorer (folder tree with drag & drop, resolved
// sidebars, filters, create / move / delete).
import { createElement } from "react";
import { BookOpen } from "lucide-react";
import type { Feature } from "../types";
import en from "./i18n/en.json";
import fr from "./i18n/fr.json";
import { DocsPage } from "./DocsPage";
import { go, paths } from "../../app/paths";
import { emitShellEvent } from "../../app/shellEvents";

const feature: Feature = {
  id: "docs",
  routes: [{ path: "/docs", element: createElement(DocsPage) }],
  navItems: [{ id: "docs", label: "docs:nav", icon: BookOpen, to: paths.docs(), section: "content", order: 10 }],
  i18n: { en, fr },
  slots: {
    paletteCommands: [
      {
        id: "new-doc",
        label: "docs:palette.newDoc",
        icon: BookOpen,
        requires: "docs.write",
        order: 10,
        run: () => {
          go(paths.docs());
          setTimeout(() => emitShellEvent("docs.new"), 50);
        },
      },
    ],
  },
};

export default feature;

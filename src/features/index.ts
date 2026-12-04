// Built-in features of the admin. main.tsx registers them with the shell
// (app/featureRegistry.ts); nav order comes from each NavItem's `order`.
import type { Feature } from "./types";
import setup from "./setup";
import docs from "./docs";
import editor from "./editor";
import blog from "./blog";
import pages from "./pages";
import assets from "./assets";
import navigation from "./navigation";
import versions from "./versions";
import translations from "./translations";
import redirects from "./redirects";
import lint from "./lint";
import publish from "./publish";
import settings from "./settings";
import search from "./search";
import assistant from "./assistant";
import customize from "./customize";

export const FEATURES: Feature[] = [setup, docs, editor, blog, pages, assets, navigation, versions, translations, redirects, lint, publish, settings, search, assistant, customize];

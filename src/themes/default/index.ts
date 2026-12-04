// Default theme: Docusaurus-classic information architecture (navbar,
// docs sidebar, TOC, breadcrumbs, pagination, footer, blog), original
// markup and styles, light / dark.

import { docsAppearanceCss } from "../../appearance/css";
import { RedirectDocument } from "../shared";
import type { ThemeManifest } from "../types";
import { CLIENT_JS, HEAD_SCRIPT } from "./client";
import { makeBase } from "./layout";
import { BASE_CSS } from "./style";
import {
  BlogListTemplate,
  BlogPostTemplate,
  DocIndexTemplate,
  DocTemplate,
  NotFoundTemplate,
  PageTemplate,
  SearchTemplate,
  TagsListTemplate,
  TagTemplate,
} from "./templates";

export const defaultTheme: ThemeManifest = {
  id: "default",
  version: "1.0.0",
  name: "Default",
  description: "Docusaurus-classic layout: navbar, collapsible docs sidebar, table of contents, breadcrumbs, prev / next, dark mode.",
  cssText: BASE_CSS,
  clientJs: CLIENT_JS,
  headScript: HEAD_SCRIPT,
  appearanceCss: docsAppearanceCss,
  templates: {
    base: makeBase(HEAD_SCRIPT),
    doc: DocTemplate,
    docIndex: DocIndexTemplate,
    blogList: BlogListTemplate,
    blogPost: BlogPostTemplate,
    page: PageTemplate,
    notFound: NotFoundTemplate,
    search: SearchTemplate,
    redirect: RedirectDocument,
    tagsList: TagsListTemplate,
    tag: TagTemplate,
  },
};

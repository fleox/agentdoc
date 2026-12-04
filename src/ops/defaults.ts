// Defaults of the site configuration (config/site). The stored document
// only holds what differs; reads merge it over these.

import type { SiteConfig } from "../core/types";

export const DEFAULT_SITE_CONFIG: SiteConfig = {
  id: "site",
  title: "Documentation",
  tagline: "",
  url: "https://example.com",
  baseUrl: "/",
  onBrokenLinks: "warn",
  i18n: { defaultLocale: "en", locales: ["en"] },
  docs: { routeBasePath: "docs", numberPrefixParser: true, breadcrumbs: true },
  blog: { enabled: false, routeBasePath: "blog", postsPerPage: 10, feed: true },
  pages: { enabled: true },
  navbar: { items: [] },
  footer: null,
  colorMode: { defaultMode: "light", disableSwitch: false, respectPrefersColorScheme: true },
  tableOfContents: { minHeadingLevel: 2, maxHeadingLevel: 3 },
  sidebar: { hideable: false, autoCollapseCategories: false },
  search: { enabled: true, resultLimit: 8 },
  llms: { enabled: true, fullText: true, rawMarkdown: true },
  theme: { id: "default" },
};

// Canonical in-app paths (HashRouter). Store ids contain ":" and "/", so
// they travel as query parameters.

const q = (params: Record<string, string | undefined>) => {
  const s = Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== "")
    .map(([k, v]) => `${k}=${encodeURIComponent(v!)}`)
    .join("&");
  return s ? `?${s}` : "";
};

export const paths = {
  home: () => "/",
  docs: () => "/docs",
  editDoc: (storeId: string) => `/docs/edit${q({ id: storeId })}`,
  blog: () => "/blog",
  editBlogPost: (id: string) => `/blog/edit${q({ id })}`,
  authors: () => "/blog/authors",
  pages: () => "/pages",
  editPage: (id: string) => `/pages/edit${q({ id })}`,
  assets: () => "/assets",
  navigation: () => "/navigation",
  versions: () => "/versions",
  translations: (locale?: string) => `/translations${q({ locale })}`,
  translate: (sourceStoreId: string, locale: string) => `/translations/edit${q({ source: sourceStoreId, locale })}`,
  redirects: () => "/redirects",
  lint: () => "/lint",
  publish: () => "/publish",
  settings: (section?: string) => `/settings${section ? `/${section}` : ""}`,
};

export function go(path: string): void {
  window.location.hash = `#${path}`;
}

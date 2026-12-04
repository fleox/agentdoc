// Theme strings, keyed by Docusaurus translation ids so an imported
// `i18n/<locale>/code.json` (stored as config/code-<locale>) overrides
// them as-is. English is the source of truth; French ships built in.

import type { ThemeStrings } from "./types";

export const EN_STRINGS: ThemeStrings = {
  "theme.common.skipToMainContent": "Skip to main content",
  "theme.common.headingLinkTitle": "Direct link to {heading}",
  "theme.common.editThisPage": "Edit this page",
  "theme.docs.paginator.navAriaLabel": "Docs pages",
  "theme.docs.paginator.previous": "Previous",
  "theme.docs.paginator.next": "Next",
  "theme.docs.breadcrumbs.navAriaLabel": "Breadcrumbs",
  "theme.docs.breadcrumbs.home": "Home page",
  "theme.docs.sidebar.navAriaLabel": "Docs sidebar",
  "theme.docs.sidebar.collapseButtonTitle": "Collapse sidebar",
  "theme.docs.sidebar.expandButtonTitle": "Expand sidebar",
  "theme.docs.sidebar.toggleSidebarButtonAriaLabel": "Toggle navigation bar",
  "theme.docs.sidebar.closeSidebarButtonAriaLabel": "Close navigation bar",
  "theme.DocSidebarItem.toggleCollapsedCategoryAriaLabel": "Toggle the collapsible sidebar category '{label}'",
  "theme.navbar.mobileSidebarSecondaryMenu.backButtonLabel": "← Back to main menu",
  "theme.navbar.mobileLanguageDropdown.label": "Languages",
  "theme.navbar.mobileVersionsDropdown.label": "Versions",
  "theme.TOCCollapsible.toggleButtonLabel": "On this page",
  "theme.lastUpdated.lastUpdatedAtBy": "Last updated{atDate}{byUser}",
  "theme.lastUpdated.atDate": " on {date}",
  "theme.lastUpdated.byUser": " by {user}",
  "theme.tags.tagsListLabel": "Tags:",
  "theme.tags.tagsPageTitle": "Tags",
  "theme.tags.tagsPageLink": "View all tags",
  "theme.docs.tagDocListPageTitle": "{nDocsTagged} with \"{tagName}\"",
  "theme.docs.tagDocListPageTitle.nDocsTagged": "One doc tagged|{count} docs tagged",
  "theme.docs.versions.unreleasedVersionLabel": "This is unreleased documentation for {siteTitle} {versionLabel} version.",
  "theme.docs.versions.unmaintainedVersionLabel": "This is documentation for {siteTitle} {versionLabel}, which is no longer actively maintained.",
  "theme.docs.versions.latestVersionSuggestionLabel": "For up-to-date documentation, see the {latestVersionLink}.",
  "theme.docs.versions.latestVersionLinkLabel": "latest version",
  "theme.docs.versionBadge.label": "Version: {versionLabel}",
  "theme.docs.DocCard.categoryDescription.plurals": "1 item|{count} items",
  "theme.unlistedContent.title": "Unlisted page",
  "theme.unlistedContent.message": "This page is unlisted. Search engines will not index it, and only users having a direct link can access it.",
  "theme.NotFound.title": "Page Not Found",
  "theme.NotFound.p1": "We could not find what you were looking for.",
  "theme.NotFound.p2": "Please contact the owner of the site that linked you to the original URL and let them know their link is broken.",
  "theme.SearchBar.label": "Search",
  "theme.SearchPage.title": "Search",
  "theme.SearchPage.inputPlaceholder": "Type your search here",
  "theme.SearchPage.noResultsText": "No results were found",
  "theme.SearchPage.documentsFound.plurals": "One document found|{count} documents found",
  "theme.SearchModal.placeholder": "Search docs",
  "theme.colorToggle.ariaLabel": "Switch between dark and light mode",
  "theme.CodeBlock.copy": "Copy",
  "theme.CodeBlock.copied": "Copied",
  "theme.CodeBlock.copyButtonAriaLabel": "Copy code to clipboard",
  "theme.AnnouncementBar.closeButtonAriaLabel": "Close",
  "theme.blog.paginator.navAriaLabel": "Blog list page navigation",
  "theme.blog.paginator.newerEntries": "Newer entries",
  "theme.blog.paginator.olderEntries": "Older entries",
  "theme.blog.post.paginator.navAriaLabel": "Blog post page navigation",
  "theme.blog.post.paginator.newerPost": "Newer post",
  "theme.blog.post.paginator.olderPost": "Older post",
  "theme.blog.post.readMore": "Read more",
  "theme.blog.post.readingTime.plurals": "One min read|{readingTime} min read",
  "theme.blog.sidebar.navAriaLabel": "Blog recent posts navigation",
  "theme.blog.sidebar.title": "Recent posts",
  "theme.blog.tagTitle": "{nPosts} tagged with \"{tagName}\"",
  "theme.blog.post.plurals": "One post|{count} posts",
  "theme.admonition.note": "Note",
  "theme.admonition.tip": "Tip",
  "theme.admonition.info": "Info",
  "theme.admonition.warning": "Warning",
  "theme.admonition.caution": "Caution",
  "theme.admonition.danger": "Danger",
  "theme.admonition.important": "Important",
  "theme.admonition.success": "Success",
  "theme.admonition.secondary": "Note",
  "theme.details.summary": "Details",
  "theme.redirect.message": "This page has moved to {link}.",
};

export const FR_STRINGS: ThemeStrings = {
  "theme.common.skipToMainContent": "Aller au contenu principal",
  "theme.common.headingLinkTitle": "Lien direct vers {heading}",
  "theme.common.editThisPage": "Éditer cette page",
  "theme.docs.paginator.navAriaLabel": "Pages de documentation",
  "theme.docs.paginator.previous": "Précédent",
  "theme.docs.paginator.next": "Suivant",
  "theme.docs.breadcrumbs.navAriaLabel": "Fil d'Ariane",
  "theme.docs.breadcrumbs.home": "Page d'accueil",
  "theme.docs.sidebar.navAriaLabel": "Barre latérale de la documentation",
  "theme.docs.sidebar.collapseButtonTitle": "Réduire le menu latéral",
  "theme.docs.sidebar.expandButtonTitle": "Déplier le menu latéral",
  "theme.docs.sidebar.toggleSidebarButtonAriaLabel": "Ouvrir/fermer la barre de navigation",
  "theme.docs.sidebar.closeSidebarButtonAriaLabel": "Fermer la barre de navigation",
  "theme.DocSidebarItem.toggleCollapsedCategoryAriaLabel": "Plier/déplier la catégorie '{label}'",
  "theme.navbar.mobileSidebarSecondaryMenu.backButtonLabel": "← Retour au menu principal",
  "theme.navbar.mobileLanguageDropdown.label": "Langues",
  "theme.navbar.mobileVersionsDropdown.label": "Versions",
  "theme.TOCCollapsible.toggleButtonLabel": "Sur cette page",
  "theme.lastUpdated.lastUpdatedAtBy": "Dernière mise à jour{atDate}{byUser}",
  "theme.lastUpdated.atDate": " le {date}",
  "theme.lastUpdated.byUser": " par {user}",
  "theme.tags.tagsListLabel": "Étiquettes :",
  "theme.tags.tagsPageTitle": "Étiquettes",
  "theme.tags.tagsPageLink": "Voir toutes les étiquettes",
  "theme.docs.tagDocListPageTitle": "{nDocsTagged} avec « {tagName} »",
  "theme.docs.tagDocListPageTitle.nDocsTagged": "Un document étiqueté|{count} documents étiquetés",
  "theme.docs.versions.unreleasedVersionLabel": "Ceci est la documentation de la prochaine version {versionLabel} de {siteTitle}.",
  "theme.docs.versions.unmaintainedVersionLabel": "Ceci est la documentation de {siteTitle} {versionLabel}, qui n'est plus activement maintenue.",
  "theme.docs.versions.latestVersionSuggestionLabel": "Pour une documentation à jour, consultez la {latestVersionLink}.",
  "theme.docs.versions.latestVersionLinkLabel": "dernière version",
  "theme.docs.versionBadge.label": "Version : {versionLabel}",
  "theme.docs.DocCard.categoryDescription.plurals": "1 élément|{count} éléments",
  "theme.unlistedContent.title": "Page non répertoriée",
  "theme.unlistedContent.message": "Cette page n'est pas répertoriée. Les moteurs de recherche ne l'indexeront pas, et seuls les utilisateurs ayant un lien direct peuvent y accéder.",
  "theme.NotFound.title": "Page introuvable",
  "theme.NotFound.p1": "Nous n'avons pas trouvé ce que vous recherchez.",
  "theme.NotFound.p2": "Veuillez contacter le propriétaire du site qui vous a redirigé vers l'URL d'origine et lui faire savoir que son lien est cassé.",
  "theme.SearchBar.label": "Rechercher",
  "theme.SearchPage.title": "Recherche",
  "theme.SearchPage.inputPlaceholder": "Tapez votre recherche ici",
  "theme.SearchPage.noResultsText": "Aucun résultat trouvé",
  "theme.SearchPage.documentsFound.plurals": "Un document trouvé|{count} documents trouvés",
  "theme.SearchModal.placeholder": "Rechercher dans la doc",
  "theme.colorToggle.ariaLabel": "Basculer entre le mode sombre et clair",
  "theme.CodeBlock.copy": "Copier",
  "theme.CodeBlock.copied": "Copié",
  "theme.CodeBlock.copyButtonAriaLabel": "Copier le code",
  "theme.AnnouncementBar.closeButtonAriaLabel": "Fermer",
  "theme.blog.paginator.navAriaLabel": "Navigation de la page de liste des articles",
  "theme.blog.paginator.newerEntries": "Nouvelles entrées",
  "theme.blog.paginator.olderEntries": "Anciennes entrées",
  "theme.blog.post.paginator.navAriaLabel": "Navigation de la page de l'article",
  "theme.blog.post.paginator.newerPost": "Article plus récent",
  "theme.blog.post.paginator.olderPost": "Article plus ancien",
  "theme.blog.post.readMore": "Lire plus",
  "theme.blog.post.readingTime.plurals": "Une minute de lecture|{readingTime} minutes de lecture",
  "theme.blog.sidebar.navAriaLabel": "Navigation article de blog récent",
  "theme.blog.sidebar.title": "Articles récents",
  "theme.blog.tagTitle": "{nPosts} étiquetés avec « {tagName} »",
  "theme.blog.post.plurals": "Un article|{count} articles",
  "theme.admonition.note": "Remarque",
  "theme.admonition.tip": "Astuce",
  "theme.admonition.info": "Info",
  "theme.admonition.warning": "Attention",
  "theme.admonition.caution": "Attention",
  "theme.admonition.danger": "Danger",
  "theme.admonition.important": "Important",
  "theme.admonition.success": "Succès",
  "theme.admonition.secondary": "Remarque",
  "theme.details.summary": "Détails",
  "theme.redirect.message": "Cette page a été déplacée vers {link}.",
};

const BUILT_IN: Record<string, ThemeStrings> = { en: EN_STRINGS, fr: FR_STRINGS };

/**
 * Strings for a locale: English, then the built-in language, then the
 * project's code.json overrides (`{ id: { message } }` or `{ id: "text" }`).
 */
export function themeStrings(locale: string, overrides?: Record<string, unknown> | null): ThemeStrings {
  const lang = locale.toLowerCase().split(/[-_]/)[0];
  const out: ThemeStrings = { ...EN_STRINGS, ...(BUILT_IN[lang] ?? {}) };
  if (overrides) {
    for (const [key, value] of Object.entries(overrides)) {
      if (key === "id" || key === "updatedAt") continue;
      if (typeof value === "string") out[key] = value;
      else if (value && typeof value === "object" && typeof (value as { message?: unknown }).message === "string") {
        out[key] = (value as { message: string }).message;
      }
    }
  }
  return out;
}

/** "{a} and {b}" interpolation. */
export function interpolate(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (m, key: string) => (key in values ? String(values[key]) : m));
}

/** Docusaurus plural strings: "One item|{count} items" (simple one / other). */
export function plural(template: string, count: number): string {
  const forms = template.split("|");
  const form = count === 1 || forms.length === 1 ? forms[0] : forms[forms.length - 1];
  return interpolate(form, { count });
}

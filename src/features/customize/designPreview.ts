// The live preview of Settings → Design, loaded on demand by DesignSection:
// it renders a page with the publisher itself (renderPreview → the whole
// renderer and the built-in themes), which must stay out of the admin's
// main chunk.

import { explicitAppearance, googleFontsHref, type SiteAppearance } from "../../appearance";
import { effectiveTheme } from "../../extensions/publish";
import type { OpsContext } from "../../ops/context";
import { renderPreview } from "../../ops/publish";
import { getSiteConfig } from "../../ops/site";
import { inlineThemeAssets } from "../../publish/preview";
import { getTheme } from "../../themes";

/** The page at `path` with the draft appearance applied, ready for an iframe `srcdoc`. */
export async function renderDesignPreview(ctx: OpsContext, path: string, draft: Partial<SiteAppearance>, mode: "light" | "dark"): Promise<string> {
  const res = await renderPreview(ctx, { path, inlineAssets: false });
  const base = getTheme(getSiteConfig(ctx).theme?.id);
  const appearance = { ...explicitAppearance(base.appearanceDefaults), ...draft };
  const theme = effectiveTheme(base, appearance);
  let page = inlineThemeAssets(res.html, theme);
  const font = googleFontsHref([appearance.font, appearance.headingFont]);
  if (font && !page.includes(font)) page = page.replace("</head>", `<link rel="stylesheet" href="${font}"/></head>`);
  // Color mode of the preview + links stay inside the frame.
  return page.replace(/<html([^>]*?)data-theme="[^"]*"/, `<html$1data-theme="${mode}"`).replace("</head>", '<base target="_blank"/><style>html{scroll-behavior:auto}</style></head>');
}

// Helpers for previews (admin iframe, `agentdoc serve`): a built page made
// self-contained by inlining the theme stylesheet and script, so it can be
// shown with `srcdoc` or served without the theme-assets/ files.

export function inlineThemeAssets(html: string, assets: { cssText: string; clientJs: string }): string {
  const css = `<style>${assets.cssText.replace(/<\/style/gi, "<\\/style")}</style>`;
  const js = `<script>${assets.clientJs.replace(/<\/script/gi, "<\\/script")}</script>`;
  return html
    .replace(/<link rel="stylesheet" href="[^"]*\/theme-assets\/[^"]+\.css"\/>/, () => css)
    .replace(/<script src="[^"]*\/theme-assets\/[^"]+\.js" defer=""><\/script>/, () => "")
    .replace(/<\/body>/, () => js + "</body>");
}

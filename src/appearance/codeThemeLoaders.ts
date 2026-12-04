// Lazy loaders of the shiki themes of CODE_THEMES (static import strings so
// bundlers split them; only the chosen pair is ever loaded).

type Loader = () => Promise<{ default: unknown }>;

export const CODE_THEME_LOADERS: Record<string, Loader> = {
  "github-light": () => import("shiki/themes/github-light.mjs"),
  "github-dark": () => import("shiki/themes/github-dark.mjs"),
  "github-light-default": () => import("shiki/themes/github-light-default.mjs"),
  "github-dark-dimmed": () => import("shiki/themes/github-dark-dimmed.mjs"),
  "vitesse-light": () => import("shiki/themes/vitesse-light.mjs"),
  "vitesse-dark": () => import("shiki/themes/vitesse-dark.mjs"),
  "one-light": () => import("shiki/themes/one-light.mjs"),
  "one-dark-pro": () => import("shiki/themes/one-dark-pro.mjs"),
  "min-light": () => import("shiki/themes/min-light.mjs"),
  "min-dark": () => import("shiki/themes/min-dark.mjs"),
  "solarized-light": () => import("shiki/themes/solarized-light.mjs"),
  "solarized-dark": () => import("shiki/themes/solarized-dark.mjs"),
  "catppuccin-latte": () => import("shiki/themes/catppuccin-latte.mjs"),
  "catppuccin-mocha": () => import("shiki/themes/catppuccin-mocha.mjs"),
  "rose-pine-dawn": () => import("shiki/themes/rose-pine-dawn.mjs"),
  "rose-pine-moon": () => import("shiki/themes/rose-pine-moon.mjs"),
  "everforest-light": () => import("shiki/themes/everforest-light.mjs"),
  "everforest-dark": () => import("shiki/themes/everforest-dark.mjs"),
  "material-theme-lighter": () => import("shiki/themes/material-theme-lighter.mjs"),
  "material-theme-darker": () => import("shiki/themes/material-theme-darker.mjs"),
  "gruvbox-light-medium": () => import("shiki/themes/gruvbox-light-medium.mjs"),
  "gruvbox-dark-medium": () => import("shiki/themes/gruvbox-dark-medium.mjs"),
  "night-owl-light": () => import("shiki/themes/night-owl-light.mjs"),
  "night-owl": () => import("shiki/themes/night-owl.mjs"),
};

/** Loads a theme object by shiki name (throws for an unknown name). */
export async function loadCodeTheme(name: string): Promise<{ name?: string }> {
  const load = CODE_THEME_LOADERS[name];
  if (!load) throw new Error(`Unknown code theme "${name}".`);
  return (await load()).default as { name?: string };
}

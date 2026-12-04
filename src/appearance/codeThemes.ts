// Code highlighting themes: light / dark pairs of bundled shiki themes.
// The publisher highlights with both (CSS variables --shiki-light /
// --shiki-dark); the theme CSS picks one per color mode.

export interface CodeThemePair {
  id: string;
  label: string;
  light: string;
  dark: string;
  // Editor backgrounds of the pair (code block background).
  lightBg: string;
  darkBg: string;
}

export const CODE_THEMES: readonly CodeThemePair[] = [
  { id: "github", label: "GitHub (default)", light: "github-light", dark: "github-dark", lightBg: "#f6f8fa", darkBg: "#1e2026" },
  { id: "github-dimmed", label: "GitHub dimmed", light: "github-light-default", dark: "github-dark-dimmed", lightBg: "#f6f8fa", darkBg: "#22272e" },
  { id: "vitesse", label: "Vitesse", light: "vitesse-light", dark: "vitesse-dark", lightBg: "#ffffff", darkBg: "#121212" },
  { id: "one", label: "One (Atom)", light: "one-light", dark: "one-dark-pro", lightBg: "#fafafa", darkBg: "#282c34" },
  { id: "min", label: "Min", light: "min-light", dark: "min-dark", lightBg: "#ffffff", darkBg: "#1f1f1f" },
  { id: "solarized", label: "Solarized", light: "solarized-light", dark: "solarized-dark", lightBg: "#fdf6e3", darkBg: "#002b36" },
  { id: "catppuccin", label: "Catppuccin", light: "catppuccin-latte", dark: "catppuccin-mocha", lightBg: "#eff1f5", darkBg: "#1e1e2e" },
  { id: "rose-pine", label: "Rosé Pine", light: "rose-pine-dawn", dark: "rose-pine-moon", lightBg: "#faf4ed", darkBg: "#232136" },
  { id: "everforest", label: "Everforest", light: "everforest-light", dark: "everforest-dark", lightBg: "#fdf6e3", darkBg: "#2d353b" },
  { id: "material", label: "Material", light: "material-theme-lighter", dark: "material-theme-darker", lightBg: "#fafafa", darkBg: "#212121" },
  { id: "gruvbox", label: "Gruvbox", light: "gruvbox-light-medium", dark: "gruvbox-dark-medium", lightBg: "#fbf1c7", darkBg: "#282828" },
  { id: "night-owl", label: "Night Owl", light: "night-owl-light", dark: "night-owl", lightBg: "#fbfbfb", darkBg: "#011627" },
];

export const DEFAULT_CODE_THEME = "github";

export function findCodeTheme(id: string | undefined): CodeThemePair {
  return CODE_THEMES.find((t) => t.id === id) ?? CODE_THEMES[0];
}

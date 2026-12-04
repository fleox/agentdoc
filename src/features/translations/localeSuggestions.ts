// Quick picks of the "Add a language" dialog. Locales the site already has
// (its default locale included) are not offered.

export const COMMON_LOCALES: readonly (readonly [code: string, label: string])[] = [
  ["fr", "Français"],
  ["de", "Deutsch"],
  ["es", "Español"],
  ["it", "Italiano"],
  ["pt-BR", "Português (Brasil)"],
  ["ja", "日本語"],
  ["zh-Hans", "简体中文"],
  ["ko", "한국어"],
  ["ar", "العربية"],
  ["en", "English"],
];

export function suggestedLocales(existing: readonly string[]): (readonly [string, string])[] {
  const taken = new Set(existing.map((c) => c.toLowerCase()));
  return COMMON_LOCALES.filter(([code]) => !taken.has(code.toLowerCase()));
}

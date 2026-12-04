// Heading anchors compatible with github-slugger (what Docusaurus uses):
// lower-case, drop everything that is not a letter, mark, number,
// connector punctuation, space or hyphen, spaces → "-"; repeated slugs
// get "-1", "-2"… suffixes. Pure.

const STRIP_RE = /[^\p{L}\p{M}\p{N}\p{Pc} -]/gu;

export function slugifyHeading(value: string, maintainCase = false): string {
  if (typeof value !== "string") return "";
  const v = maintainCase ? value : value.toLowerCase();
  return v.replace(STRIP_RE, "").replace(/ /g, "-");
}

export interface Slugger {
  /** Next unique slug for `value`. */
  slug(value: string): string;
  /** Reserves an explicit id (`{#custom-id}`) so later generated slugs avoid it. */
  reserve(id: string): void;
  reset(): void;
}

export function createSlugger(): Slugger {
  let occurrences = new Map<string, number>();
  return {
    slug(value) {
      let result = slugifyHeading(value);
      const original = result;
      while (occurrences.has(result)) {
        const n = (occurrences.get(original) ?? 0) + 1;
        occurrences.set(original, n);
        result = `${original}-${n}`;
      }
      occurrences.set(result, 0);
      return result;
    },
    reserve(id) {
      if (!occurrences.has(id)) occurrences.set(id, 0);
    },
    reset() {
      occurrences = new Map();
    },
  };
}

/** lodash `kebabCase`: deburr, split words (camelCase, digits), lower-case, join with "-". */
export function kebabCase(value: string): string {
  const deburred = String(value ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/['\u2019]/g, "");
  const words = deburred.match(/[A-Z]{2,}(?=[A-Z][a-z]|[^A-Za-z]|$)|[A-Z]?[a-z]+|[A-Z]+|\d+|[\p{L}\p{M}]+/gu) ?? [];
  return words.map((w) => w.toLowerCase()).join("-");
}

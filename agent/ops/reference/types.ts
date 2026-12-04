// Reference docs generated from a machine-readable source (OpenAPI spec,
// a CLI's `help --json`). Generators are pure: source → GeneratedReference;
// apply.ts turns it into create / update ops (additive, idempotent).

export interface GeneratedDoc {
  // Path relative to the docs folder ("reference/api/users.md").
  path: string;
  title: string;
  description?: string;
  sidebarPosition?: number;
  // Extra front matter (the generator marker is added by apply.ts).
  frontMatter?: Record<string, unknown>;
  body: string;
}

export interface GeneratedReference {
  // "openapi" | "cli-help" — recorded in each doc's front matter.
  kind: string;
  // Human label of the source (spec title, CLI name).
  source: string;
  // Folder relative to the docs folder.
  into: string;
  category: { label: string; position?: number; description?: string };
  docs: GeneratedDoc[];
}

// Front matter key marking a generated doc: regenerations update only
// docs carrying it (hand-written pages in the same folder are left alone).
export const GENERATED_KEY = "agentdoc_generated";

export function slugify(s: string): string {
  return (
    s
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "section"
  );
}

export function cleanDir(dir: string): string {
  return dir.trim().replace(/\\/g, "/").replace(/^\/+|\/+$/g, "").replace(/^docs\//, "");
}

// Table cell: one line, pipes escaped.
export function cell(v: unknown): string {
  if (v === undefined || v === null || v === "") return "";
  return String(v).replace(/\r?\n+/g, " ").replace(/\|/g, "\\|").trim();
}

export function table(headers: string[], rows: unknown[][]): string {
  if (!rows.length) return "";
  return [`| ${headers.join(" | ")} |`, `| ${headers.map(() => "---").join(" | ")} |`, ...rows.map((r) => `| ${r.map(cell).join(" | ")} |`)].join("\n");
}

// Plain text that must not be read as MDX / HTML.
export function prose(s: unknown): string {
  return typeof s === "string" ? s.trim().replace(/</g, "&lt;").replace(/\{/g, "&#123;") : "";
}

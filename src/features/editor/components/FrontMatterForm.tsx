// Front matter form of a doc (Docusaurus plugin-content-docs keys). Keys
// not in the form are edited as YAML; key order and unknown keys are
// preserved.

import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import YAML from "yaml";
import { Checkbox, FormField, Input, Textarea } from "../../../components/ui";

export const DOC_FORM_KEYS = [
  "title",
  "sidebar_label",
  "sidebar_position",
  "slug",
  "description",
  "keywords",
  "tags",
  "draft",
  "unlisted",
  "hide_table_of_contents",
  "pagination_label",
  "pagination_prev",
  "pagination_next",
  "custom_edit_url",
] as const;

export type FrontMatter = Record<string, unknown>;

// Sets / removes one key, keeping the position of existing keys.
export function setKey(fm: FrontMatter, key: string, value: unknown): FrontMatter {
  const empty = value === undefined || value === "" || (Array.isArray(value) && value.length === 0);
  const next: FrontMatter = {};
  let seen = false;
  for (const [k, v] of Object.entries(fm)) {
    if (k === key) {
      seen = true;
      if (!empty) next[k] = value;
    } else next[k] = v;
  }
  if (!seen && !empty) next[key] = value;
  return next;
}

export function extrasOf(fm: FrontMatter, known: readonly string[]): FrontMatter {
  return Object.fromEntries(Object.entries(fm).filter(([k]) => !known.includes(k)));
}

// Replaces every non-form key with `extras` (order of existing keys kept).
export function withExtras(fm: FrontMatter, extras: FrontMatter, known: readonly string[]): FrontMatter {
  const next: FrontMatter = {};
  for (const [k, v] of Object.entries(fm)) {
    if (known.includes(k)) next[k] = v;
    else if (k in extras) next[k] = extras[k];
  }
  for (const [k, v] of Object.entries(extras)) if (!(k in next)) next[k] = v;
  return next;
}

const list = (v: unknown): string => (Array.isArray(v) ? v.map((x) => (typeof x === "string" ? x : (x as { label?: string })?.label ?? "")).join(", ") : "");
const parseList = (s: string): string[] =>
  s
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);

export function YamlExtras({ value, onChange, known, id }: { value: FrontMatter; onChange(fm: FrontMatter): void; known: readonly string[]; id: string }) {
  const { t } = useTranslation("editor");
  const extras = useMemo(() => extrasOf(value, known), [value, known]);
  const serialized = useMemo(() => (Object.keys(extras).length ? YAML.stringify(extras).trimEnd() : ""), [extras]);
  const [text, setText] = useState(serialized);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    setText(serialized);
    setError(null);
  }, [serialized]);
  return (
    <FormField label={t("fm.extra")} htmlFor={id} help={error ?? t("fm.extraHelp")} error={error ?? undefined}>
      <Textarea
        id={id}
        rows={Math.max(3, text.split("\n").length + 1)}
        className="font-mono text-xs"
        spellCheck={false}
        value={text}
        placeholder="image: /img/social.png"
        onChange={(e) => setText(e.target.value)}
        onBlur={() => {
          try {
            const parsed = text.trim() ? YAML.parse(text) : {};
            if (parsed && (typeof parsed !== "object" || Array.isArray(parsed))) throw new Error(t("fm.extraNotMap"));
            setError(null);
            onChange(withExtras(value, (parsed ?? {}) as FrontMatter, known));
          } catch (err) {
            setError((err as Error).message);
          }
        }}
      />
    </FormField>
  );
}

export function DocFrontMatterForm({ value, onChange, readOnly }: { value: FrontMatter; onChange(fm: FrontMatter): void; readOnly?: boolean }) {
  const { t } = useTranslation("editor");
  const set = (key: string, v: unknown) => onChange(setKey(value, key, v));
  const str = (key: string) => (typeof value[key] === "string" ? (value[key] as string) : value[key] == null ? "" : String(value[key]));
  const objectTags = Array.isArray(value.tags) && value.tags.some((x) => typeof x !== "string");
  const known = objectTags ? DOC_FORM_KEYS.filter((k) => k !== "tags") : DOC_FORM_KEYS;
  return (
    <fieldset disabled={readOnly} className="space-y-3">
      <FormField label={t("fm.title")} htmlFor="fm-title">
        <Input id="fm-title" value={str("title")} onChange={(e) => set("title", e.target.value)} />
      </FormField>
      <div className="grid grid-cols-[1fr_5rem] gap-2">
        <FormField label={t("fm.sidebar_label")} htmlFor="fm-sidebar-label">
          <Input id="fm-sidebar-label" value={str("sidebar_label")} onChange={(e) => set("sidebar_label", e.target.value)} />
        </FormField>
        <FormField label={t("fm.sidebar_position")} htmlFor="fm-sidebar-position">
          <Input id="fm-sidebar-position" type="number" value={str("sidebar_position")} onChange={(e) => set("sidebar_position", e.target.value === "" ? undefined : Number(e.target.value))} />
        </FormField>
      </div>
      <FormField label={t("fm.slug")} htmlFor="fm-slug" help={t("fm.slugHelp")}>
        <Input id="fm-slug" className="font-mono text-xs" value={str("slug")} placeholder="/custom-url" onChange={(e) => set("slug", e.target.value)} />
      </FormField>
      <FormField label={t("fm.description")} htmlFor="fm-description" help={t("fm.descriptionHelp", { count: str("description").length })}>
        <Textarea id="fm-description" rows={3} value={str("description")} onChange={(e) => set("description", e.target.value)} />
      </FormField>
      <FormField label={t("fm.keywords")} htmlFor="fm-keywords" help={t("fm.listHelp")}>
        <Input id="fm-keywords" value={list(value.keywords)} onChange={(e) => set("keywords", parseList(e.target.value))} />
      </FormField>
      {!objectTags && (
        <FormField label={t("fm.tags")} htmlFor="fm-tags" help={t("fm.listHelp")}>
          <Input id="fm-tags" value={list(value.tags)} onChange={(e) => set("tags", parseList(e.target.value))} />
        </FormField>
      )}
      <div className="space-y-1.5 rounded-md border border-surface-200 p-2.5 dark:border-surface-800">
        <Checkbox label={t("fm.draft")} checked={value.draft === true} onChange={(e) => set("draft", e.target.checked || undefined)} />
        <Checkbox label={t("fm.unlisted")} checked={value.unlisted === true} onChange={(e) => set("unlisted", e.target.checked || undefined)} />
        <Checkbox label={t("fm.hide_table_of_contents")} checked={value.hide_table_of_contents === true} onChange={(e) => set("hide_table_of_contents", e.target.checked || undefined)} />
      </div>
      <details className="group rounded-md border border-surface-200 p-2.5 dark:border-surface-800">
        <summary className="cursor-pointer text-xs font-medium text-surface-600 dark:text-surface-300">{t("fm.pagination")}</summary>
        <div className="mt-2 space-y-2">
          <FormField label={t("fm.pagination_label")} htmlFor="fm-pl">
            <Input id="fm-pl" value={str("pagination_label")} onChange={(e) => set("pagination_label", e.target.value)} />
          </FormField>
          <FormField label={t("fm.pagination_prev")} htmlFor="fm-pp" help={t("fm.paginationHelp")}>
            <Input id="fm-pp" className="font-mono text-xs" value={value.pagination_prev === null ? "null" : str("pagination_prev")} onChange={(e) => set("pagination_prev", e.target.value === "null" ? null : e.target.value)} />
          </FormField>
          <FormField label={t("fm.pagination_next")} htmlFor="fm-pn">
            <Input id="fm-pn" className="font-mono text-xs" value={value.pagination_next === null ? "null" : str("pagination_next")} onChange={(e) => set("pagination_next", e.target.value === "null" ? null : e.target.value)} />
          </FormField>
          <FormField label={t("fm.custom_edit_url")} htmlFor="fm-ceu">
            <Input id="fm-ceu" className="font-mono text-xs" value={value.custom_edit_url === null ? "null" : str("custom_edit_url")} onChange={(e) => set("custom_edit_url", e.target.value === "null" ? null : e.target.value)} />
          </FormField>
        </div>
      </details>
      <YamlExtras id="fm-extra" value={value} onChange={onChange} known={known} />
    </fieldset>
  );
}

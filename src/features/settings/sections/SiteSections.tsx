// Built-in settings sections editing the site config (agentdoc.config.json).
import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Plus, Save, X } from "lucide-react";
import YAML from "yaml";
import { Button, Checkbox, FieldRow, IconButton, Input, OpsErrorState, SectionCard, Select, Spinner, Textarea } from "../../../components/ui";
import type { SiteConfig, StyleGuide } from "../../../core/types";
import { useSiteDraft } from "./useSiteDraft";
import { listThemeSummaries as listThemes } from "../../../themes/catalog";

function Section({ title, description, children }: { title: string; description?: string; children(d: ReturnType<typeof useSiteDraft> & { draft: SiteConfig }): ReactNode }) {
  const { t } = useTranslation("settings");
  const state = useSiteDraft();
  if (state.site.error) return <OpsErrorState error={state.site.error} />;
  if (!state.draft) return <Spinner className="mx-auto" />;
  return (
    <SectionCard
      title={title}
      description={description}
      actions={
        state.canWrite ? (
          <Button size="sm" variant="primary" icon={<Save />} loading={state.saving} disabled={!state.dirty} onClick={() => void state.save()}>
            {t("save")}
          </Button>
        ) : undefined
      }
    >
      <fieldset disabled={!state.canWrite} className="contents">
        {children(state as ReturnType<typeof useSiteDraft> & { draft: SiteConfig })}
      </fieldset>
    </SectionCard>
  );
}

const opt = (v: string) => (v.trim() ? v : undefined);

// Built-in themes plus the ones loaded by theme extensions (listThemes),
// and the configured id even when its extension is not loaded here.
function themeOptions(current: string, label: (id: string, name: string) => string) {
  const themes = listThemes();
  const opts = themes.map((th) => ({ value: th.id, label: label(th.id, th.name) }));
  if (!themes.some((th) => th.id === current)) opts.push({ value: current, label: current });
  return opts;
}

export function GeneralSection() {
  const { t } = useTranslation("settings");
  return (
    <Section title={t("general.title")} description={t("general.hint")}>
      {({ draft, update }) => (
        <>
          <FieldRow label={t("general.siteTitle")}>
            <Input value={draft.title} onChange={(e) => update({ title: e.target.value })} />
          </FieldRow>
          <FieldRow label={t("general.tagline")}>
            <Input value={draft.tagline ?? ""} onChange={(e) => update({ tagline: opt(e.target.value) })} />
          </FieldRow>
          <FieldRow label={t("general.url")} help={t("general.urlHelp")}>
            <Input className="font-mono text-xs" value={draft.url} placeholder="https://docs.example.com" onChange={(e) => update({ url: e.target.value.replace(/\/+$/, "") })} />
          </FieldRow>
          <FieldRow label={t("general.baseUrl")} help={t("general.baseUrlHelp")}>
            <Input className="font-mono text-xs" value={draft.baseUrl} onChange={(e) => update({ baseUrl: e.target.value })} />
          </FieldRow>
          <FieldRow label={t("general.favicon")} help={t("general.faviconHelp")}>
            <Input className="font-mono text-xs" value={draft.favicon ?? ""} placeholder="img/favicon.ico" onChange={(e) => update({ favicon: opt(e.target.value) })} />
          </FieldRow>
          <FieldRow label={t("general.image")} help={t("general.imageHelp")}>
            <Input className="font-mono text-xs" value={draft.image ?? ""} placeholder="img/social-card.png" onChange={(e) => update({ image: opt(e.target.value) })} />
          </FieldRow>
          <FieldRow label={t("general.urls")}>
            <div className="space-y-1.5">
              <Checkbox label={t("general.trailingSlash")} checked={draft.trailingSlash === true} onChange={(e) => update({ trailingSlash: e.target.checked || undefined })} />
              <Checkbox label={t("general.noIndex")} checked={draft.noIndex === true} onChange={(e) => update({ noIndex: e.target.checked || undefined })} />
            </div>
          </FieldRow>
          <FieldRow label={t("general.brokenLinks")}>
            <Select value={draft.onBrokenLinks ?? "warn"} onChange={(e) => update({ onBrokenLinks: e.target.value as SiteConfig["onBrokenLinks"] })} options={["ignore", "log", "warn", "throw"].map((v) => ({ value: v, label: t(`general.brokenLinksModes.${v}`) }))} />
          </FieldRow>
        </>
      )}
    </Section>
  );
}

export function DocsSection() {
  const { t } = useTranslation("settings");
  return (
    <Section title={t("docs.title")} description={t("docs.hint")}>
      {({ draft, update }) => {
        const docs = (patch: Partial<SiteConfig["docs"]>) => update({ docs: { ...draft.docs, ...patch } });
        return (
          <>
            <FieldRow label={t("docs.routeBasePath")} help={t("docs.routeBasePathHelp")}>
              <Input className="font-mono text-xs" value={draft.docs.routeBasePath} onChange={(e) => docs({ routeBasePath: e.target.value.replace(/^\/+|\/+$/g, "") })} />
            </FieldRow>
            <FieldRow label={t("docs.editUrl")} help={t("docs.editUrlHelp")}>
              <Input className="font-mono text-xs" value={draft.docs.editUrl ?? ""} placeholder="https://github.com/org/repo/edit/main/" onChange={(e) => docs({ editUrl: opt(e.target.value) })} />
            </FieldRow>
            <FieldRow label={t("docs.lastUpdate")}>
              <div className="space-y-1.5">
                <Checkbox label={t("docs.showLastUpdateTime")} checked={!!draft.docs.showLastUpdateTime} onChange={(e) => docs({ showLastUpdateTime: e.target.checked })} />
                <Checkbox label={t("docs.showLastUpdateAuthor")} checked={!!draft.docs.showLastUpdateAuthor} onChange={(e) => docs({ showLastUpdateAuthor: e.target.checked })} />
              </div>
            </FieldRow>
            <FieldRow label={t("docs.options")}>
              <div className="space-y-1.5">
                <Checkbox label={t("docs.numberPrefixParser")} checked={draft.docs.numberPrefixParser !== false} onChange={(e) => docs({ numberPrefixParser: e.target.checked })} />
                <Checkbox label={t("docs.breadcrumbs")} checked={draft.docs.breadcrumbs !== false} onChange={(e) => docs({ breadcrumbs: e.target.checked })} />
                <Checkbox label={t("docs.hideableSidebar")} checked={!!draft.sidebar?.hideable} onChange={(e) => update({ sidebar: { ...(draft.sidebar ?? {}), hideable: e.target.checked } })} />
                <Checkbox label={t("docs.autoCollapse")} checked={!!draft.sidebar?.autoCollapseCategories} onChange={(e) => update({ sidebar: { ...(draft.sidebar ?? {}), autoCollapseCategories: e.target.checked } })} />
              </div>
            </FieldRow>
            <FieldRow label={t("docs.toc")} help={t("docs.tocHelp")}>
              <div className="flex items-center gap-2">
                {(["minHeadingLevel", "maxHeadingLevel"] as const).map((k) => (
                  <Select
                    key={k}
                    className="w-20"
                    value={String(draft.tableOfContents?.[k] ?? (k === "minHeadingLevel" ? 2 : 3))}
                    onChange={(e) => update({ tableOfContents: { minHeadingLevel: 2, maxHeadingLevel: 3, ...(draft.tableOfContents ?? {}), [k]: Number(e.target.value) } })}
                    options={[2, 3, 4, 5, 6].map((n) => ({ value: String(n), label: `H${n}` }))}
                  />
                ))}
              </div>
            </FieldRow>
            <FieldRow label={t("docs.blog")}>
              <div className="space-y-2">
                <Checkbox label={t("docs.blogEnabled")} checked={draft.blog?.enabled !== false && !!draft.blog} onChange={(e) => update({ blog: e.target.checked ? { routeBasePath: "blog", ...(draft.blog ?? {}), enabled: true } : { routeBasePath: draft.blog?.routeBasePath ?? "blog", ...(draft.blog ?? {}), enabled: false } })} />
                {draft.blog?.enabled && <Input className="w-40 font-mono text-xs" value={draft.blog.routeBasePath} onChange={(e) => update({ blog: { ...draft.blog!, routeBasePath: e.target.value } })} aria-label={t("docs.blogPath")} />}
              </div>
            </FieldRow>
          </>
        );
      }}
    </Section>
  );
}


export function AppearanceSection() {
  const { t } = useTranslation("settings");
  const [optionsText, setOptionsText] = useState<string | null>(null);
  const [optionsError, setOptionsError] = useState<string | null>(null);
  return (
    <Section title={t("appearance.title")} description={t("appearance.hint")}>
      {({ draft, update }) => {
        const text = optionsText ?? (draft.theme?.options && Object.keys(draft.theme.options).length ? YAML.stringify(draft.theme.options).trimEnd() : "");
        return (
          <>
            <FieldRow label={t("appearance.theme")}>
              <Select value={draft.theme?.id ?? "default"} onChange={(e) => update({ theme: { ...(draft.theme ?? {}), id: e.target.value } })} options={themeOptions(draft.theme?.id ?? "default", (id, name) => t(`appearance.themes.${id}`, { defaultValue: name }))} />
            </FieldRow>
            <FieldRow label={t("appearance.options")} help={optionsError ?? t("appearance.optionsHelp")}>
              <Textarea
                rows={5}
                className="font-mono text-xs"
                spellCheck={false}
                value={text}
                placeholder={"primaryColor: '#2e8555'"}
                onChange={(e) => setOptionsText(e.target.value)}
                onBlur={() => {
                  try {
                    const parsed = text.trim() ? YAML.parse(text) : undefined;
                    if (parsed !== undefined && (typeof parsed !== "object" || Array.isArray(parsed))) throw new Error(t("appearance.optionsInvalid"));
                    setOptionsError(null);
                    update({ theme: { id: draft.theme?.id ?? "default", ...(parsed ? { options: parsed as Record<string, unknown> } : {}) } });
                  } catch (err) {
                    setOptionsError((err as Error).message);
                  }
                }}
              />
            </FieldRow>
            <FieldRow label={t("appearance.colorMode")}>
              <div className="space-y-2">
                <Select className="w-40" value={draft.colorMode.defaultMode} onChange={(e) => update({ colorMode: { ...draft.colorMode, defaultMode: e.target.value as "light" | "dark" } })} options={[{ value: "light", label: t("appearance.light") }, { value: "dark", label: t("appearance.dark") }]} />
                <Checkbox label={t("appearance.respectPrefers")} checked={!!draft.colorMode.respectPrefersColorScheme} onChange={(e) => update({ colorMode: { ...draft.colorMode, respectPrefersColorScheme: e.target.checked } })} />
                <Checkbox label={t("appearance.disableSwitch")} checked={!!draft.colorMode.disableSwitch} onChange={(e) => update({ colorMode: { ...draft.colorMode, disableSwitch: e.target.checked } })} />
              </div>
            </FieldRow>
            <FieldRow label={t("appearance.code")} help={t("appearance.codeHelp")}>
              <Input
                className="font-mono text-xs"
                value={(draft.prism?.additionalLanguages ?? []).join(", ")}
                placeholder="bash, php, java"
                onChange={(e) => update({ prism: { ...(draft.prism ?? {}), additionalLanguages: e.target.value.split(",").map((s) => s.trim()).filter(Boolean) } })}
              />
            </FieldRow>
          </>
        );
      }}
    </Section>
  );
}

export function SearchSection() {
  const { t } = useTranslation("settings");
  return (
    <Section title={t("search.title")} description={t("search.hint")}>
      {({ draft, update }) => (
        <>
          <FieldRow label={t("search.enabled")} help={t("search.enabledHelp")}>
            <Checkbox checked={draft.search?.enabled !== false} onChange={(e) => update({ search: { ...(draft.search ?? {}), enabled: e.target.checked } })} />
          </FieldRow>
          <FieldRow label={t("search.limit")}>
            <Input className="w-24" type="number" min={1} value={String(draft.search?.resultLimit ?? 8)} onChange={(e) => update({ search: { enabled: draft.search?.enabled !== false, resultLimit: Number(e.target.value) || undefined } })} />
          </FieldRow>
          <FieldRow label={t("search.llms")} help={t("search.llmsHelp")}>
            <div className="space-y-1.5">
              <Checkbox label={t("search.llmsTxt")} checked={draft.llms?.enabled !== false} onChange={(e) => update({ llms: { ...(draft.llms ?? {}), enabled: e.target.checked } })} />
              <Checkbox label={t("search.llmsFull")} checked={draft.llms?.fullText !== false} onChange={(e) => update({ llms: { enabled: draft.llms?.enabled !== false, ...(draft.llms ?? {}), fullText: e.target.checked } })} />
              <Checkbox label={t("search.rawMarkdown")} checked={draft.llms?.rawMarkdown !== false} onChange={(e) => update({ llms: { enabled: draft.llms?.enabled !== false, ...(draft.llms ?? {}), rawMarkdown: e.target.checked } })} />
            </div>
          </FieldRow>
        </>
      )}
    </Section>
  );
}

export function StyleGuideSection() {
  const { t } = useTranslation("settings");
  return (
    <Section title={t("style.title")} description={t("style.hint")}>
      {({ draft, update }) => {
        const sg: StyleGuide = draft.styleGuide ?? {};
        const set = (patch: Partial<StyleGuide>) => update({ styleGuide: { ...sg, ...patch } });
        const terms = sg.forbiddenTerms ?? [];
        return (
          <>
            <FieldRow label={t("style.notes")} help={t("style.notesHelp")}>
              <Textarea rows={5} value={sg.notes ?? ""} placeholder={t("style.notesPlaceholder")} onChange={(e) => set({ notes: opt(e.target.value) })} />
            </FieldRow>
            <FieldRow label={t("style.terms")} help={t("style.termsHelp")}>
              <div className="space-y-1.5">
                {terms.map((term, i) => (
                  <div key={i} className="flex items-center gap-1.5">
                    <Input className="h-7" placeholder={t("style.term")} value={term.term} onChange={(e) => set({ forbiddenTerms: terms.map((x, j) => (j === i ? { ...x, term: e.target.value } : x)) })} />
                    <span className="text-surface-400">→</span>
                    <Input className="h-7" placeholder={t("style.replacement")} value={term.replacement ?? ""} onChange={(e) => set({ forbiddenTerms: terms.map((x, j) => (j === i ? { ...x, replacement: opt(e.target.value) } : x)) })} />
                    <IconButton size="xs" label={t("remove")} icon={<X />} onClick={() => set({ forbiddenTerms: terms.filter((_, j) => j !== i) })} />
                  </div>
                ))}
                <Button size="xs" variant="ghost" icon={<Plus />} onClick={() => set({ forbiddenTerms: [...terms, { term: "" }] })}>
                  {t("style.addTerm")}
                </Button>
              </div>
            </FieldRow>
            <FieldRow label={t("style.rules")}>
              <div className="space-y-2">
                <label className="flex items-center gap-2 text-sm">
                  <Input className="h-7 w-20" type="number" min={0} value={sg.maxTitleLength ? String(sg.maxTitleLength) : ""} onChange={(e) => set({ maxTitleLength: Number(e.target.value) || undefined })} />
                  {t("style.maxTitle")}
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <Input className="h-7 w-20" type="number" min={0} value={sg.staleAfterDays ? String(sg.staleAfterDays) : ""} onChange={(e) => set({ staleAfterDays: Number(e.target.value) || undefined })} />
                  {t("style.staleAfter")}
                </label>
                <Checkbox label={t("style.requireDescription")} checked={!!sg.requireDescription} onChange={(e) => set({ requireDescription: e.target.checked || undefined })} />
              </div>
            </FieldRow>
          </>
        );
      }}
    </Section>
  );
}

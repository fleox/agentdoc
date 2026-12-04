// Settings → Design: the appearance of the PUBLISHED site (config/appearance)
// with a live preview rendered by the publisher itself (renderPreview) and
// the unsaved values applied through the theme's appearanceCss.

import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ImageUp, RotateCcw, Save, Trash2 } from "lucide-react";
import { runOp, useDocsData, useOpsQuery } from "../../app/DocsDataContext";
import { Button, confirmDialog, FieldRow, Input, Note, SectionCard, Select, Textarea } from "../../components/ui";
import { APPEARANCE_KEYS, CODE_THEMES, FONTS, NEUTRALS, PRESETS, RADII, validateImageDataUrl, explicitAppearance, googleFontsHref, type SiteAppearance } from "../../appearance";
import { effectiveTheme } from "../../extensions/publish";
import { getAppearance, resetAppearance, setAppearance } from "../../ops/appearance";
import { listDocs } from "../../ops/docs";
import { renderPreview } from "../../ops/publish";
import { getSiteConfig } from "../../ops/site";
import { inlineThemeAssets } from "../../publish/preview";
import { getTheme } from "../../themes";
import { cn } from "../../shared/lib/utils";

type Draft = Partial<SiteAppearance>;
type ImageKey = "logo" | "logoDark" | "favicon";

function sameValue(a: unknown, b: unknown): boolean {
  return (a ?? null) === (b ?? null);
}

function readFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(file);
  });
}

function ImageField({ value, onChange, label }: { value: string | undefined; onChange(v: string | undefined): void; label: string }) {
  const { t } = useTranslation("customize");
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  return (
    <FieldRow label={label} help={error ?? t("design.imageHelp")}>
      <div className="flex items-center gap-3">
        <span className="flex h-10 w-24 items-center justify-center overflow-hidden rounded border border-dashed border-surface-300 bg-surface-50 dark:border-surface-700 dark:bg-surface-800">
          {value ? <img src={value} alt="" className="max-h-9 max-w-[5.5rem]" /> : null}
        </span>
        <input
          ref={input}
          type="file"
          accept="image/png,image/jpeg,image/gif,image/webp,image/svg+xml,image/x-icon,.ico"
          className="hidden"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (!file) return;
            const url = await readFile(file);
            const err = validateImageDataUrl(url, label);
            setError(err);
            if (!err) onChange(url);
          }}
        />
        <Button size="sm" icon={<ImageUp />} onClick={() => input.current?.click()}>
          {t("design.upload")}
        </Button>
        {value ? (
          <Button size="sm" variant="ghost" icon={<Trash2 />} onClick={() => onChange(undefined)}>
            {t("design.remove")}
          </Button>
        ) : null}
      </div>
    </FieldRow>
  );
}

function usePreview(draft: Draft, path: string | undefined, mode: "light" | "dark"): string | null {
  const { ctx, revision } = useDocsData();
  const [html, setHtml] = useState<string | null>(null);
  const key = JSON.stringify(draft);
  useEffect(() => {
    if (!path) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const res = await renderPreview(ctx, { path, inlineAssets: false });
        const base = getTheme(getSiteConfig(ctx).theme?.id);
        const appearance = { ...explicitAppearance(base.appearanceDefaults), ...draft };
        const theme = effectiveTheme(base, appearance);
        let page = inlineThemeAssets(res.html, theme);
        const font = googleFontsHref([appearance.font, appearance.headingFont]);
        if (font && !page.includes(font)) page = page.replace("</head>", `<link rel="stylesheet" href="${font}"/></head>`);
        // Color mode of the preview + links stay inside the frame.
        page = page.replace(/<html([^>]*?)data-theme="[^"]*"/, `<html$1data-theme="${mode}"`).replace("</head>", '<base target="_blank"/><style>html{scroll-behavior:auto}</style></head>');
        if (!cancelled) setHtml(page);
      } catch (err) {
        if (!cancelled) setHtml(`<p style="font:14px system-ui;padding:1rem;color:#b91c1c">${String((err as Error).message ?? err).replace(/</g, "&lt;")}</p>`);
      }
    }, 350);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ctx, revision, key, path, mode]);
  return html;
}

export function DesignSection() {
  const { t } = useTranslation("customize");
  const { ctx } = useDocsData();
  const stored = useOpsQuery((c) => getAppearance(c));
  const explicit = useMemo(() => stored.data?.explicit ?? {}, [stored.data]);
  const [draft, setDraft] = useState<Draft>(explicit);
  // Reset the draft only when the stored values really change (not on every store revision).
  const explicitKey = JSON.stringify(explicit);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => setDraft(explicit), [explicitKey]);
  const docs = useOpsQuery((c) => listDocs(c).slice(0, 80));
  const [path, setPath] = useState<string | undefined>(undefined);
  const [mode, setMode] = useState<"light" | "dark">("light");
  const previewPath = path ?? docs.data?.[0]?.permalink;
  const preview = usePreview(draft, previewPath, mode);
  const [saving, setSaving] = useState(false);

  const dirty = APPEARANCE_KEYS.some((k) => !sameValue(draft[k], explicit[k]));
  const set = (patch: Draft) => setDraft((d) => ({ ...d, ...patch, ...(Object.keys(patch).some((k) => !["logo", "logoDark", "favicon", "customCss", "preset"].includes(k)) && !("preset" in patch) ? { preset: "custom" } : {}) }));
  const clear = (k: keyof SiteAppearance) =>
    setDraft((d) => {
      const next = { ...d };
      delete next[k];
      return next;
    });
  const effective = stored.data?.appearance;

  const save = async () => {
    const patch: Record<string, unknown> = {};
    for (const k of APPEARANCE_KEYS) if (!sameValue(draft[k], explicit[k])) patch[k] = draft[k] ?? null;
    setSaving(true);
    await runOp(() => setAppearance(ctx, patch), { success: t("design.saved") });
    setSaving(false);
  };

  const fontOptions = FONTS.map((f) => ({ value: f.id, label: `${f.label}${f.kind === "serif" ? " · serif" : ""}` }));

  return (
    <div className="space-y-4">
      <SectionCard
        title={t("design.title")}
        description={t("design.hint")}
        actions={
          <>
            {dirty ? <span className="text-xs text-amber-600 dark:text-amber-400">{t("design.unsaved")}</span> : null}
            <Button
              size="sm"
              icon={<RotateCcw />}
              onClick={async () => {
                if (await confirmDialog({ title: t("design.reset"), description: t("design.resetConfirm") })) await runOp(() => resetAppearance(ctx));
              }}
            >
              {t("design.reset")}
            </Button>
            <Button size="sm" variant="primary" icon={<Save />} loading={saving} disabled={!dirty} onClick={() => void save()}>
              {t("design.save")}
            </Button>
          </>
        }
      >
        <FieldRow label={t("design.presets")} help={t("design.presetsHelp")}>
          <div className="flex flex-wrap gap-2">
            {PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                title={p.description}
                onClick={() => setDraft((d) => ({ ...(d.logo ? { logo: d.logo } : {}), ...(d.logoDark ? { logoDark: d.logoDark } : {}), ...(d.favicon ? { favicon: d.favicon } : {}), ...(d.customCss ? { customCss: d.customCss } : {}), ...p.values, preset: p.id }))}
                className={cn(
                  "flex items-center gap-2 rounded-md border px-2.5 py-1.5 text-xs",
                  draft.preset === p.id ? "border-accent-500 ring-1 ring-accent-500" : "border-surface-200 hover:border-surface-400 dark:border-surface-700",
                )}
              >
                <span className="h-3.5 w-3.5 rounded-full" style={{ background: p.values.accent }} />
                {p.name}
              </button>
            ))}
          </div>
        </FieldRow>
        <FieldRow label={t("design.accent")} help={t("design.accentHelp")}>
          <div className="flex items-center gap-2">
            <input type="color" aria-label={t("design.accent")} className="h-8 w-10 cursor-pointer rounded border border-surface-200 bg-transparent dark:border-surface-700" value={draft.accent ?? effective?.accent ?? "#2563eb"} onChange={(e) => set({ accent: e.target.value })} />
            <Input className="w-32 font-mono text-xs" value={draft.accent ?? ""} placeholder={effective?.accent} onChange={(e) => (e.target.value ? set({ accent: e.target.value }) : clear("accent"))} />
          </div>
        </FieldRow>
        <FieldRow label={t("design.neutral")}>
          <Select className="w-48" value={draft.neutral ?? ""} onChange={(e) => (e.target.value ? set({ neutral: e.target.value as SiteAppearance["neutral"] }) : clear("neutral"))} options={[{ value: "", label: t("design.default") }, ...NEUTRALS.map((n) => ({ value: n, label: n }))]} />
        </FieldRow>
        <FieldRow label={t("design.radius")}>
          <Select className="w-48" value={draft.radius ?? ""} onChange={(e) => (e.target.value ? set({ radius: e.target.value as SiteAppearance["radius"] }) : clear("radius"))} options={[{ value: "", label: t("design.default") }, ...RADII.map((r) => ({ value: r, label: t(`design.radii.${r}`) }))]} />
        </FieldRow>
        <FieldRow label={t("design.font")} help={t("design.fontsHelp")}>
          <div className="flex flex-wrap gap-2">
            <Select className="w-56" value={draft.font ?? ""} onChange={(e) => (e.target.value ? set({ font: e.target.value }) : clear("font"))} options={[{ value: "", label: t("design.default") }, ...fontOptions]} />
            <Select className="w-56" aria-label={t("design.headingFont")} value={draft.headingFont ?? ""} onChange={(e) => (e.target.value ? set({ headingFont: e.target.value }) : clear("headingFont"))} options={[{ value: "", label: `${t("design.headingFont")}: ${t("design.sameAsText")}` }, ...fontOptions]} />
          </div>
        </FieldRow>
        <FieldRow label={t("design.codeTheme")}>
          <Select className="w-56" value={draft.codeTheme ?? ""} onChange={(e) => (e.target.value ? set({ codeTheme: e.target.value }) : clear("codeTheme"))} options={[{ value: "", label: t("design.default") }, ...CODE_THEMES.map((c) => ({ value: c.id, label: c.label }))]} />
        </FieldRow>
        {(["logo", "logoDark", "favicon"] as ImageKey[]).map((k) => (
          <ImageField key={k} label={t(`design.${k}`)} value={draft[k]} onChange={(v) => (v ? setDraft((d) => ({ ...d, [k]: v })) : clear(k))} />
        ))}
        <FieldRow label={t("design.customCss")} help={t("design.customCssHelp")}>
          <Textarea rows={5} spellCheck={false} className="font-mono text-xs" value={draft.customCss ?? ""} placeholder=".markdown h2 { letter-spacing: -0.01em; }" onChange={(e) => (e.target.value ? setDraft((d) => ({ ...d, customCss: e.target.value })) : clear("customCss"))} />
        </FieldRow>
      </SectionCard>

      <SectionCard
        title={t("design.preview")}
        description={t("design.previewHint")}
        actions={
          <>
            <Select className="w-56" aria-label={t("design.previewPage")} value={previewPath ?? ""} onChange={(e) => setPath(e.target.value)} options={(docs.data ?? []).map((d) => ({ value: d.permalink, label: d.title }))} />
            <Select className="w-28" aria-label={t("design.previewMode")} value={mode} onChange={(e) => setMode(e.target.value as "light" | "dark")} options={[{ value: "light", label: t("design.light") }, { value: "dark", label: t("design.dark") }]} />
          </>
        }
      >
        <div className="py-3">
          {previewPath ? (
            <iframe title={t("design.preview")} sandbox="allow-scripts" srcDoc={preview ?? ""} className="h-[34rem] w-full rounded-md border border-surface-200 bg-white dark:border-surface-700" />
          ) : (
            <Note>{t("design.noDocs")}</Note>
          )}
        </div>
      </SectionCard>
    </div>
  );
}

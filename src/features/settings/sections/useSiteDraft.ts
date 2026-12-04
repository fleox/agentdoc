// Draft of the site config for a settings section: edit locally, save the
// changed top-level keys with one updateSiteConfig.
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { runOp, useCan, useOps, useSiteConfig } from "../../../app/DocsDataContext";
import { useDirtyGuard, useHotkey } from "../../../app/useDirtyGuard";
import { updateSiteConfig } from "../../../ops/site";
import type { SiteConfig } from "../../../core/types";

export function changedKeys(before: SiteConfig, after: SiteConfig): Record<string, unknown> {
  const patch: Record<string, unknown> = {};
  for (const k of new Set([...Object.keys(before), ...Object.keys(after)])) {
    const a = (before as unknown as Record<string, unknown>)[k];
    const b = (after as unknown as Record<string, unknown>)[k];
    if (JSON.stringify(a) !== JSON.stringify(b)) patch[k] = b === undefined ? null : b;
  }
  return patch;
}

export function useSiteDraft() {
  const { t } = useTranslation("settings");
  const ctx = useOps();
  const site = useSiteConfig();
  const canWrite = useCan("settings.write");
  const [draft, setDraft] = useState<SiteConfig | null>(site.data ?? null);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (site.data) setDraft(site.data);
  }, [site.data]);
  const dirty = !!site.data && !!draft && Object.keys(changedKeys(site.data, draft)).length > 0;
  useDirtyGuard(dirty);
  const save = async () => {
    if (!site.data || !draft || !dirty) return;
    setSaving(true);
    await runOp(() => updateSiteConfig(ctx, changedKeys(site.data!, draft)), { success: t("saved") });
    setSaving(false);
  };
  useHotkey("s", () => void save());
  const update = (patch: Partial<SiteConfig>) => setDraft((d) => (d ? { ...d, ...patch } : d));
  return { site, draft, update, dirty, save, saving, canWrite };
}

// Publish: the hosting target, a dry-run plan (files to upload / skip /
// delete), then publishSite with progress; last publish info; ZIP export.
import { useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { CheckCircle2, Download, ExternalLink, FileUp, Globe, ListChecks, Rocket, Settings, Trash2 } from "lucide-react";
import { Button, Card, downloadBlob, EmptyState, Note, OpsErrorState, PageHeader } from "../../components/ui";
import { errorMessage, useCan, useOps, useScope } from "../../app/DocsDataContext";
import { hostingStorageConfig, publishTargetFor } from "../../app/hosting";
import { paths } from "../../app/paths";
import { buildSite, publishSite } from "../../ops/publish";
import type { PublishPlan, PublishReport, PublishTarget } from "../../ops/contract";
import { exportMirrorZip } from "../../shared/storage/connectors/browserMirror";
import { formatDateTime } from "../../shared/lib/utils";
import { activeLocale } from "../../i18n";
import { usePendingChanges } from "./pending";

function withProgress(target: PublishTarget, onUpload: (n: number) => void): PublishTarget {
  let done = 0;
  return {
    ...target,
    async uploadMany(files) {
      await target.uploadMany(files);
      done += files.length;
      onUpload(done);
    },
  };
}

export function PublishPage() {
  const { t } = useTranslation("publish");
  const ctx = useOps();
  const [scope] = useScope();
  const canPublish = useCan("publish");
  const pending = usePendingChanges();
  const storage = hostingStorageConfig();
  const [plan, setPlan] = useState<PublishPlan | null>(null);
  const [report, setReport] = useState<PublishReport | null>(null);
  const [busy, setBusy] = useState<"plan" | "publish" | "zip" | null>(null);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const run = async (dryRun: boolean) => {
    const target = publishTargetFor();
    if (!target) return;
    setBusy(dryRun ? "plan" : "publish");
    setError(null);
    setProgress(0);
    try {
      const res = await publishSite(ctx, withProgress(target, setProgress), { dryRun });
      if (dryRun) setPlan(res.plan);
      else {
        setReport(res);
        setPlan(null);
      }
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const zipSite = async () => {
    setBusy("zip");
    setError(null);
    try {
      const build = await buildSite(ctx, {});
      const zip = new (await import("jszip")).default(); // loaded on demand
      for (const [path, content] of build.files) zip.file(path, content);
      downloadBlob("site.zip", await zip.generateAsync({ type: "blob", compression: "DEFLATE" }));
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const total = plan?.upload.length ?? 0;
  const siteUrl = typeof storage?.settings.siteUrl === "string" ? storage.settings.siteUrl : undefined;
  void scope;

  return (
    <div>
      <PageHeader icon={<Rocket />} title={t("title")} description={t("subtitle")} />
      <div className="mx-auto grid max-w-5xl gap-4 p-4 sm:p-6 lg:grid-cols-[1fr_18rem]">
        <div className="space-y-4">
          {!storage ? (
            <Card>
              <EmptyState
                icon={<Globe />}
                title={t("noTarget.title")}
                description={t("noTarget.hint")}
                action={
                  <div className="flex gap-2">
                    <Link to={paths.settings("hosting")}>
                      <Button variant="primary" icon={<Settings />}>
                        {t("noTarget.configure")}
                      </Button>
                    </Link>
                    <Button icon={<Download />} loading={busy === "zip"} onClick={() => void zipSite()}>
                      {t("zip")}
                    </Button>
                  </div>
                }
              />
            </Card>
          ) : (
            <Card
              title={t("target")}
              actions={
                <Link to={paths.settings("hosting")} className="text-xs text-surface-500 hover:underline">
                  {t("change")}
                </Link>
              }
            >
              <div className="flex items-center gap-3 text-sm">
                <Globe className="h-5 w-5 text-surface-400" />
                <div className="min-w-0 flex-1">
                  <div className="font-medium">{t(`connectors.${storage.connectorId}`, { defaultValue: storage.connectorId })}</div>
                  {siteUrl && (
                    <a href={siteUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs text-accent-700 hover:underline dark:text-accent-300">
                      {siteUrl} <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
                <Button icon={<ListChecks />} loading={busy === "plan"} disabled={!canPublish || !!busy} onClick={() => void run(true)}>
                  {t("check")}
                </Button>
                <Button variant="primary" icon={<Rocket />} loading={busy === "publish"} disabled={!canPublish || !!busy} onClick={() => void run(false)}>
                  {t("publish")}
                </Button>
              </div>
              {busy === "publish" && (
                <div className="mt-4">
                  <div className="h-1.5 overflow-hidden rounded-full bg-surface-100 dark:bg-surface-800">
                    <div className={total ? "h-full bg-accent-500 transition-all" : "h-full w-1/3 animate-pulse bg-accent-500"} style={total ? { width: `${Math.min(100, (progress / total) * 100)}%` } : undefined} />
                  </div>
                  <p className="mt-1 text-xs text-surface-500">{total ? t("progress", { done: progress, total }) : t("building")}</p>
                </div>
              )}
            </Card>
          )}
          {error && (
            <Note tone="danger" title={t("failed")}>
              {error}
            </Note>
          )}
          {plan && (
            <Card title={t("plan.title")}>
              <div className="grid grid-cols-3 gap-3 text-center">
                <Stat icon={<FileUp />} label={t("plan.upload")} value={plan.upload.length} />
                <Stat icon={<CheckCircle2 />} label={t("plan.skip")} value={plan.skip} />
                <Stat icon={<Trash2 />} label={t("plan.delete")} value={plan.delete.length} />
              </div>
              {plan.upload.length + plan.delete.length === 0 ? (
                <p className="mt-3 text-center text-sm text-surface-500">{t("plan.upToDate")}</p>
              ) : (
                <ul className="mt-3 max-h-72 overflow-y-auto rounded-md bg-surface-50 p-2 font-mono text-2xs dark:bg-surface-950">
                  {plan.upload.map((p) => (
                    <li key={`u${p}`} className="text-emerald-700 dark:text-emerald-300">
                      + {p}
                    </li>
                  ))}
                  {plan.delete.map((p) => (
                    <li key={`d${p}`} className="text-red-700 dark:text-red-300">
                      − {p}
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          )}
          {report && (
            <Note tone={report.failedDeletes.length ? "warning" : "success"} title={t("done.title")}>
              {t("done.summary", { uploaded: report.uploaded, skipped: report.skipped, deleted: report.deleted })}
              {report.failedDeletes.length > 0 && <div>{t("done.failedDeletes", { count: report.failedDeletes.length })}</div>}
              {report.warnings.length > 0 && (
                <ul className="mt-1 list-disc pl-4 text-xs">
                  {report.warnings.slice(0, 10).map((w, i) => (
                    <li key={i}>{w}</li>
                  ))}
                </ul>
              )}
              {storage?.connectorId === "browser-mirror" && (
                <Button size="sm" className="mt-2" icon={<Download />} onClick={async () => downloadBlob("site.zip", await exportMirrorZip())}>
                  {t("downloadMirror")}
                </Button>
              )}
              {report.siteUrl && (
                <a href={report.siteUrl} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 text-xs underline">
                  {report.siteUrl} <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </Note>
          )}
        </div>
        <div className="space-y-4">
          <Card title={t("status")}>
            {pending.error ? (
              <OpsErrorState error={pending.error} className="py-4" />
            ) : (
              <dl className="space-y-2 text-sm">
                <div>
                  <dt className="text-xs text-surface-500">{t("pendingLabel")}</dt>
                  <dd className="text-2xl font-semibold tabular-nums">{pending.data?.count ?? "—"}</dd>
                </div>
                <div>
                  <dt className="text-xs text-surface-500">{t("last")}</dt>
                  <dd>{pending.data?.lastPublishedAt ? formatDateTime(pending.data.lastPublishedAt, activeLocale()) : t("never")}</dd>
                </div>
              </dl>
            )}
          </Card>
          {storage && (
            <Button className="w-full" icon={<Download />} loading={busy === "zip"} onClick={() => void zipSite()}>
              {t("zip")}
            </Button>
          )}
          <p className="text-xs text-surface-500">{t("hint")}</p>
        </div>
      </div>
    </div>
  );
}

function Stat({ icon, label, value }: { icon: React.ReactNode; label: string; value: number }) {
  return (
    <div className="rounded-md border border-surface-200 p-2 dark:border-surface-800">
      <div className="flex justify-center text-surface-400 [&>svg]:h-4 [&>svg]:w-4">{icon}</div>
      <div className="text-xl font-semibold tabular-nums">{value}</div>
      <div className="text-2xs text-surface-500">{label}</div>
    </div>
  );
}

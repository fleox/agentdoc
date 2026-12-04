// Inspector panels of the doc editor: lint issues, inbound links,
// translations.
import { useTranslation } from "react-i18next";
import { AlertCircle, AlertTriangle, ExternalLink, Info, Languages, Link2, Wand2 } from "lucide-react";
import { Link } from "react-router-dom";
import { Badge, Button, OpsErrorState } from "../../../components/ui";
import { useOpsQuery } from "../../../app/DocsDataContext";
import { paths } from "../../../app/paths";
import type { LintIssue } from "../../../core/types";
import type { DocDetails } from "../../../ops/contract";
import { lintProject } from "../../../ops/lint";
import { listLocales, translationStatus } from "../../../ops/locales";
import { getSiteConfig } from "../../../ops/site";

export const SEVERITY_ICON = { error: AlertCircle, warning: AlertTriangle, info: Info } as const;
export const SEVERITY_COLOR = { error: "text-red-600", warning: "text-amber-600", info: "text-sky-600" } as const;

export function useDocIssues(doc: DocDetails | null | undefined) {
  return useOpsQuery((ctx) => (doc ? lintProject(ctx, { version: doc.version, locale: doc.locale }).issues.filter((i) => i.docId === doc.storeId || i.file === doc.filePath) : []), [doc?.storeId, doc?.version, doc?.locale]);
}

export function IssuesPanel({ issues, error, onApplyFix }: { issues: LintIssue[]; error: Error | null; onApplyFix?(issue: LintIssue): void }) {
  const { t } = useTranslation("editor");
  if (error) return <OpsErrorState error={error} className="py-6" />;
  if (!issues.length) return <p className="py-6 text-center text-xs text-surface-500">{t("inspector.noIssues")}</p>;
  return (
    <ul className="space-y-2">
      {issues.map((i, n) => {
        const Icon = SEVERITY_ICON[i.severity];
        return (
          <li key={n} className="rounded-md border border-surface-200 p-2 text-xs dark:border-surface-800">
            <div className="flex items-start gap-1.5">
              <Icon className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${SEVERITY_COLOR[i.severity]}`} />
              <div className="min-w-0 flex-1">
                <p className="text-surface-800 dark:text-surface-100">{i.message}</p>
                <p className="mt-0.5 font-mono text-2xs text-surface-400">
                  {i.rule}
                  {i.line ? ` · L${i.line}` : ""}
                </p>
                {i.fix && (
                  <div className="mt-1 flex items-center gap-2">
                    <span className="text-surface-500">{i.fix.description}</span>
                    {i.fix.patch && onApplyFix && (
                      <Button size="xs" icon={<Wand2 />} onClick={() => onApplyFix(i)}>
                        {t("inspector.applyFix")}
                      </Button>
                    )}
                  </div>
                )}
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export function LinksPanel({ doc }: { doc: DocDetails }) {
  const { t } = useTranslation("editor");
  return (
    <div className="space-y-3 text-xs">
      <div>
        <p className="mb-1 font-medium text-surface-500">{t("inspector.permalink")}</p>
        <p className="break-all font-mono">{doc.permalink}</p>
      </div>
      <div>
        <p className="mb-1 font-medium text-surface-500">{t("inspector.inbound", { count: doc.inboundLinks.length })}</p>
        {doc.inboundLinks.length === 0 ? (
          <p className="text-surface-400">{t("inspector.noInbound")}</p>
        ) : (
          <ul className="space-y-1">
            {doc.inboundLinks.map((l) => (
              <li key={l.storeId}>
                <Link to={paths.editDoc(l.storeId)} className="flex items-center gap-1.5 rounded px-1 py-0.5 hover:bg-surface-100 dark:hover:bg-surface-800">
                  <Link2 className="h-3 w-3 text-surface-400" />
                  <span className="truncate">{l.title}</span>
                  <span className="ml-auto text-surface-400">×{l.count}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

const STATUS_COLOR = { missing: "gray", stale: "yellow", upToDate: "green" } as const;

export function TranslationsPanel({ doc }: { doc: DocDetails }) {
  const { t } = useTranslation("editor");
  const data = useOpsQuery(
    (ctx) => {
      const def = getSiteConfig(ctx).i18n.defaultLocale;
      const locales = listLocales(ctx).filter((l) => l.code !== def);
      if (doc.locale !== def) return { def, rows: [] as { code: string; label: string; status: "missing" | "stale" | "upToDate"; storeId?: string }[] };
      return {
        def,
        rows: locales.map((l) => {
          const entry = translationStatus(ctx, l.code, { version: doc.version }).find((e) => e.docId === doc.docId);
          return { code: l.code, label: l.label, status: entry?.status ?? "missing", storeId: entry?.translationStoreId };
        }),
      };
    },
    [doc.storeId, doc.locale, doc.version, doc.docId],
  );
  if (data.error) return <OpsErrorState error={data.error} className="py-6" />;
  if (!data.data) return null;
  if (doc.locale !== data.data.def) {
    return (
      <div className="space-y-2 text-xs">
        <p className="text-surface-600 dark:text-surface-300">{t("inspector.isTranslation", { locale: doc.locale })}</p>
        {doc.resolved.translationStale && <Badge color="yellow">{t("translationStatus.stale")}</Badge>}
      </div>
    );
  }
  if (!data.data.rows.length) return <p className="py-6 text-center text-xs text-surface-500">{t("inspector.noLocales")}</p>;
  return (
    <ul className="space-y-1">
      {data.data.rows.map((r) => (
        <li key={r.code} className="flex items-center gap-2 rounded-md border border-surface-200 px-2 py-1.5 text-xs dark:border-surface-800">
          <Languages className="h-3.5 w-3.5 text-surface-400" />
          <span className="flex-1">
            {r.label} <span className="text-surface-400">({r.code})</span>
          </span>
          <Badge color={STATUS_COLOR[r.status]}>{t(`translationStatus.${r.status}`)}</Badge>
          <Link to={paths.translate(doc.storeId, r.code)} className="text-surface-500 hover:text-surface-900 dark:hover:text-white" aria-label={t("inspector.openTranslation")}>
            <ExternalLink className="h-3.5 w-3.5" />
          </Link>
        </li>
      ))}
    </ul>
  );
}

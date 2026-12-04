// Lint: every issue of the project (broken links / anchors / images,
// front matter, unsupported MDX, stale translations, style guide…),
// grouped by rule or by file, with a jump to the editor.
import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { CheckCircle2, ChevronRight, ShieldCheck } from "lucide-react";
import { Badge, Checkbox, EmptyState, OpsErrorState, PageHeader, Spinner, Tabs } from "../../components/ui";
import { useOpsQuery, useScope } from "../../app/DocsDataContext";
import { paths } from "../../app/paths";
import { lintProject } from "../../ops/lint";
import type { LintIssue, LintSeverity } from "../../core/types";
import { SEVERITY_COLOR, SEVERITY_ICON } from "../editor/components/InspectorPanels";

export function useLintCounts(): number | null {
  const [scope] = useScope();
  const r = useOpsQuery((c) => lintProject(c, scope), [scope.version, scope.locale]);
  return r.data ? r.data.stats.errors || null : null;
}

export function LintPage() {
  const { t } = useTranslation("lint");
  const navigate = useNavigate();
  const [scope] = useScope();
  const [all, setAll] = useState(false);
  const [group, setGroup] = useState<"rule" | "file">("rule");
  const [severities, setSeverities] = useState<Record<LintSeverity, boolean>>({ error: true, warning: true, info: false });
  const report = useOpsQuery((c) => lintProject(c, { ...scope, all }), [scope.version, scope.locale, all]);
  const groups = useMemo(() => {
    const m = new Map<string, LintIssue[]>();
    for (const i of report.data?.issues ?? []) {
      if (!severities[i.severity]) continue;
      const k = group === "rule" ? i.rule : (i.file ?? "—");
      m.set(k, [...(m.get(k) ?? []), i]);
    }
    return [...m.entries()].sort((a, b) => b[1].length - a[1].length);
  }, [report.data, group, severities]);
  const stats = report.data?.stats;

  return (
    <div>
      <PageHeader icon={<ShieldCheck />} title={t("title")} description={stats ? t("summary", { docs: stats.docs }) : undefined} />
      <div className="mx-auto max-w-5xl space-y-4 p-4 sm:p-6">
        {report.error ? (
          <OpsErrorState error={report.error} />
        ) : !report.data ? (
          <Spinner className="mx-auto" />
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-3">
              <Tabs value={group} onChange={(g) => setGroup(g as "rule" | "file")} tabs={[{ id: "rule", label: t("byRule") }, { id: "file", label: t("byFile") }]} />
              {(["error", "warning", "info"] as LintSeverity[]).map((s) => (
                <Checkbox key={s} label={`${t(`severity.${s}`)} (${s === "error" ? stats!.errors : s === "warning" ? stats!.warnings : stats!.infos})`} checked={severities[s]} onChange={(e) => setSeverities({ ...severities, [s]: e.target.checked })} />
              ))}
              <Checkbox label={t("allScopes")} checked={all} onChange={(e) => setAll(e.target.checked)} />
            </div>
            {groups.length === 0 ? (
              <EmptyState icon={<CheckCircle2 />} title={t("clean.title")} description={t("clean.hint")} />
            ) : (
              <div className="space-y-3">
                {groups.map(([key, issues]) => (
                  <details key={key} open className="group rounded-lg border border-surface-200 dark:border-surface-800">
                    <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-2 text-sm font-medium">
                      <ChevronRight className="h-3.5 w-3.5 text-surface-400 transition group-open:rotate-90" />
                      <span className={group === "file" ? "font-mono text-xs" : ""}>{group === "rule" ? t(`rules.${key}`, { defaultValue: key }) : key}</span>
                      <Badge>{issues.length}</Badge>
                    </summary>
                    <ul className="divide-y divide-surface-100 border-t border-surface-100 dark:divide-surface-800 dark:border-surface-800">
                      {issues.map((i, n) => {
                        const Icon = SEVERITY_ICON[i.severity];
                        return (
                          <li key={n}>
                            <button type="button" disabled={!i.docId} onClick={() => i.docId && navigate(paths.editDoc(i.docId))} className="flex w-full items-start gap-2 px-3 py-2 text-left text-sm hover:bg-surface-50 disabled:cursor-default dark:hover:bg-surface-900">
                              <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${SEVERITY_COLOR[i.severity]}`} />
                              <span className="min-w-0 flex-1">
                                <span className="block">{i.message}</span>
                                <span className="block font-mono text-2xs text-surface-400">
                                  {group === "rule" ? i.file : i.rule}
                                  {i.line ? `:${i.line}` : ""}
                                  {i.fix ? ` · ${i.fix.description}` : ""}
                                </span>
                              </span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </details>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

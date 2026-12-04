// Redirects (.agentdoc/redirects.json): old URL → new URL, created by moves
// and deletes, or by hand. Published as redirect pages.
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { ArrowRight, CornerUpRight, Plus, Search, Trash2 } from "lucide-react";
import { Badge, Button, EmptyState, IconButton, Input, OpsErrorState, PageHeader, Spinner, Table, TBody, Td, Th, THead, Tr } from "../../components/ui";
import { runOp, useCan, useOps, useOpsQuery } from "../../app/DocsDataContext";
import { addRedirect, listRedirects, removeRedirect } from "../../ops/redirects";
import { formatDate } from "../../shared/lib/utils";
import { activeLocale } from "../../i18n";

export function RedirectsPage() {
  const { t } = useTranslation("redirects");
  const ctx = useOps();
  const canWrite = useCan("docs.write");
  const redirects = useOpsQuery((c) => listRedirects(c));
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [query, setQuery] = useState("");
  const list = useMemo(() => (redirects.data ?? []).filter((r) => `${r.from} ${r.to}`.toLowerCase().includes(query.toLowerCase())).sort((a, b) => a.from.localeCompare(b.from)), [redirects.data, query]);
  const add = async () => {
    if (!from.trim() || !to.trim()) return;
    const ok = await runOp(() => addRedirect(ctx, { from: from.trim(), to: to.trim(), reason: "manual" }), { success: t("added") });
    if (ok) {
      setFrom("");
      setTo("");
    }
  };
  return (
    <div>
      <PageHeader icon={<CornerUpRight />} title={t("title")} description={t("subtitle")} />
      <div className="mx-auto max-w-5xl space-y-4 p-4 sm:p-6">
        {canWrite && (
          <form
            data-form-type="other"
            className="flex flex-wrap items-center gap-2 rounded-lg border border-surface-200 p-3 dark:border-surface-800"
            onSubmit={(e) => {
              e.preventDefault();
              void add();
            }}
          >
            <Input className="min-w-[10rem] flex-1 font-mono text-xs" placeholder="/docs/old-page" aria-label={t("from")} value={from} onChange={(e) => setFrom(e.target.value)} />
            <ArrowRight className="h-4 w-4 text-surface-400" />
            <Input className="min-w-[10rem] flex-1 font-mono text-xs" placeholder="/docs/new-page" aria-label={t("to")} value={to} onChange={(e) => setTo(e.target.value)} />
            <Button type="submit" size="sm" variant="primary" icon={<Plus />} disabled={!from.trim() || !to.trim()}>
              {t("add")}
            </Button>
          </form>
        )}
        <Input icon={<Search />} className="h-7 max-w-xs" placeholder={t("filter")} value={query} onChange={(e) => setQuery(e.target.value)} />
        {redirects.error ? (
          <OpsErrorState error={redirects.error} />
        ) : !redirects.data ? (
          <Spinner className="mx-auto" />
        ) : list.length === 0 ? (
          <EmptyState icon={<CornerUpRight />} title={t("empty.title")} description={t("empty.hint")} />
        ) : (
          <Table>
            <THead>
              <Tr>
                <Th>{t("from")}</Th>
                <Th>{t("to")}</Th>
                <Th>{t("reason")}</Th>
                <Th>{t("created")}</Th>
                <Th />
              </Tr>
            </THead>
            <TBody>
              {list.map((r) => (
                <Tr key={r.id}>
                  <Td className="font-mono text-xs">{r.from}</Td>
                  <Td className="font-mono text-xs">{r.to}</Td>
                  <Td>{r.reason && <Badge>{t(`reasons.${r.reason}`, { defaultValue: r.reason })}</Badge>}</Td>
                  <Td className="text-xs text-surface-500">{r.createdAt ? formatDate(r.createdAt, activeLocale()) : ""}</Td>
                  <Td className="w-10">{canWrite && <IconButton size="xs" label={t("remove")} icon={<Trash2 />} onClick={() => void runOp(() => removeRedirect(ctx, r.from), { success: t("removed") })} />}</Td>
                </Tr>
              ))}
            </TBody>
          </Table>
        )}
      </div>
    </div>
  );
}

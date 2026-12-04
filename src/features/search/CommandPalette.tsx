// Cmd+K palette: docs (search by title / content), navigation, actions.
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ArrowRight, CornerDownLeft, FileText, Search, Zap } from "lucide-react";
import { Kbd, Portal } from "../../components/ui";
import { useDocsData, useOpsQuery, useScope } from "../../app/DocsDataContext";
import { useFeatures, useSlot } from "../../app/featureRegistry";
import { paths } from "../../app/paths";
import { useShellEvent } from "../../app/shellEvents";
import { listDocs, searchDocs } from "../../ops/docs";
import { can } from "../../ops/context";
import { cn } from "../../shared/lib/utils";

interface Entry {
  id: string;
  group: "docs" | "navigation" | "actions";
  label: string;
  hint?: string;
  icon: ReactNode;
  run(): void;
}

export function matches(text: string, q: string): boolean {
  const s = text.toLowerCase();
  return q
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((w) => s.includes(w));
}

export function CommandPalette() {
  const { t } = useTranslation("search");
  const tc = useTranslation().t;
  const navigate = useNavigate();
  const { user } = useDocsData();
  const [scope] = useScope();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const features = useFeatures();
  const commands = useSlot("paletteCommands");
  useShellEvent("search.open", () => {
    setOpen(true);
    setQuery("");
    setActive(0);
  });
  useEffect(() => {
    if (open) setTimeout(() => input.current?.focus(), 0);
  }, [open]);

  const q = query.trim();
  const docs = useOpsQuery((ctx) => (open ? (q ? searchDocs(ctx, q, { ...scope, limit: 8 }).map((h) => ({ id: h.storeId, title: h.title, hint: h.excerpt || h.permalink })) : listDocs(ctx, scope).sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 6).map((d) => ({ id: d.storeId, title: d.title, hint: d.path }))) : []), [open, q, scope.version, scope.locale]);

  const entries = useMemo<Entry[]>(() => {
    const close = (fn: () => void) => () => {
      setOpen(false);
      fn();
    };
    const out: Entry[] = (docs.data ?? []).map((d) => ({ id: `doc:${d.id}`, group: "docs", label: d.title, hint: d.hint, icon: <FileText />, run: close(() => navigate(paths.editDoc(d.id))) }));
    const nav = features
      .flatMap((f) => f.navItems ?? [])
      .filter((n) => !n.roles || n.roles.includes(user.role))
      .map<Entry>((n) => {
        const Icon = n.icon;
        return { id: `nav:${n.id}`, group: "navigation", label: tc(n.label), icon: <Icon />, run: close(() => navigate(n.to)) };
      });
    const actions = commands
      .filter((c) => !c.requires || can(user, c.requires))
      .map<Entry>((c) => {
        const Icon = c.icon ?? Zap;
        return { id: `cmd:${c.id}`, group: "actions", label: tc(c.label), hint: c.keywords, icon: <Icon />, run: close(c.run) };
      });
    return [...out, ...[...actions, ...nav].filter((e) => !q || matches(`${e.label} ${e.hint ?? ""}`, q))];
  }, [docs.data, features, commands, user, q, navigate, tc]);

  useEffect(() => setActive(0), [q]);
  if (!open) return null;

  const groups: Entry["group"][] = ["docs", "actions", "navigation"];
  return (
    <Portal>
      <div className="fixed inset-0 z-[60] flex items-start justify-center bg-black/30 p-4 pt-[12vh] backdrop-blur-[1px] animate-fade-in" onMouseDown={() => setOpen(false)}>
        <div role="dialog" aria-label={t("title")} className="w-full max-w-xl overflow-hidden rounded-xl border border-surface-200 bg-white shadow-pop animate-scale-in dark:border-surface-700 dark:bg-surface-900" onMouseDown={(e) => e.stopPropagation()}>
          <div className="flex items-center gap-2 border-b border-surface-100 px-3 dark:border-surface-800">
            <Search className="h-4 w-4 text-surface-400" />
            <input
              ref={input}
              value={query}
              placeholder={t("placeholder")}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") setOpen(false);
                else if (e.key === "ArrowDown") {
                  e.preventDefault();
                  setActive((a) => Math.min(entries.length - 1, a + 1));
                } else if (e.key === "ArrowUp") {
                  e.preventDefault();
                  setActive((a) => Math.max(0, a - 1));
                } else if (e.key === "Enter") {
                  e.preventDefault();
                  entries[active]?.run();
                }
              }}
              className="h-12 flex-1 bg-transparent text-sm outline-none"
            />
            <Kbd>esc</Kbd>
          </div>
          <div className="max-h-[50vh] overflow-y-auto p-1.5">
            {entries.length === 0 && <p className="px-3 py-6 text-center text-sm text-surface-500">{docs.error ? docs.error.message : t("empty")}</p>}
            {groups.map((g) => {
              const list = entries.filter((e) => e.group === g);
              if (!list.length) return null;
              return (
                <div key={g} className="py-1">
                  <p className="px-2 pb-1 text-2xs font-semibold uppercase tracking-wide text-surface-400">{g === "docs" && !q ? t("groups.recent") : t(`groups.${g}`)}</p>
                  {list.map((e) => {
                    const i = entries.indexOf(e);
                    return (
                      <button
                        key={e.id}
                        type="button"
                        onMouseEnter={() => setActive(i)}
                        onClick={e.run}
                        className={cn("flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left text-sm", i === active && "bg-surface-100 dark:bg-surface-800")}
                      >
                        <span className="text-surface-400 [&>svg]:h-4 [&>svg]:w-4">{e.icon}</span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate">{e.label}</span>
                          {e.hint && g === "docs" && <span className="block truncate text-2xs text-surface-500">{e.hint}</span>}
                        </span>
                        {i === active ? <CornerDownLeft className="h-3.5 w-3.5 text-surface-400" /> : <ArrowRight className="h-3.5 w-3.5 text-transparent" />}
                      </button>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </Portal>
  );
}

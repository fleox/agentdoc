// Block list (grouped, filterable) used by the floating "+" and the
// toolbar's Insert menu.
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import type { Editor } from "@tiptap/core";
import { BLOCK_GROUPS, BLOCKS, type BlockDef, type BlockHelpers } from "./blocks";

export function InsertMenu({ editor, helpers, onDone, autoFocus = true }: { editor: Editor; helpers: BlockHelpers; onDone(): void; autoFocus?: boolean }) {
  const { t } = useTranslation("editor");
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? BLOCKS.filter((b) => `${t(b.label.replace("editor:", ""))} ${b.keywords ?? ""}`.toLowerCase().includes(q)) : BLOCKS;
  }, [query, t]);
  const pick = (b: BlockDef) => {
    onDone();
    void b.run(editor, helpers);
  };
  return (
    <div className="w-64 overflow-hidden rounded-lg border border-surface-200 bg-white shadow-pop dark:border-surface-700 dark:bg-surface-900">
      <input
        autoFocus={autoFocus}
        value={query}
        placeholder={t("insert.filter")}
        onChange={(e) => {
          setQuery(e.target.value);
          setActive(0);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setActive((a) => Math.min(list.length - 1, a + 1));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActive((a) => Math.max(0, a - 1));
          } else if (e.key === "Enter" && list[active]) {
            e.preventDefault();
            pick(list[active]);
          } else if (e.key === "Escape") onDone();
        }}
        className="w-full border-b border-surface-100 bg-transparent px-3 py-2 text-sm outline-none dark:border-surface-800"
      />
      <div className="max-h-80 overflow-y-auto p-1">
        {BLOCK_GROUPS.map((g) => {
          const items = list.filter((b) => b.group === g);
          if (!items.length) return null;
          return (
            <div key={g} className="py-1">
              <p className="px-2 pb-1 text-2xs font-semibold uppercase tracking-wide text-surface-400">{t(`insert.groups.${g}`)}</p>
              {items.map((b) => {
                const Icon = b.icon;
                const i = list.indexOf(b);
                return (
                  <button
                    key={b.id}
                    type="button"
                    onMouseEnter={() => setActive(i)}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => pick(b)}
                    className={`flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm ${i === active ? "bg-surface-100 dark:bg-surface-800" : ""}`}
                  >
                    <span className="flex h-6 w-6 items-center justify-center rounded border border-surface-200 text-surface-600 dark:border-surface-700 dark:text-surface-300">
                      <Icon className="h-3.5 w-3.5" />
                    </span>
                    {t(b.label.replace("editor:", ""))}
                  </button>
                );
              })}
            </div>
          );
        })}
        {list.length === 0 && <p className="px-2 py-3 text-center text-xs text-surface-500">{t("insert.none")}</p>}
      </div>
    </div>
  );
}

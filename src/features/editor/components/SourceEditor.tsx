// Source mode: a plain monospace textarea with line numbers (CodeMirror is
// not a dependency). Tab inserts two spaces.
import { useRef } from "react";
import { useTranslation } from "react-i18next";

export function SourceEditor({ value, onChange, readOnly, className }: { value: string; onChange(v: string): void; readOnly?: boolean; className?: string }) {
  const { t } = useTranslation("editor");
  const gutter = useRef<HTMLDivElement>(null);
  const lines = value.split("\n").length;
  return (
    <div className={`flex min-h-[60vh] overflow-hidden rounded-md border border-surface-200 bg-surface-50 font-mono text-[13px] leading-6 dark:border-surface-800 dark:bg-surface-900 ${className ?? ""}`}>
      <div ref={gutter} aria-hidden className="select-none overflow-hidden border-r border-surface-200 bg-surface-100/60 px-2 py-3 text-right text-surface-400 dark:border-surface-800 dark:bg-surface-950/40">
        {Array.from({ length: lines }, (_, i) => (
          <div key={i}>{i + 1}</div>
        ))}
      </div>
      <textarea
        aria-label={t("source.label")}
        value={value}
        readOnly={readOnly}
        spellCheck={false}
        wrap="off"
        onScroll={(e) => {
          if (gutter.current) gutter.current.scrollTop = e.currentTarget.scrollTop;
        }}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== "Tab" || readOnly) return;
          e.preventDefault();
          const el = e.currentTarget;
          const { selectionStart: s, selectionEnd: end } = el;
          const next = `${value.slice(0, s)}  ${value.slice(end)}`;
          onChange(next);
          requestAnimationFrame(() => el.setSelectionRange(s + 2, s + 2));
        }}
        className="min-h-[60vh] flex-1 resize-none bg-transparent px-3 py-3 text-surface-800 outline-none dark:text-surface-100"
        style={{ height: `${Math.max(lines + 4, 20) * 1.5}rem` }}
      />
    </div>
  );
}

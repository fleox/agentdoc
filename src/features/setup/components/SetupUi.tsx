// Building blocks shared by the setup wizard, the access screen and the
// Settings sections: choice cards, stepper, connector fields, folder
// picker, step footer.

import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { ArrowLeft, ArrowRight, Check, CheckCircle2, FolderOpen } from "lucide-react";
import { Button, Checkbox, FormField, Input, Select } from "../../../components/ui";
import { isLocalFolderSupported, pickLocalFolder, saveFolderHandle } from "../../../shared/git";
import { cn } from "../../../shared/lib/utils";
import { toast } from "../../../shared/lib/toast";
import type { FieldDef } from "../services/locations";

export interface Choice<T extends string> {
  id: T;
  icon: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  badge?: ReactNode;
  disabled?: boolean;
}

export function ChoiceCards<T extends string>({ choices, value, onChange, columns = 2 }: { choices: Choice<T>[]; value: T; onChange(id: T): void; columns?: 1 | 2 | 3 }) {
  return (
    <div className={cn("grid gap-2", columns === 2 && "sm:grid-cols-2", columns === 3 && "sm:grid-cols-3")} role="radiogroup">
      {choices.map((c) => {
        const active = c.id === value;
        return (
          <button
            key={c.id}
            type="button"
            role="radio"
            aria-checked={active}
            disabled={c.disabled}
            onClick={() => onChange(c.id)}
            className={cn(
              "group relative flex items-start gap-3 rounded-lg border p-3 text-left transition-all disabled:cursor-not-allowed disabled:opacity-50",
              active
                ? "border-surface-900 bg-surface-50 ring-1 ring-surface-900 dark:border-white dark:bg-surface-800/60 dark:ring-white"
                : "border-surface-200 hover:border-surface-300 hover:bg-surface-50 dark:border-surface-700 dark:hover:border-surface-600 dark:hover:bg-surface-800/40",
            )}
          >
            <span className={cn("mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md [&>svg]:h-4 [&>svg]:w-4", active ? "bg-surface-900 text-white dark:bg-white dark:text-surface-900" : "bg-surface-100 text-surface-600 dark:bg-surface-800 dark:text-surface-300")}>
              {c.icon}
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-center gap-1.5 text-sm font-medium text-surface-900 dark:text-white">
                {c.title}
                {c.badge}
              </span>
              {c.description && <span className="mt-0.5 block text-xs text-surface-500">{c.description}</span>}
            </span>
            <span className={cn("absolute right-2 top-2 text-surface-900 dark:text-white", !active && "hidden")}>
              <CheckCircle2 className="h-4 w-4" />
            </span>
          </button>
        );
      })}
    </div>
  );
}

export function RecommendedBadge() {
  const { t } = useTranslation("setup");
  return <span className="rounded bg-emerald-100 px-1.5 py-px text-2xs font-medium text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-200">{t("recommended")}</span>;
}

export function Stepper({ steps, current }: { steps: { id: string; label: string }[]; current: string }) {
  const index = steps.findIndex((s) => s.id === current);
  return (
    <ol className="flex items-center gap-1.5 overflow-x-auto text-xs">
      {steps.map((s, i) => (
        <li key={s.id} className="flex items-center gap-1.5">
          <span
            className={cn(
              "flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-2xs font-semibold",
              i < index && "bg-emerald-600 text-white",
              i === index && "bg-surface-900 text-white dark:bg-white dark:text-surface-900",
              i > index && "bg-surface-200 text-surface-500 dark:bg-surface-800",
            )}
          >
            {i < index ? <Check className="h-3 w-3" /> : i + 1}
          </span>
          <span className={cn("whitespace-nowrap", i === index ? "font-medium text-surface-900 dark:text-white" : "text-surface-500")}>{s.label}</span>
          {i < steps.length - 1 && <span className="mx-1 h-px w-5 bg-surface-300 dark:bg-surface-700" />}
        </li>
      ))}
    </ol>
  );
}

export function SectionTitle({ children, hint }: { children: ReactNode; hint?: ReactNode }) {
  return (
    <div>
      <h2 className="text-base font-semibold text-surface-900 dark:text-white">{children}</h2>
      {hint && <p className="mt-1 text-sm text-surface-500">{hint}</p>}
    </div>
  );
}

export function StepFooter({ onBack, nextDisabled, nextLabel, nextIcon, busy }: { onBack?: () => void; nextDisabled?: boolean; nextLabel?: ReactNode; nextIcon?: ReactNode; busy?: boolean }) {
  const { t } = useTranslation();
  return (
    <div className="flex items-center justify-between gap-2 border-t border-surface-100 pt-4 dark:border-surface-800">
      {onBack ? (
        <Button variant="ghost" icon={<ArrowLeft />} onClick={onBack}>
          {t("common.back")}
        </Button>
      ) : (
        <span />
      )}
      <Button type="submit" variant="primary" disabled={nextDisabled} loading={busy} icon={nextIcon} trailing={nextIcon ? undefined : <ArrowRight className="h-4 w-4" />}>
        {nextLabel ?? t("common.next")}
      </Button>
    </div>
  );
}

// Connector settings form generated from FieldDefs (labels / help from
// the setup namespace: fields.<key>, fields.<key>Help).
export function ConnectorFields({ fields, value, onChange, idPrefix }: { fields: FieldDef[]; value: Record<string, unknown>; onChange(next: Record<string, unknown>): void; idPrefix: string }) {
  const { t } = useTranslation("setup");
  const set = (key: string, v: unknown) => onChange({ ...value, [key]: v });
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {fields
        .filter((f) => !f.show || f.show(value))
        .map((f) => {
          const id = `${idPrefix}-${f.key}`;
          const help = f.help ? t(`fields.${f.key}Help`) : undefined;
          if (f.type === "checkbox")
            return (
              <div key={f.key} className="sm:col-span-2">
                <Checkbox id={id} label={t(`fields.${f.key}`)} checked={!!value[f.key]} onChange={(e) => set(f.key, e.target.checked)} />
                {help && <p className="ml-6 text-xs text-surface-500">{help}</p>}
              </div>
            );
          return (
            <FormField key={f.key} label={`${t(`fields.${f.key}`)}${f.required ? " *" : ""}`} htmlFor={id} help={help} className={f.key === "siteUrl" || f.key === "token" || f.key === "endpoint" ? "sm:col-span-2" : undefined}>
              {f.type === "select" ? (
                <Select id={id} value={String(value[f.key] ?? f.options?.[0] ?? "")} onChange={(e) => set(f.key, e.target.value)} options={(f.options ?? []).map((o) => ({ value: o, label: o }))} />
              ) : (
                <Input id={id} type={f.type === "password" ? "password" : "text"} autoComplete="off" placeholder={f.placeholder} value={String(value[f.key] ?? "")} onChange={(e) => set(f.key, e.target.value)} />
              )}
            </FormField>
          );
        })}
    </div>
  );
}

// Picks a local folder (File System Access) and stores its handle in
// IndexedDB under `handleKey`.
export function FolderPicker({ handleKey, onPicked, picked }: { handleKey: string; onPicked(name: string): void; picked?: string | null }) {
  const { t } = useTranslation("setup");
  const [busy, setBusy] = useState(false);
  if (!isLocalFolderSupported()) return <p className="text-sm text-amber-700 dark:text-amber-300">{t("folder.unsupported")}</p>;
  return (
    <div className="flex items-center gap-3">
      <Button
        icon={<FolderOpen />}
        loading={busy}
        onClick={async () => {
          setBusy(true);
          try {
            const handle = await pickLocalFolder();
            await saveFolderHandle(handleKey, handle);
            onPicked(handle.name);
          } catch (err) {
            if ((err as Error).name !== "AbortError") toast.error((err as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        {picked ? t("folder.change") : t("folder.pick")}
      </Button>
      {picked && <span className="truncate font-mono text-xs text-surface-600 dark:text-surface-300">{picked}</span>}
    </div>
  );
}

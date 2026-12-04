// Small layout helpers for settings-like forms.
import type { ReactNode } from "react";
import { cn } from "../../shared/lib/utils";

export function FieldRow({ label, help, children, className }: { label: ReactNode; help?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={cn("grid gap-1.5 py-3 sm:grid-cols-[14rem_1fr] sm:gap-6", className)}>
      <div>
        <div className="text-sm font-medium text-surface-800 dark:text-surface-100">{label}</div>
        {help && <div className="mt-0.5 text-xs text-surface-500">{help}</div>}
      </div>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

export function SectionCard({ title, description, children, actions }: { title: ReactNode; description?: ReactNode; children: ReactNode; actions?: ReactNode }) {
  return (
    <section className="rounded-lg border border-surface-200 bg-white dark:border-surface-800 dark:bg-surface-900">
      <header className="flex items-start justify-between gap-3 border-b border-surface-100 px-5 py-3 dark:border-surface-800">
        <div>
          <h2 className="text-sm font-semibold text-surface-900 dark:text-white">{title}</h2>
          {description && <p className="mt-0.5 text-xs text-surface-500">{description}</p>}
        </div>
        {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
      </header>
      <div className="divide-y divide-surface-100 px-5 dark:divide-surface-800">{children}</div>
    </section>
  );
}

export function Note({ tone = "info", title, children, className }: { tone?: "info" | "success" | "warning" | "danger"; title?: ReactNode; children?: ReactNode; className?: string }) {
  const tones = {
    info: "border-blue-200 bg-blue-50 text-blue-900 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-100",
    success: "border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-100",
    warning: "border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-100",
    danger: "border-red-200 bg-red-50 text-red-900 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-100",
  }[tone];
  return (
    <div className={cn("rounded-md border px-3 py-2 text-sm", tones, className)}>
      {title && <div className="font-medium">{title}</div>}
      {children && <div className={cn(title && "mt-0.5", "text-[13px] opacity-90")}>{children}</div>}
    </div>
  );
}

// Error state of a read op (useOpsQuery). An unimplemented engine op
// ("…: not implemented yet") gets a calm "not available yet" message.
import { AlertTriangle, Hammer } from "lucide-react";
import { useTranslation } from "react-i18next";
import { EmptyState } from "./Display";

export function isNotImplemented(error: unknown): boolean {
  return error instanceof Error && /not implemented yet/i.test(error.message);
}

export function OpsErrorState({ error, className }: { error: Error; className?: string }) {
  const { t } = useTranslation();
  const pending = isNotImplemented(error);
  return (
    <EmptyState
      className={className ?? "py-16"}
      icon={pending ? <Hammer /> : <AlertTriangle />}
      title={pending ? t("app.opsPending") : t("common.error")}
      description={<span className="break-words font-mono text-xs">{error.message}</span>}
    />
  );
}

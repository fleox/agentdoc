// Top bar: Publish button with the number of pending changes.
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Rocket } from "lucide-react";
import { Button } from "../../components/ui";
import { useCan } from "../../app/DocsDataContext";
import { paths } from "../../app/paths";
import { usePendingChanges } from "./pending";

export function PublishButton() {
  const { t } = useTranslation("publish");
  const navigate = useNavigate();
  const canPublish = useCan("publish");
  const pending = usePendingChanges().data?.count ?? 0;
  if (!canPublish) return null;
  return (
    <Button size="sm" variant="primary" icon={<Rocket />} onClick={() => navigate(paths.publish())} className="mr-1" title={t("pending", { count: pending })}>
      {t("button")}
      {pending > 0 && <span className="ml-0.5 rounded bg-white/20 px-1 text-2xs tabular-nums dark:bg-black/10">{pending}</span>}
    </Button>
  );
}

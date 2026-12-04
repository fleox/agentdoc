import { useTranslation } from "react-i18next";
import { Sparkles } from "lucide-react";
import { IconButton } from "../../components/ui";
import { emitShellEvent } from "../../app/shellEvents";

export function AssistantToggle() {
  const { t } = useTranslation("assistant");
  return <IconButton label={t("toggle")} icon={<Sparkles />} onClick={() => emitShellEvent("assistant.toggle")} />;
}

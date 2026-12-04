// Settings → Assistant: this browser's Anthropic API key and model.
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Save } from "lucide-react";
import { Button, FieldRow, Input, SectionCard } from "../../components/ui";
import { toast } from "../../shared/lib/toast";
import { DEFAULT_MODEL, loadSettings, saveSettings } from "./settings";

export function AssistantSettingsSection() {
  const { t } = useTranslation("assistant");
  const [s, setS] = useState(loadSettings);
  // Save is enabled once the form differs from what is saved (like General / Docs).
  const [saved, setSaved] = useState(() => JSON.stringify(loadSettings()));
  const dirty = JSON.stringify({ ...s, apiKey: s.apiKey.trim() }) !== saved;
  return (
    <SectionCard
      title={t("settings.title")}
      description={t("settings.hint")}
      actions={
        <Button
          size="sm"
          variant="primary"
          icon={<Save />}
          disabled={!dirty}
          onClick={() => {
            saveSettings(s);
            setSaved(JSON.stringify(loadSettings()));
            toast.success(t("settings.saved"));
          }}
        >
          {t("settings.save")}
        </Button>
      }
    >
      <FieldRow label={t("settings.apiKey")} help={t("settings.apiKeyHelp")}>
        <Input type="password" autoComplete="off" value={s.apiKey} placeholder="sk-ant-…" onChange={(e) => setS({ ...s, apiKey: e.target.value })} />
      </FieldRow>
      <FieldRow label={t("settings.model")} help={t("settings.modelHelp", { model: DEFAULT_MODEL })}>
        <Input className="font-mono text-xs" value={s.model} onChange={(e) => setS({ ...s, model: e.target.value })} />
      </FieldRow>
      <FieldRow label={t("settings.maxTokens")}>
        <Input className="w-32" type="number" min={256} value={String(s.maxTokens)} onChange={(e) => setS({ ...s, maxTokens: Number(e.target.value) || 4096 })} />
      </FieldRow>
    </SectionCard>
  );
}

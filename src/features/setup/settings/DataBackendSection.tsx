// Settings → Data: where the docs project lives (read-only summary), this
// browser's secrets, switching to another docs site.

import { useTranslation } from "react-i18next";
import { Download, LogOut, RefreshCw } from "lucide-react";
import { Button, downloadBlob, FieldRow, SectionCard } from "../../../components/ui";
import { useAppControl } from "../../../app/appControl";
import { useDocsData } from "../../../app/DocsDataContext";
import { confirmDialog } from "../../../components/ui";
import { dataConnectorOf, forgetSecrets, getRuntimeConfig, saveLocalRuntimeConfig } from "../../../lib/runtimeConfig";
import { configJsBlob } from "../services/adminDeploy";

export function DataBackendSection() {
  const { t } = useTranslation("setup");
  const control = useAppControl();
  const { store } = useDocsData();
  const config = getRuntimeConfig();
  if (!config) return null;
  const data = dataConnectorOf(config);
  const where =
    config.backend === "local"
      ? t("content.options.browser.title")
      : data?.connectorId === "git-pages"
        ? data.settings.provider === "gitlab"
          ? `GitLab · ${data.settings.project}@${data.settings.branch}`
          : `GitHub · ${data.settings.owner}/${data.settings.repo}@${data.settings.branch}`
        : data?.connectorId === "local-folder"
          ? t("content.options.local-folder.title")
          : (data?.connectorId ?? "—");
  return (
    <SectionCard title={t("settings.data.title")} description={t("settings.data.description")}>
      <FieldRow label={t("settings.data.backend")}>
        <span className="font-mono text-sm">{config.backend}</span>
        <span className="ml-2 text-xs text-surface-500">({store.kind})</span>
      </FieldRow>
      <FieldRow label={t("settings.data.location")}>
        <span className="text-sm">{where}</span>
        {config.backend === "docs-fs" && config.root && <span className="ml-2 font-mono text-xs text-surface-500">/{config.root}</span>}
      </FieldRow>
      <FieldRow label={t("settings.data.configJs")} help={t("settings.data.configJsHelp")}>
        <Button size="sm" icon={<Download />} onClick={() => downloadBlob("config.js", configJsBlob(config))}>
          config.js
        </Button>
      </FieldRow>
      <FieldRow label={t("settings.data.actions")}>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" icon={<RefreshCw />} onClick={() => void store.refresh()}>
            {t("settings.data.refresh")}
          </Button>
          {config.backend !== "local" && (
            <Button
              size="sm"
              icon={<LogOut />}
              onClick={async () => {
                if (!(await confirmDialog({ title: t("settings.data.forgetTitle"), description: t("settings.data.forgetHint") }))) return;
                forgetSecrets(config);
                control.reconfigure();
              }}
            >
              {t("settings.data.forget")}
            </Button>
          )}
          <Button
            size="sm"
            variant="ghost"
            onClick={async () => {
              if (!(await confirmDialog({ title: t("settings.data.switchTitle"), description: t("settings.data.switchHint") }))) return;
              saveLocalRuntimeConfig(null);
              control.reconfigure();
            }}
          >
            {t("settings.data.switch")}
          </Button>
        </div>
      </FieldRow>
    </SectionCard>
  );
}

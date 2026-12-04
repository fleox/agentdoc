// Settings → Hosting: where the built site is published (connector +
// settings; secrets stay in this browser), test, and the admin itself on
// that host (/admin/ + config.js).

import { useState } from "react";
import { useTranslation } from "react-i18next";
import { CheckCircle2, Download, Rocket, Save, Upload } from "lucide-react";
import { Button, downloadBlob, FieldRow, Input, Note, SectionCard, Select } from "../../../components/ui";
import { useAppControl } from "../../../app/appControl";
import { saveHosting } from "../../../app/hosting";
import { useCan } from "../../../app/DocsDataContext";
import { getHostingSecrets, getRuntimeConfig } from "../../../lib/runtimeConfig";
import { testStorageConnection } from "../../../shared/storage/testConnection";
import { toast } from "../../../shared/lib/toast";
import { ConnectorFields, FolderPicker } from "../components/SetupUi";
import { buildAdminZip, deployAdmin, DEFAULT_ADMIN_FOLDER, uploadConfigJs } from "../services/adminDeploy";
import { HOSTING_FIELDS, HOSTING_OPTIONS, hostingOption, hostingOptionFor, missingRequired, type HostingOptionId } from "../services/locations";

// Comparable form state: empty values count as unset.
function formKey(optionId: string, settings: Record<string, unknown>): string {
  const filled = Object.entries(settings).filter(([, v]) => v !== undefined && v !== null && v !== "");
  return JSON.stringify([optionId, filled.sort(([a], [b]) => a.localeCompare(b))]);
}

export function HostingSection() {
  const { t } = useTranslation("setup");
  const control = useAppControl();
  const canWrite = useCan("settings.write");
  const config = getRuntimeConfig();
  const current = config?.hosting ? hostingOptionFor(config.hosting.connectorId, config.hosting.settings) : hostingOption("none");
  const [optionId, setOptionId] = useState<HostingOptionId>(current.id);
  const [settings, setSettings] = useState<Record<string, unknown>>(() => (config?.hosting ? { ...config.hosting.settings, ...getHostingSecrets(config) } : {}));
  const [folder, setFolder] = useState(DEFAULT_ADMIN_FOLDER);
  const [busy, setBusy] = useState<string | null>(null);
  const [test, setTest] = useState<{ ok: boolean; detail: string } | null>(null);
  // Save is enabled once the form differs from what is saved (like General / Docs).
  const [saved, setSaved] = useState(() => formKey(current.id, settings));
  if (!config) return null;
  const dirty = formKey(optionId, settings) !== saved;
  const option = hostingOption(optionId);
  const fields = optionId === "none" ? [] : HOSTING_FIELDS[optionId];
  const missing = missingRequired(fields, settings);
  const target = option.connectorId ? { connectorId: option.connectorId, settings: { ...option.preset, ...settings } } : null;

  const save = () => {
    saveHosting(config, target);
    setSaved(formKey(optionId, settings));
    toast.success(t("settings.hosting.saved"));
    control.reconfigure();
  };
  const run = async (id: string, work: () => Promise<void>) => {
    setBusy(id);
    try {
      await work();
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-4">
      <SectionCard
        title={t("settings.hosting.title")}
        description={t("settings.hosting.description")}
        actions={
          canWrite ? (
            <Button size="sm" variant="primary" icon={<Save />} disabled={!dirty || missing.length > 0} onClick={save}>
              {t("settings.hosting.save")}
            </Button>
          ) : undefined
        }
      >
        <FieldRow label={t("settings.hosting.target")}>
          <Select
            value={optionId}
            disabled={!canWrite}
            onChange={(e) => {
              const id = e.target.value as HostingOptionId;
              setOptionId(id);
              setSettings({ ...hostingOption(id).preset });
              setTest(null);
            }}
            options={HOSTING_OPTIONS.map((o) => ({ value: o.id, label: t(`hosting.options.${o.id}.title`) }))}
          />
        </FieldRow>
        {optionId !== "none" && (
          <div className="space-y-3 py-3">
            {optionId === "local-folder" && <FolderPicker handleKey="publish-target" picked={(settings.folderName as string) ?? null} onPicked={(folderName) => setSettings({ ...settings, folderName })} />}
            <ConnectorFields idPrefix="settings-hosting" fields={fields} value={settings} onChange={setSettings} />
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                icon={<CheckCircle2 />}
                loading={busy === "test"}
                disabled={!target || missing.length > 0}
                onClick={() => void run("test", async () => setTest(await testStorageConnection(target!.connectorId, target!.settings)))}
              >
                {t("settings.hosting.test")}
              </Button>
            </div>
            {test && <Note tone={test.ok ? "success" : "danger"}>{test.detail}</Note>}
          </div>
        )}
      </SectionCard>
      {config.hosting && (
        <SectionCard title={t("settings.admin.title")} description={t("settings.admin.description")}>
          <FieldRow label={t("hosting.folder")} help={t("hosting.folderHelp")}>
            <Input className="max-w-[12rem]" value={folder} onChange={(e) => setFolder(e.target.value)} />
          </FieldRow>
          <FieldRow label={t("settings.admin.actions")}>
            <div className="flex flex-wrap gap-2">
              {config.hosting.connectorId === "browser-mirror" ? (
                <Button size="sm" icon={<Download />} loading={busy === "zip"} onClick={() => void run("zip", async () => downloadBlob("agentdoc-admin.zip", await buildAdminZip(config)))}>
                  {t("settings.admin.zip")}
                </Button>
              ) : (
                <>
                  <Button
                    size="sm"
                    icon={<Rocket />}
                    loading={busy === "deploy"}
                    onClick={() =>
                      void run("deploy", async () => {
                        const res = await deployAdmin({ connectorId: config.hosting!.connectorId, settings: { ...config.hosting!.settings, ...getHostingSecrets(config) } }, folder, config);
                        toast.success(t("settings.admin.deployed", { url: res.url ?? folder }));
                      })
                    }
                  >
                    {t("settings.admin.deploy")}
                  </Button>
                  <Button
                    size="sm"
                    icon={<Upload />}
                    loading={busy === "config"}
                    onClick={() =>
                      void run("config", async () => {
                        await uploadConfigJs({ connectorId: config.hosting!.connectorId, settings: { ...config.hosting!.settings, ...getHostingSecrets(config) } }, folder, config);
                        toast.success(t("settings.admin.configUploaded"));
                      })
                    }
                  >
                    {t("settings.admin.uploadConfig")}
                  </Button>
                </>
              )}
            </div>
          </FieldRow>
        </SectionCard>
      )}
    </div>
  );
}

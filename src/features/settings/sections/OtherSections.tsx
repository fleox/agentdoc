// Users (who can do what) and the danger zone (export, reset).
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Download, RotateCcw, Trash2 } from "lucide-react";
import { Avatar, Badge, Button, confirmDialog, downloadBlob, FieldRow, SectionCard } from "../../../components/ui";
import { useAuth } from "../../../app/AuthContext";
import { useAppControl } from "../../../app/appControl";
import { errorMessage, useDocsData, useOps } from "../../../app/DocsDataContext";
import { exportDocusaurus } from "../../../ops/importExport";
import { PERMISSIONS } from "../../../ops/context";
import { USER_ROLES, type DocUser } from "../../../core/types";
import { getRuntimeConfig, saveLocalRuntimeConfig } from "../../../lib/runtimeConfig";
import { clearLocalStore } from "../../../data/local";
import { resetDataStore } from "../../../data";
import { toast } from "../../../shared/lib/toast";

export function UsersSection() {
  const { t } = useTranslation("settings");
  const auth = useAuth();
  const { store } = useDocsData();
  let users: DocUser[] = [];
  try {
    users = store.list("users") as unknown as DocUser[];
  } catch {
    users = [];
  }
  return (
    <div className="space-y-4">
      <SectionCard title={t("users.title")} description={t(`users.hint.${auth.backend}`, { defaultValue: t("users.hint.default") })}>
        <FieldRow label={t("users.you")}>
          <div className="flex items-center gap-2">
            <Avatar name={auth.user.name} src={auth.user.avatarUrl} />
            <div>
              <div className="text-sm font-medium">{auth.user.name}</div>
              <div className="text-xs text-surface-500">{auth.user.email}</div>
            </div>
            <Badge color="blue">{t(`roles.${auth.role}`, { ns: "translation" })}</Badge>
          </div>
        </FieldRow>
        {users.length > 0 && (
          <FieldRow label={t("users.listed")} help={t("users.listedHelp")}>
            <ul className="space-y-1">
              {users.map((u) => (
                <li key={u.id} className="flex items-center gap-2 text-sm">
                  <Avatar name={u.name} size="sm" /> {u.name} <span className="text-xs text-surface-500">{u.email}</span> <Badge>{u.role}</Badge>
                </li>
              ))}
            </ul>
          </FieldRow>
        )}
      </SectionCard>
      <SectionCard title={t("users.roles")}>
        <div className="overflow-x-auto py-3">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-left text-surface-500">
                <th className="py-1 font-medium">{t("users.permission")}</th>
                {USER_ROLES.map((r) => (
                  <th key={r} className="py-1 font-medium">
                    {t(`roles.${r}`, { ns: "translation" })}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[...PERMISSIONS.admin].map((a) => (
                <tr key={a} className="border-t border-surface-100 dark:border-surface-800">
                  <td className="py-1 font-mono">{a}</td>
                  {USER_ROLES.map((r) => (
                    <td key={r} className="py-1">
                      {PERMISSIONS[r].has(a) ? "✓" : "—"}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>
    </div>
  );
}

export function DangerSection() {
  const { t } = useTranslation("settings");
  const ctx = useOps();
  const { store } = useDocsData();
  const control = useAppControl();
  const [busy, setBusy] = useState(false);
  const config = getRuntimeConfig();
  return (
    <SectionCard title={t("danger.title")} description={t("danger.hint")}>
      <FieldRow label={t("danger.export")} help={t("danger.exportHelp")}>
        <Button
          size="sm"
          icon={<Download />}
          loading={busy}
          onClick={async () => {
            setBusy(true);
            try {
              const files = await exportDocusaurus(ctx, { format: "docusaurus" });
              const zip = new (await import("jszip")).default(); // loaded on demand
              for (const [path, content] of files) zip.file(path, content);
              downloadBlob("docusaurus-project.zip", await zip.generateAsync({ type: "blob", compression: "DEFLATE" }));
            } catch (err) {
              toast.error(errorMessage(err));
            } finally {
              setBusy(false);
            }
          }}
        >
          {t("danger.exportButton")}
        </Button>
      </FieldRow>
      <FieldRow label={t("danger.reset")} help={t("danger.resetHelp")}>
        <Button
          size="sm"
          icon={<RotateCcw />}
          onClick={async () => {
            if (!(await confirmDialog({ title: t("danger.resetTitle"), description: t("danger.resetHelp"), danger: true }))) return;
            saveLocalRuntimeConfig(null);
            control.reconfigure();
          }}
        >
          {t("danger.resetButton")}
        </Button>
      </FieldRow>
      {config?.backend === "local" && (
        <FieldRow label={t("danger.wipe")} help={t("danger.wipeHelp")}>
          <Button
            size="sm"
            variant="danger"
            icon={<Trash2 />}
            onClick={async () => {
              if (!(await confirmDialog({ title: t("danger.wipeTitle"), description: t("danger.wipeHelp"), danger: true, confirmLabel: t("danger.wipeButton") }))) return;
              store.close?.();
              resetDataStore();
              await clearLocalStore().catch(() => undefined);
              saveLocalRuntimeConfig(null);
              control.reconfigure();
            }}
          >
            {t("danger.wipeButton")}
          </Button>
        </FieldRow>
      )}
    </SectionCard>
  );
}

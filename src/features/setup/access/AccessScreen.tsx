// `loginScreen` slot: store.identity() is null on this browser — the git
// token of the docs repo is missing (docs-fs on GitHub / GitLab, like
// cms-ia GitAccessPage), the local folder must be re-granted, or the
// journal's connector secrets are missing.

import { useState } from "react";
import { useTranslation } from "react-i18next";
import { FolderOpen, KeyRound } from "lucide-react";
import { Button, Card, FormField, Input, Note } from "../../../components/ui";
import { useAppControl } from "../../../app/appControl";
import { CenteredScreen } from "../../../app/App";
import { resetDataStore } from "../../../data";
import { dataConnectorOf, getRuntimeConfig, saveLocalRuntimeConfig, setConnectorSecrets, setGitToken } from "../../../lib/runtimeConfig";
import { ensureFolderPermission, loadFolderHandle } from "../../../shared/git";
import { testStorageConnection } from "../../../shared/storage/testConnection";
import { CONNECTOR_SECRET_FIELDS } from "../../../data/journal/access";

export function AccessScreen({ onSignedIn }: { onSignedIn(): void }) {
  const { t } = useTranslation("setup");
  const control = useAppControl();
  const config = getRuntimeConfig();
  const data = config ? dataConnectorOf(config) : null;
  const [token, setToken] = useState("");
  const [secrets, setSecrets] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!config || !data) return null;
  const isGit = data.connectorId === "git-pages";
  const isFolder = data.connectorId === "local-folder";
  const where = isGit ? (data.settings.provider === "gitlab" ? String(data.settings.project) : `${data.settings.owner}/${data.settings.repo}`) : data.connectorId;
  const secretFields = !isGit && !isFolder ? CONNECTOR_SECRET_FIELDS[data.connectorId] ?? [] : [];

  const done = () => {
    resetDataStore();
    onSignedIn();
  };

  const submitToken = async () => {
    setBusy(true);
    setError(null);
    const res = await testStorageConnection("git-pages", { ...data.settings, token: token.trim() }, { ignore: ["siteUrl"] });
    setBusy(false);
    if (!res.ok) return setError(res.detail);
    setGitToken(data.settings, token.trim());
    done();
  };

  const reconnectFolder = async () => {
    setBusy(true);
    setError(null);
    try {
      const handle = await loadFolderHandle(String(data.settings.handleKey || "data-folder"));
      if (!handle || !(await ensureFolderPermission(handle, true))) throw new Error(t("access.folderDenied"));
      done();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <CenteredScreen>
      <Card className="w-full max-w-md">
        <form
          data-form-type="other"
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (isGit) void submitToken();
            else if (isFolder) void reconnectFolder();
            else {
              setConnectorSecrets(config, secrets);
              done();
            }
          }}
        >
          <div className="flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-surface-500" />
            <h1 className="text-base font-semibold">{t("access.title")}</h1>
          </div>
          <p className="text-sm text-surface-500">{isGit ? t("access.gitHint", { repo: where }) : isFolder ? t("access.folderHint") : t("access.secretsHint")}</p>
          {isGit && (
            <FormField label={t("fields.token")} htmlFor="access-token" help={t("fields.tokenHelp")}>
              <Input id="access-token" type="password" autoComplete="off" autoFocus value={token} onChange={(e) => setToken(e.target.value)} />
            </FormField>
          )}
          {secretFields.map((k) => (
            <FormField key={k} label={t(`fields.${k}`, { defaultValue: k })} htmlFor={`access-${k}`}>
              <Input id={`access-${k}`} type="password" autoComplete="off" value={secrets[k] ?? ""} onChange={(e) => setSecrets({ ...secrets, [k]: e.target.value })} />
            </FormField>
          ))}
          {error && <Note tone="danger">{error}</Note>}
          <Button type="submit" variant="primary" className="w-full" loading={busy} disabled={isGit && !token.trim()} icon={isFolder ? <FolderOpen /> : <KeyRound />}>
            {isFolder ? t("access.reconnect") : t("access.continue")}
          </Button>
          <button
            type="button"
            className="w-full text-center text-xs text-surface-500 hover:underline"
            onClick={() => {
              saveLocalRuntimeConfig(null);
              control.reconfigure();
            }}
          >
            {t("access.otherSite")}
          </button>
        </form>
      </Card>
    </CenteredScreen>
  );
}

// Versions: the current docs + released snapshots (versioned_docs/).
// Create = snapshot of the current docs (confirm), labels / banners /
// badges, which version is "latest", delete.
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Camera, GitBranch, Star, Trash2 } from "lucide-react";
import { Badge, Button, Checkbox, confirmDialog, EmptyState, FormField, Input, Modal, Note, OpsErrorState, PageHeader, Select, Spinner, Table, TBody, Td, Th, THead, Tr } from "../../components/ui";
import { runOp, useCan, useDocs, useOps, useOpsQuery, useScope, useSiteConfig } from "../../app/DocsDataContext";
import { createVersion, deleteVersion, listVersions, updateVersion } from "../../ops/versions";
import { updateSiteConfig } from "../../ops/site";
import { CURRENT_VERSION, type VersionDef } from "../../core/types";
import { toast } from "../../shared/lib/toast";

export function VersionsPage() {
  const { t } = useTranslation("versions");
  const ctx = useOps();
  const canWrite = useCan("versions.write");
  const [, setScope] = useScope();
  const versions = useOpsQuery((c) => listVersions(c));
  const site = useSiteConfig().data;
  const [creating, setCreating] = useState(false);
  const released = (versions.data ?? []).filter((v) => v.name !== CURRENT_VERSION);
  const latest = site?.docs.lastVersion ?? released[0]?.name ?? CURRENT_VERSION;
  const patch = (name: string, p: Partial<VersionDef>) => runOp(() => updateVersion(ctx, name, p));

  return (
    <div>
      <PageHeader
        icon={<GitBranch />}
        title={t("title")}
        description={t("subtitle")}
        actions={
          canWrite ? (
            <Button size="sm" variant="primary" icon={<Camera />} onClick={() => setCreating(true)}>
              {t("create")}
            </Button>
          ) : undefined
        }
      />
      <div className="mx-auto max-w-5xl space-y-4 p-6">
        {versions.error ? (
          <OpsErrorState error={versions.error} />
        ) : !versions.data ? (
          <Spinner className="mx-auto" />
        ) : (
          <>
            {released.length === 0 && <EmptyState icon={<GitBranch />} title={t("empty.title")} description={t("empty.hint")} />}
            <Table>
              <THead>
                <Tr>
                  <Th>{t("cols.name")}</Th>
                  <Th>{t("cols.label")}</Th>
                  <Th>{t("cols.banner")}</Th>
                  <Th>{t("cols.options")}</Th>
                  <Th />
                </Tr>
              </THead>
              <TBody>
                {[versions.data.find((v) => v.name === CURRENT_VERSION) ?? { id: CURRENT_VERSION, name: CURRENT_VERSION }, ...released].map((v) => (
                  <Tr key={v.name}>
                    <Td>
                      <button type="button" className="font-mono text-sm font-medium hover:underline" onClick={() => setScope({ version: v.name })} title={t("openInEditor")}>
                        {v.name === CURRENT_VERSION ? "current" : v.name}
                      </button>{" "}
                      {v.name === latest && (
                        <Badge color="green">
                          <Star className="mr-0.5 inline h-3 w-3" />
                          {t("latest")}
                        </Badge>
                      )}
                      <div className="font-mono text-2xs text-surface-400">/{v.path ?? (v.name === latest ? "" : v.name === CURRENT_VERSION ? "next" : v.name)}</div>
                    </Td>
                    <Td>
                      <Input className="h-7 w-40" disabled={!canWrite} defaultValue={v.label ?? ""} placeholder={v.name === CURRENT_VERSION ? "Next" : v.name} onBlur={(e) => e.target.value !== (v.label ?? "") && void patch(v.name, { label: e.target.value || undefined })} />
                    </Td>
                    <Td>
                      <Select
                        className="h-7 w-36"
                        disabled={!canWrite}
                        value={v.banner ?? "none"}
                        onChange={(e) => void patch(v.name, { banner: e.target.value as VersionDef["banner"] })}
                        options={(["none", "unreleased", "unmaintained"] as const).map((b) => ({ value: b, label: t(`banners.${b}`) }))}
                      />
                    </Td>
                    <Td>
                      <div className="flex flex-col gap-1">
                        <Checkbox label={t("badge")} disabled={!canWrite} checked={v.badge !== false} onChange={(e) => void patch(v.name, { badge: e.target.checked })} />
                        <Checkbox label={t("noIndex")} disabled={!canWrite} checked={!!v.noIndex} onChange={(e) => void patch(v.name, { noIndex: e.target.checked })} />
                      </div>
                    </Td>
                    <Td className="w-40 text-right">
                      {canWrite && v.name !== latest && (
                        <Button size="xs" variant="ghost" icon={<Star />} onClick={() => void runOp(() => updateSiteConfig(ctx, { docs: { ...(site?.docs ?? {}), lastVersion: v.name } }), { success: t("latestSet", { name: v.name }) })}>
                          {t("makeLatest")}
                        </Button>
                      )}
                      {canWrite && v.name !== CURRENT_VERSION && (
                        <Button
                          size="xs"
                          variant="ghost"
                          icon={<Trash2 />}
                          onClick={async () => {
                            if (await confirmDialog({ title: t("deleteTitle", { name: v.name }), description: t("deleteHint"), danger: true, confirmLabel: t("delete") })) {
                              const res = await runOp(() => deleteVersion(ctx, v.name));
                              if (res) toast.success(t("deleted", { count: res.deletedDocs }));
                            }
                          }}
                        >
                          {t("delete")}
                        </Button>
                      )}
                    </Td>
                  </Tr>
                ))}
              </TBody>
            </Table>
          </>
        )}
      </div>
      {creating && <CreateVersionDialog existing={(versions.data ?? []).map((v) => v.name)} onClose={() => setCreating(false)} />}
    </div>
  );
}

function CreateVersionDialog({ existing, onClose }: { existing: string[]; onClose(): void }) {
  const { t } = useTranslation("versions");
  const ctx = useOps();
  const docs = useDocs({ version: CURRENT_VERSION });
  const [name, setName] = useState("");
  const [label, setLabel] = useState("");
  const [busy, setBusy] = useState(false);
  const taken = existing.includes(name.trim());
  const valid = /^[\w.-]+$/.test(name.trim()) && !taken && name.trim() !== CURRENT_VERSION;
  const submit = async () => {
    if (!valid) return;
    if (!(await confirmDialog({ title: t("confirmTitle", { name: name.trim() }), description: t("confirmHint", { count: docs.data?.length ?? 0 }) }))) return;
    setBusy(true);
    const res = await runOp(() => createVersion(ctx, name.trim(), { label: label.trim() || undefined }));
    setBusy(false);
    if (res) {
      toast.success(t("created", { name: res.version.name, count: res.docs }));
      onClose();
    }
  };
  return (
    <Modal
      open
      onClose={onClose}
      title={t("create")}
      footer={
        <Button variant="primary" icon={<Camera />} loading={busy} disabled={!valid} onClick={() => void submit()}>
          {t("createSubmit")}
        </Button>
      }
    >
      <form
        data-form-type="other"
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <Note tone="info">{t("createHint")}</Note>
        <FormField label={t("fields.name")} htmlFor="v-name" error={taken ? t("taken") : undefined} help={t("fields.nameHelp")}>
          <Input id="v-name" autoFocus className="font-mono" value={name} placeholder="1.0" onChange={(e) => setName(e.target.value)} />
        </FormField>
        <FormField label={t("fields.label")} htmlFor="v-label">
          <Input id="v-label" value={label} placeholder="v1.0" onChange={(e) => setLabel(e.target.value)} />
        </FormField>
      </form>
    </Modal>
  );
}

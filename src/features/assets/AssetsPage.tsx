// Assets: static files and images (drag & drop upload, usage, delete).
import { useMemo, useRef, useState, type DragEvent } from "react";
import { useTranslation } from "react-i18next";
import { Copy, FileIcon, ImageIcon, Images, Search, Trash2, Upload } from "lucide-react";
import { Badge, Button, confirmDialog, Drawer, EmptyState, Input, OpsErrorState, PageHeader, Spinner } from "../../components/ui";
import { assetHref, isImage, useAssetUrl } from "../../components/assets";
import { uploadFiles } from "../../components/AssetPicker";
import { runOp, useCan, useOps, useOpsQuery } from "../../app/DocsDataContext";
import { assetUsage, deleteAsset, listAssets } from "../../ops/assets";
import type { AssetMeta } from "../../core/types";
import { toast } from "../../shared/lib/toast";
import { cn, formatBytes, formatDateTime } from "../../shared/lib/utils";
import { activeLocale } from "../../i18n";
import { Link } from "react-router-dom";
import { paths } from "../../app/paths";

function Thumb({ asset, className }: { asset: AssetMeta; className?: string }) {
  const ctx = useOps();
  const url = useAssetUrl(ctx, asset);
  if (url) return <img src={url} alt="" className={cn("h-full w-full object-contain", className)} />;
  return isImage(asset.mime, asset.path) ? <ImageIcon className="h-7 w-7 text-surface-300" /> : <FileIcon className="h-7 w-7 text-surface-300" />;
}

export function AssetsPage() {
  const { t } = useTranslation("assets");
  const ctx = useOps();
  const canWrite = useCan("assets.write");
  const assets = useOpsQuery((c) => listAssets(c));
  const [query, setQuery] = useState("");
  const [folder, setFolder] = useState("static/img");
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState<AssetMeta | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const list = useMemo(() => (assets.data ?? []).filter((a) => a.path.toLowerCase().includes(query.toLowerCase())).sort((a, b) => a.path.localeCompare(b.path)), [assets.data, query]);
  const total = useMemo(() => (assets.data ?? []).reduce((n, a) => n + a.size, 0), [assets.data]);

  const upload = async (files: File[]) => {
    if (!files.length || !canWrite) return;
    setBusy(true);
    const done = await uploadFiles(ctx, files, folder);
    setBusy(false);
    if (done.length) toast.success(t("uploaded", { count: done.length }));
  };
  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    void upload(Array.from(e.dataTransfer.files));
  };

  return (
    <div className="flex h-full flex-col" onDragOver={(e) => (e.preventDefault(), setDragging(true))} onDragLeave={() => setDragging(false)} onDrop={onDrop}>
      <PageHeader
        icon={<Images />}
        title={t("title")}
        description={assets.data ? t("summary", { count: assets.data.length, size: formatBytes(total) }) : undefined}
        actions={
          canWrite ? (
            <>
              <Input className="h-7 w-40 font-mono text-xs" value={folder} onChange={(e) => setFolder(e.target.value)} aria-label={t("folder")} title={t("folder")} />
              <Button size="sm" variant="primary" icon={<Upload />} loading={busy} onClick={() => input.current?.click()}>
                {t("upload")}
              </Button>
              <input ref={input} type="file" multiple className="hidden" onChange={(e) => (void upload(Array.from(e.target.files ?? [])), (e.target.value = ""))} />
            </>
          ) : undefined
        }
      />
      <div className="border-b border-surface-200 px-6 py-2 dark:border-surface-800">
        <Input icon={<Search />} className="h-7 max-w-xs" placeholder={t("filter")} value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>
      <div className={cn("relative min-h-0 flex-1 overflow-y-auto p-4 sm:p-6", dragging && "bg-accent-50/60 dark:bg-accent-500/10")}>
        {dragging && canWrite && (
          <div className="pointer-events-none absolute inset-4 z-10 flex items-center justify-center rounded-xl border-2 border-dashed border-accent-400 text-sm font-medium text-accent-700 dark:text-accent-300">{t("dropHere", { folder })}</div>
        )}
        {assets.error ? (
          <OpsErrorState error={assets.error} />
        ) : !assets.data ? (
          <Spinner className="mx-auto" />
        ) : list.length === 0 ? (
          <EmptyState icon={<Images />} title={t("empty.title")} description={t("empty.hint")} />
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-6">
            {list.map((a) => (
              <button key={a.id} type="button" onClick={() => setSelected(a)} className="group flex flex-col overflow-hidden rounded-lg border border-surface-200 text-left transition hover:border-surface-400 dark:border-surface-800 dark:hover:border-surface-600">
                <span className="flex h-28 items-center justify-center bg-[conic-gradient(at_50%_50%,#f4f4f5_25%,#fff_0_50%,#f4f4f5_0_75%,#fff_0)] bg-[length:16px_16px] dark:bg-none dark:bg-surface-900">
                  <Thumb asset={a} />
                </span>
                <span className="truncate px-2 pt-1.5 text-xs font-medium" title={a.path}>
                  {a.path.split("/").pop()}
                </span>
                <span className="truncate px-2 pb-1.5 font-mono text-2xs text-surface-400">{formatBytes(a.size)}</span>
              </button>
            ))}
          </div>
        )}
      </div>
      {selected && <AssetDrawer asset={selected} canWrite={canWrite} onClose={() => setSelected(null)} />}
    </div>
  );
}

function AssetDrawer({ asset, canWrite, onClose }: { asset: AssetMeta; canWrite: boolean; onClose(): void }) {
  const { t } = useTranslation("assets");
  const ctx = useOps();
  const usage = useOpsQuery((c) => assetUsage(c, asset.id), [asset.id]);
  const href = assetHref(asset);
  const used = usage.data?.length ?? 0;
  return (
    <Drawer
      open
      onClose={onClose}
      title={asset.path.split("/").pop()}
      footer={
        canWrite ? (
          <Button
            variant="danger"
            icon={<Trash2 />}
            onClick={async () => {
              const ok = await confirmDialog({ title: t("deleteTitle"), description: used ? t("deleteUsed", { count: used }) : t("deleteHint"), danger: true });
              if (!ok) return;
              if (await runOp(() => deleteAsset(ctx, asset.id, { force: used > 0 }).then(() => true), { success: t("deleted") })) onClose();
            }}
          >
            {t("delete")}
          </Button>
        ) : undefined
      }
    >
      <div className="space-y-4 p-4 text-sm">
        <div className="flex h-48 items-center justify-center overflow-hidden rounded-md border border-surface-200 bg-surface-50 dark:border-surface-800 dark:bg-surface-950">
          <Thumb asset={asset} />
        </div>
        <dl className="grid grid-cols-[6rem_1fr] gap-y-1.5 text-xs">
          <dt className="text-surface-500">{t("meta.path")}</dt>
          <dd className="break-all font-mono">{asset.path}</dd>
          <dt className="text-surface-500">{t("meta.type")}</dt>
          <dd>{asset.mime}</dd>
          <dt className="text-surface-500">{t("meta.size")}</dt>
          <dd>{formatBytes(asset.size)}</dd>
          <dt className="text-surface-500">{t("meta.updated")}</dt>
          <dd>{formatDateTime(asset.updatedAt, activeLocale())}</dd>
        </dl>
        <div>
          <p className="mb-1 text-xs font-medium text-surface-500">{t("markdown")}</p>
          <div className="flex items-center gap-2">
            <code className="min-w-0 flex-1 truncate rounded bg-surface-100 px-2 py-1 text-xs dark:bg-surface-800">![]({href})</code>
            <Button
              size="xs"
              icon={<Copy />}
              onClick={() => {
                void navigator.clipboard?.writeText(`![](${href})`);
                toast.success(t("copied"));
              }}
            >
              {t("copy")}
            </Button>
          </div>
        </div>
        <div>
          <p className="mb-1 text-xs font-medium text-surface-500">
            {t("usage")} {usage.data && <Badge>{used}</Badge>}
          </p>
          {usage.error ? (
            <p className="text-xs text-surface-400">{usage.error.message}</p>
          ) : used === 0 ? (
            <p className="text-xs text-surface-400">{t("unused")}</p>
          ) : (
            <ul className="space-y-1">
              {usage.data!.map((u) => (
                <li key={u.storeId}>
                  <Link to={paths.editDoc(u.storeId)} className="text-xs text-accent-700 hover:underline dark:text-accent-300">
                    {u.title}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </Drawer>
  );
}

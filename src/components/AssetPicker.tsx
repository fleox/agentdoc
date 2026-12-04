// Modal to pick (or upload) an asset — used by the editor's image block
// and the settings (favicon, logo).
import { useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { FileIcon, ImageIcon, Search, Upload } from "lucide-react";
import type { AssetMeta } from "../core/types";
import { listAssets, uploadAsset } from "../ops/assets";
import { errorMessage, useOps, useOpsQuery } from "../app/DocsDataContext";
import { toast } from "../shared/lib/toast";
import { cn, formatBytes } from "../shared/lib/utils";
import { Button, Input, Modal, OpsErrorState } from "./ui";
import { isImage, useAssetUrl } from "./assets";

function Thumb({ asset }: { asset: AssetMeta }) {
  const ctx = useOps();
  const url = useAssetUrl(ctx, asset);
  if (url) return <img src={url} alt="" className="h-full w-full object-contain" />;
  return isImage(asset.mime, asset.path) ? <ImageIcon className="h-6 w-6 text-surface-400" /> : <FileIcon className="h-6 w-6 text-surface-400" />;
}

export async function uploadFiles(ctx: ReturnType<typeof useOps>, files: File[], folder = "static/img"): Promise<AssetMeta[]> {
  const out: AssetMeta[] = [];
  for (const file of files) {
    try {
      const safe = file.name.replace(/[^\w.-]+/g, "-").toLowerCase();
      out.push(await uploadAsset(ctx, { path: `${folder.replace(/\/+$/, "")}/${safe}`, bytes: new Uint8Array(await file.arrayBuffer()), mime: file.type || undefined }));
    } catch (err) {
      toast.error(errorMessage(err));
    }
  }
  return out;
}

export function AssetPicker({ open, onClose, onPick, imagesOnly = true }: { open: boolean; onClose(): void; onPick(asset: AssetMeta): void; imagesOnly?: boolean }) {
  const { t } = useTranslation();
  const ctx = useOps();
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const assets = useOpsQuery((c) => listAssets(c));
  const list = useMemo(
    () => (assets.data ?? []).filter((a) => (!imagesOnly || isImage(a.mime, a.path)) && a.path.toLowerCase().includes(query.toLowerCase())),
    [assets.data, imagesOnly, query],
  );
  return (
    <Modal open={open} onClose={onClose} title={t("assetPicker.title")} size="lg">
      <div className="space-y-3">
        <div className="flex gap-2">
          <Input icon={<Search />} placeholder={t("common.search")} value={query} onChange={(e) => setQuery(e.target.value)} className="flex-1" />
          <Button icon={<Upload />} loading={busy} onClick={() => input.current?.click()}>
            {t("assetPicker.upload")}
          </Button>
          <input
            ref={input}
            type="file"
            className="hidden"
            accept={imagesOnly ? "image/*" : undefined}
            onChange={async (e) => {
              const files = Array.from(e.target.files ?? []);
              e.target.value = "";
              if (!files.length) return;
              setBusy(true);
              const [first] = await uploadFiles(ctx, files);
              setBusy(false);
              if (first) onPick(first);
            }}
          />
        </div>
        {assets.error ? (
          <OpsErrorState error={assets.error} />
        ) : list.length === 0 ? (
          <p className="py-10 text-center text-sm text-surface-500">{t("assetPicker.empty")}</p>
        ) : (
          <div className="grid max-h-[50vh] grid-cols-3 gap-2 overflow-y-auto sm:grid-cols-4">
            {list.map((a) => (
              <button
                key={a.id}
                type="button"
                onClick={() => onPick(a)}
                className={cn("group flex flex-col overflow-hidden rounded-md border border-surface-200 text-left hover:border-accent-400 dark:border-surface-700")}
              >
                <span className="flex h-24 items-center justify-center bg-surface-50 dark:bg-surface-800">
                  <Thumb asset={a} />
                </span>
                <span className="truncate px-2 py-1 text-2xs text-surface-600 dark:text-surface-300" title={a.path}>
                  {a.path.split("/").pop()}
                </span>
                <span className="px-2 pb-1 text-2xs text-surface-400">{formatBytes(a.size)}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </Modal>
  );
}

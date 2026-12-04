// Live preview (iframe srcdoc), rebuilt debounced from the unsaved draft,
// with a device width toggle.
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Monitor, Moon, RefreshCw, Smartphone, Sun, Tablet } from "lucide-react";
import { IconButton, OpsErrorState, Spinner } from "../../../components/ui";
import { useOps, useSiteConfig } from "../../../app/DocsDataContext";
import { cn } from "../../../shared/lib/utils";
import { useTheme } from "../../../app/theme";
import { buildPreviewHtml, type DraftPatch } from "../preview";

const WIDTHS = { desktop: "100%", tablet: "768px", mobile: "390px" } as const;
type Device = keyof typeof WIDTHS;

export function PreviewPane({ storeId, version, locale, patch, className }: { storeId: string; version?: string; locale?: string; patch?: DraftPatch; className?: string }) {
  const { t } = useTranslation("editor");
  const ctx = useOps();
  const site = useSiteConfig().data;
  const [html, setHtml] = useState<string | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const [busy, setBusy] = useState(false);
  const [device, setDevice] = useState<Device>("desktop");
  const [nonce, setNonce] = useState(0);
  const adminTheme = useTheme().theme;
  const [colorMode, setColorMode] = useState<"light" | "dark">(adminTheme);
  useEffect(() => setColorMode(adminTheme), [adminTheme]);
  const seq = useRef(0);
  const patchKey = patch ? JSON.stringify(patch.doc) : "";

  useEffect(() => {
    const id = ++seq.current;
    const timer = setTimeout(() => {
      setBusy(true);
      buildPreviewHtml(ctx, { storeId, version, locale, patch, baseUrl: site?.baseUrl ?? "/", colorMode })
        .then((h) => {
          if (id !== seq.current) return;
          setHtml(h);
          setError(null);
        })
        .catch((err: Error) => id === seq.current && setError(err))
        .finally(() => id === seq.current && setBusy(false));
    }, 600);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ctx, storeId, version, locale, patchKey, site?.baseUrl, nonce, colorMode]);

  return (
    <div className={cn("flex min-h-0 flex-col bg-surface-100 dark:bg-surface-900", className)}>
      <div className="flex h-9 shrink-0 items-center gap-1 border-b border-surface-200 bg-white px-2 dark:border-surface-800 dark:bg-surface-950">
        <span className="text-xs font-medium text-surface-500">{t("preview.title")}</span>
        {busy && <Spinner size="sm" className="ml-1" />}
        <div className="ml-auto flex items-center gap-0.5">
          {(Object.keys(WIDTHS) as Device[]).map((d) => (
            <IconButton key={d} size="xs" label={t(`preview.${d}`)} active={device === d} icon={d === "desktop" ? <Monitor /> : d === "tablet" ? <Tablet /> : <Smartphone />} onClick={() => setDevice(d)} />
          ))}
          <span className="mx-1 h-4 w-px bg-surface-200 dark:bg-surface-700" />
          <IconButton size="xs" label={colorMode === "dark" ? t("preview.light") : t("preview.dark")} icon={colorMode === "dark" ? <Sun /> : <Moon />} onClick={() => setColorMode((m) => (m === "dark" ? "light" : "dark"))} />
          <IconButton size="xs" label={t("preview.refresh")} icon={<RefreshCw />} onClick={() => setNonce((n) => n + 1)} />
        </div>
      </div>
      <div className="flex min-h-0 flex-1 justify-center overflow-auto p-2">
        {error && !html ? (
          <OpsErrorState error={error} />
        ) : html ? (
          <iframe title={t("preview.title")} sandbox="allow-scripts allow-popups" srcDoc={html} className="h-full min-h-[60vh] rounded border border-surface-200 bg-white shadow-sm dark:border-surface-800" style={{ width: WIDTHS[device], maxWidth: "100%" }} />
        ) : (
          <Spinner className="mt-10" />
        )}
      </div>
    </div>
  );
}

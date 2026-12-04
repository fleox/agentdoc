// Always mounted in the signed-in shell (slot globalOverlays): installs the
// extension runtime (+ the admin UI kit / hooks), loads the project's enabled
// extensions and keeps them in sync with the store (install / enable /
// uninstall from this tab, another tab or another user), plugs the loader
// into every build of this tab (publish, preview) and applies the site's
// accent color to the admin. Safe mode (?safe=1 or Shift held at boot)
// loads nothing and shows a banner.

import { useEffect, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { ShieldAlert } from "lucide-react";
import { useDocsData } from "../../app/DocsDataContext";
import { adminAccentVars } from "../../appearance/css";
import { setExtensionSync } from "../../extensions/assets";
import { isSafeMode } from "../../extensions/safeMode";
import { getAppearance } from "../../ops/appearance";

// The runtime, loader and registry are a lazy chunk (extensionHostRuntime):
// they carry the whole engine and the renderer.
type HostModule = typeof import("./extensionHostRuntime");
let hostPromise: Promise<HostModule> | null = null;

function loadHost(): Promise<HostModule> {
  hostPromise ??= import("./extensionHostRuntime").then((m) => {
    m.setupHost();
    return m;
  });
  return hostPromise;
}

export function ExtensionHost() {
  const { t } = useTranslation("customize");
  const { store, ctx, revision } = useDocsData();
  const safe = useMemo(() => isSafeMode(), []);

  useEffect(() => {
    let cancelled = false;
    let stop: (() => void) | null = null;
    // Builds started before the chunk is loaded wait for it (same site as the CLI).
    setExtensionSync(async (s) => void (await (await loadHost()).syncExtensions(s as typeof store, { safeMode: safe })));
    void loadHost().then(
      (host) => {
        if (cancelled) return;
        void host.syncExtensions(store, { safeMode: safe });
        stop = host.watchExtensions(store, { safeMode: safe });
      },
      (err: unknown) => console.error("Extension runtime could not be loaded", err),
    );
    return () => {
      cancelled = true;
      stop?.();
      setExtensionSync(null);
    };
  }, [store, safe]);

  const accent = useMemo(() => {
    try {
      return getAppearance(ctx).explicit.accent;
    } catch {
      return undefined;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ctx, revision]);

  useEffect(() => {
    if (!accent) return;
    const root = document.documentElement;
    const vars = adminAccentVars(accent);
    for (const [k, v] of Object.entries(vars)) root.style.setProperty(k, v);
    return () => {
      for (const k of Object.keys(vars)) root.style.removeProperty(k);
    };
  }, [accent]);

  if (!safe) return null;
  return (
    <div role="status" className="fixed bottom-3 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900 shadow dark:border-amber-500/40 dark:bg-amber-950 dark:text-amber-100">
      <ShieldAlert className="h-4 w-4" />
      {t("safeMode")}
    </div>
  );
}

// Always mounted in the signed-in shell (slot globalOverlays): installs the
// extension runtime (+ the admin UI kit / hooks), loads the project's enabled
// extensions and keeps them in sync with the store (install / enable /
// uninstall from this tab, another tab or another user), plugs the loader
// into every build of this tab (publish, preview) and applies the site's
// accent color to the admin. Safe mode (?safe=1 or Shift held at boot)
// loads nothing and shows a banner.

import "../../extensions/runtime";
import { useEffect, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { ShieldAlert } from "lucide-react";
import { getFeatures, registerFeatures } from "../../app/featureRegistry";
import { useDocsData } from "../../app/DocsDataContext";
import { adminAccentVars } from "../../appearance/css";
import { installAdminRuntime } from "../../extensions/adminRuntime";
import { setExtensionSync } from "../../extensions/assets";
import { isSafeMode, syncExtensions, watchExtensions } from "../../extensions/loader";
import { setFeatureRegistrar, type ExternalFeature } from "../../extensions/registry";
import { getAppearance } from "../../ops/appearance";
import type { Feature } from "../types";

function toFeature(f: ExternalFeature): Feature {
  return {
    id: f.id,
    routes: (f.routes ?? []) as Feature["routes"],
    ...(f.navItems ? { navItems: f.navItems as unknown as Feature["navItems"] } : {}),
    i18n: { en: f.i18n?.en ?? {}, ...(f.i18n?.fr ? { fr: f.i18n.fr } : {}) },
    ...(f.slots ? { slots: f.slots as Feature["slots"] } : {}),
  };
}

let hostReady = false;

function setupHost(): void {
  if (hostReady) return;
  hostReady = true;
  installAdminRuntime();
  setFeatureRegistrar((ext) => {
    const feature = toFeature(ext);
    registerFeatures([...getFeatures().filter((f) => f.id !== ext.id), feature]);
    return () => registerFeatures(getFeatures().filter((f) => f !== feature));
  });
}

export function ExtensionHost() {
  const { t } = useTranslation("customize");
  const { store, ctx, revision } = useDocsData();
  const safe = useMemo(() => isSafeMode(), []);

  useEffect(() => {
    setupHost();
    setExtensionSync(async (s) => void (await syncExtensions(s as typeof store, { safeMode: safe })));
    void syncExtensions(store, { safeMode: safe });
    const stop = watchExtensions(store, { safeMode: safe });
    return () => {
      stop();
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

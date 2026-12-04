// The heavy half of ExtensionHost, loaded on demand (its own chunk): the
// extension runtime (`@agent-doc/runtime`: the whole engine, the built-in
// themes, the renderer helpers), the admin UI kit / hooks, the loader and
// the registry. Keeping it out of the admin's main chunk is why
// ExtensionHost imports this file dynamically.

import "../../extensions/runtime";
import { getFeatures, registerFeatures } from "../../app/featureRegistry";
import { installAdminRuntime } from "../../extensions/adminRuntime";
import { setFeatureRegistrar, type ExternalFeature } from "../../extensions/registry";
import type { Feature } from "../types";

export { syncExtensions, watchExtensions } from "../../extensions/loader";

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

/** Installs the admin runtime and the feature registrar (once per tab). */
export function setupHost(): void {
  if (hostReady) return;
  hostReady = true;
  installAdminRuntime();
  setFeatureRegistrar((ext) => {
    const feature = toFeature(ext);
    registerFeatures([...getFeatures().filter((f) => f.id !== ext.id), feature]);
    return () => registerFeatures(getFeatures().filter((f) => f !== feature));
  });
}

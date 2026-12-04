import { createContext, useContext } from "react";

// App control (setup wizard / Settings → "reconfigure"): re-reads the
// runtime config and reboots the data layer.
export interface AppControl {
  reconfigure(): void;
}

export const AppControlContext = createContext<AppControl>({ reconfigure: () => window.location.reload() });

export function useAppControl(): AppControl {
  return useContext(AppControlContext);
}

import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import { App } from "./app/App";
import { registerFeatures } from "./app/featureRegistry";
import { FEATURES } from "./features";
import { trackSafeModeKey } from "./extensions/safeMode";

// Holding Shift while the admin boots = safe mode (no extension is loaded).
trackSafeModeKey();

registerFeatures(FEATURES);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

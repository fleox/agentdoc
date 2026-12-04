// The assistant's global overlay: owns the open state (toggle event,
// remembered per tab) and loads the panel — Claude runtime + the AI tool
// catalog + the publish engine — only the first time it opens.
import { lazy, Suspense, useEffect, useState } from "react";
import { useShellEvent } from "../../app/shellEvents";

const OPEN_KEY = "agentdoc.assistantOpen";
const AssistantPanel = lazy(async () => ({ default: (await import("./AssistantPanel")).AssistantPanel }));

function readOpen(): boolean {
  try {
    return sessionStorage.getItem(OPEN_KEY) === "1";
  } catch {
    return false;
  }
}

export function AssistantHost() {
  const [open, setOpen] = useState(readOpen);
  const [loaded, setLoaded] = useState(open);
  useShellEvent("assistant.toggle", () => setOpen((o) => !o));
  useEffect(() => {
    if (open) setLoaded(true);
    try {
      sessionStorage.setItem(OPEN_KEY, open ? "1" : "0");
    } catch {
      // Not persisted.
    }
  }, [open]);
  if (!loaded) return null;
  return (
    <Suspense fallback={null}>
      <AssistantPanel open={open} onClose={() => setOpen(false)} />
    </Suspense>
  );
}

// Safe mode of the admin (`?safe=1`, `#/?safe=1`, or Shift held while the
// admin boots): no extension is loaded. Dependency-free so the main chunk
// can read it before the extension runtime (a lazy chunk) is loaded.
// Re-exported by ./loader.

let shiftHeldAtBoot = false;

// Call as early as possible (main.tsx): holding Shift while the admin
// loads boots in safe mode.
export function trackSafeModeKey(win: Window = window): () => void {
  const on = (e: KeyboardEvent) => {
    if (e.key === "Shift" || e.shiftKey) shiftHeldAtBoot = true;
  };
  win.addEventListener("keydown", on);
  const t = setTimeout(() => win.removeEventListener("keydown", on), 2500);
  return () => {
    clearTimeout(t);
    win.removeEventListener("keydown", on);
  };
}

export function isSafeMode(loc: Pick<Location, "search" | "hash"> | undefined = typeof location !== "undefined" ? location : undefined): boolean {
  if (shiftHeldAtBoot) return true;
  if (!loc) return false;
  const hashQuery = loc.hash.includes("?") ? loc.hash.slice(loc.hash.indexOf("?")) : "";
  return [loc.search, hashQuery].some((q) => {
    const v = new URLSearchParams(q).get("safe");
    return v === "1" || v === "true";
  });
}

// Tests only.
export function resetSafeModeKey(): void {
  shiftHeldAtBoot = false;
}

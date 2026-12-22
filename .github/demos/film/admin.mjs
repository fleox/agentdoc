// The admin footage of the film: the published `agentdoc serve` admin (http://localhost:4173) opened on a
// local project through the browser's private file system (OPFS) and a stubbed directory picker — the same
// code path as "Folder on this computer" — then a short tour with a drawn cursor, recorded by CDP screencast.
//   PROJECT=<project dir> node rec.mjs http://localhost:4173/ admin.mjs <outdir> --size 1600x900
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const STUB = `window.showDirectoryPicker = async () => (await navigator.storage.getDirectory()).getDirectoryHandle("acme-docs", { create: true });
for (const C of [globalThis.FileSystemHandle, globalThis.FileSystemDirectoryHandle, globalThis.FileSystemFileHandle]) if (C) { C.prototype.queryPermission = async () => "granted"; C.prototype.requestPermission = async () => "granted"; }`;

export default async ({ send, navigate, evaluate, sleep, click, moveTo, startRec, stopRec, shot, ensureCursor, key }) => {
  const proj = process.env.PROJECT;
  const files = [];
  (function walk(d) { for (const n of readdirSync(d)) { const p = join(d, n); if (statSync(p).isDirectory()) { if (n !== "preview" && n !== "public") walk(p); } else files.push([relative(proj, p), readFileSync(p).toString("base64")]); } })(proj);
  await send("Emulation.setLocaleOverride", { locale: "en-US" });
  await send("Network.enable");
  await send("Network.setUserAgentOverride", { userAgent: (await evaluate("navigator.userAgent")), acceptLanguage: "en-US", platform: "MacIntel" });
  await send("Page.addScriptToEvaluateOnNewDocument", { source: "Object.defineProperty(navigator, 'languages', { get: () => ['en-US', 'en'] }); Object.defineProperty(navigator, 'language', { get: () => 'en-US' });\n" + STUB });
  await navigate("http://localhost:4173/");
  await evaluate(`(async () => { const files = ${JSON.stringify(files)};
    const root = await navigator.storage.getDirectory();
    try { await root.removeEntry("acme-docs", { recursive: true }); } catch {}
    const top = await root.getDirectoryHandle("acme-docs", { create: true });
    for (const [path, b64] of files) { const parts = path.split("/"); let d = top;
      for (const s of parts.slice(0, -1)) d = await d.getDirectoryHandle(s, { create: true });
      const f = await d.getFileHandle(parts.at(-1), { create: true }); const w = await f.createWritable();
      await w.write(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))); await w.close(); } })()`);
  await navigate("http://localhost:4173/");
  await sleep(2000);
  // Off camera: the setup wizard (Folder on this computer → Decide later → Install).
  const clickText = (t, sel = "button, label, a, [role=button], div, span") => evaluate(`(() => { const el = [...document.querySelectorAll(${JSON.stringify(sel)})].reverse().find((e) => e.textContent.trim().startsWith(${JSON.stringify(t)}) && e.offsetParent); if (!el) throw new Error("not found: " + ${JSON.stringify(t)}); el.click(); })()`);
  await clickText("I understand", "label, span, div, button"); await sleep(300);
  await clickText("Get started", "button"); await sleep(800);
  await clickText("Folder on this computer"); await sleep(500);
  await clickText("Pick a folder", "button"); await sleep(1200);
  await clickText("Next", "button"); await sleep(800);
  await clickText("Decide later"); await sleep(400);
  await clickText("Next", "button"); await sleep(800);
  await clickText("Install", "button"); await sleep(6000);
  await clickText("Open the admin", "button"); await sleep(3000);
  await evaluate("location.hash = '#/docs'"); await sleep(3000);

  // Center of the visible element whose text starts with t.
  const at = (t, sel = "a, button, span, div, li") => evaluate(`(() => { const el = [...document.querySelectorAll(${JSON.stringify(sel)})].reverse().find((e) => e.textContent.trim().startsWith(${JSON.stringify(t)}) && e.offsetParent && e.getBoundingClientRect().width < 900); if (!el) throw new Error("not found: " + ${JSON.stringify(t)}); const r = el.getBoundingClientRect(); return [Math.round(r.x + Math.min(r.width / 2, 60)), Math.round(r.y + r.height / 2)]; })()`);
  const go = async (t, sel, ms = 800, after = 1500) => { const [x, y] = await at(t, sel); await click(x, y, ms); await sleep(after); };

  await ensureCursor(); await evaluate("__curMove(800,450)");
  await startRec(); await sleep(1200);
  await go(process.env.DOC_TITLE || "Receive and verify webhooks", "span", 800, 3200); // the page the agent wrote
  await moveTo(700, 600, 700); await sleep(300);
  await evaluate("document.querySelector('.ProseMirror')?.closest('[class*=overflow]')?.scrollBy({ top: 420, behavior: 'smooth' })"); await sleep(2000);
  await go("Translations", "a", 800, 2600);
  await go("Checks", "a", 700, 2200);
  await go("Settings", "a", 700, 1200);
  await go("Design", "a, button", 600, 1400);
  await go("Ocean", "button", 600, 1300);
  await go("Sunset", "button", 500, 1300);
  await go("Violet", "button", 500, 1500);
  await key("k", "KeyK", 4); await sleep(700);                          // ⌘K
  await evaluate(`(() => { const i = document.activeElement; if (i && i.tagName === "INPUT") { const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set; let s = ""; for (const c of "webhook") { s += c; } set.call(i, s); i.dispatchEvent(new Event("input", { bubbles: true })); } })()`);
  await sleep(2400);
  await stopRec("admin");
  await shot("admin-end.png");
};

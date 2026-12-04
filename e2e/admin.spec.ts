// End-to-end happy path of the admin in a real Chrome (playwright-core, no
// browser download): quick start (this browser) → open a doc → edit → save
// (⌘S) → live preview → publish dry run → ZIP of the site.
//
//   npm run test:e2e                         builds the admin, serves it with `vite preview`
//   E2E_BASE_URL=http://localhost:5180/ npm run test:e2e   against a running dev server
//   CHROME_PATH=/path/to/chrome  E2E_HEADED=1  E2E_SHOTS=dir   (optional)
//
// Not part of `npm test`. Never touches the network beyond the local server
// (the Anthropic API is blocked).

import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, type Browser, type Page } from "playwright-core";
import JSZip from "jszip";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const EDIT = "E2E edit marker";

async function serve(): Promise<{ url: string; close(): Promise<void> }> {
  if (process.env.E2E_BASE_URL) return { url: process.env.E2E_BASE_URL.replace(/\/?$/, "/"), close: async () => {} };
  const vite = await import("vite");
  log("building the admin…");
  await vite.build({ root: ROOT, configFile: join(ROOT, "vite.config.ts"), logLevel: "warn" });
  const server = await vite.preview({ root: ROOT, configFile: join(ROOT, "vite.config.ts"), preview: { port: 0, strictPort: false, open: false }, logLevel: "warn" });
  const url = server.resolvedUrls?.local[0];
  if (!url) throw new Error("vite preview did not report a URL");
  return { url, close: () => new Promise<void>((r) => server.httpServer.close(() => r())) };
}

function log(msg: string) {
  process.stdout.write(`  ${msg}\n`);
}

async function launch(): Promise<Browser> {
  const headless = !process.env.E2E_HEADED;
  if (process.env.CHROME_PATH) return chromium.launch({ executablePath: process.env.CHROME_PATH, headless });
  const mac = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
  try {
    return await chromium.launch({ channel: "chrome", headless });
  } catch {
    return chromium.launch({ executablePath: mac, headless });
  }
}

async function step(name: string, page: Page, fn: () => Promise<void>) {
  const t0 = Date.now();
  try {
    await fn();
    log(`✓ ${name} (${Date.now() - t0} ms)`);
  } catch (err) {
    const dir = process.env.E2E_SHOTS ?? join(ROOT, "e2e", ".out");
    mkdirSync(dir, { recursive: true });
    await page.screenshot({ path: join(dir, `failed-${name.replace(/\W+/g, "-")}.png`) }).catch(() => {});
    log(`✗ ${name}`);
    throw err;
  }
}

async function main() {
  const server = await serve();
  const browser = await launch();
  const context = await browser.newContext({ viewport: { width: 1280, height: 820 }, locale: "en-US", acceptDownloads: true });
  await context.route(/anthropic\.com/, (route) => route.abort());
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error" && !/flushSync|Failed to load resource/.test(m.text())) errors.push(m.text());
  });

  try {
    log(`admin at ${server.url}`);
    await step("quick start", page, async () => {
      await page.goto(server.url);
      await page.getByText("I understand").click();
      await page.getByRole("button", { name: "Quick start" }).click();
      await page.getByRole("button", { name: /^Install/ }).click();
      await page.getByRole("button", { name: "Open the admin" }).click({ timeout: 30_000 });
      await page.getByRole("treeitem").filter({ hasText: "intro.md" }).first().waitFor({ timeout: 30_000 });
    });

    await step("open a doc", page, async () => {
      await page.getByRole("button", { name: /^Introduction/ }).first().click();
      await page.locator(".ProseMirror").waitFor();
      assert.equal(await page.getByRole("button", { name: "Visual" }).getAttribute("aria-pressed"), "true", "the starter intro opens in the visual editor");
      assert.match(await page.locator("[aria-live=polite]").first().innerText(), /saved/i);
    });

    await step("edit and save (⌘S)", page, async () => {
      await page.locator(".ProseMirror p").first().click();
      await page.keyboard.press("End");
      await page.keyboard.type(` ${EDIT}.`);
      await assertText(page, "[aria-live=polite]", /unsaved/i);
      await page.keyboard.press("ControlOrMeta+s");
      await assertText(page, "[aria-live=polite]", /all changes saved/i);
      await page.getByRole("button", { name: "Source" }).click();
      const source = await page.getByLabel("Markdown source").inputValue();
      assert.ok(source.includes(EDIT), "the saved Markdown holds the edit");
      assert.ok(source.includes("- **[Getting started](getting-started/installation.md)**"), "untouched lines keep their exact Markdown");
      await page.getByRole("button", { name: "Visual" }).click();
    });

    await step("soft line breaks survive a visual edit", page, async () => {
      await page.getByRole("button", { name: "Source" }).click();
      const source = page.getByLabel("Markdown source");
      await source.fill(`${await source.inputValue()}\n\nA paragraph wrapped\nby hand.\n`);
      await page.getByRole("button", { name: "Visual" }).click();
      const para = page.locator(".ProseMirror p").filter({ hasText: "by hand." });
      await para.click();
      await page.keyboard.press("End");
      await page.keyboard.type(" Edited.");
      await page.getByRole("button", { name: "Source" }).click();
      const after = await page.getByLabel("Markdown source").inputValue();
      assert.ok(after.includes("A paragraph wrapped\nby hand. Edited."), `the soft line break is kept:\n${after.slice(-120)}`);
      await page.keyboard.press("ControlOrMeta+s");
      await assertText(page, "[aria-live=polite]", /all changes saved/i);
      await page.getByRole("button", { name: "Visual" }).click();
    });

    await step("live preview", page, async () => {
      await page.getByRole("button", { name: /^Preview/ }).click();
      const frame = page.frameLocator("iframe[title=Preview]");
      await frame.getByText(EDIT, { exact: false }).first().waitFor({ timeout: 30_000 });
      await page.getByRole("button", { name: /^Preview/ }).click();
    });

    await step("settings: Save waits for a change, lazy sections load", page, async () => {
      for (const section of ["general", "docs", "hosting", "assistant"]) {
        await page.goto(`${server.url}#/settings/${section}`);
        const save = page.getByRole("button", { name: "Save", exact: true }).first();
        await save.waitFor();
        assert.equal(await save.isDisabled(), true, `Settings → ${section}: Save is disabled until something changes`);
      }
      await page.locator('input[type="number"]').fill("2048"); // max tokens
      assert.equal(await page.getByRole("button", { name: "Save", exact: true }).isDisabled(), false, "Settings → Assistant: Save is enabled after a change");
      await page.goto(`${server.url}#/settings/extensions`);
      await page.getByText("Drop an extension ZIP here", { exact: false }).waitFor({ timeout: 30_000 });
      await page.goto(`${server.url}#/settings/design`);
      await page.frameLocator("iframe").first().locator("body").waitFor({ timeout: 30_000 });
    });

    await step("publish dry run", page, async () => {
      await page.getByRole("link", { name: "Publish", exact: true }).click();
      await page.getByRole("button", { name: "Check changes" }).click();
      await page.getByText("What will change").waitFor({ timeout: 60_000 });
      assert.ok(await page.getByText("To upload").isVisible());
    });

    await step("download the site (ZIP)", page, async () => {
      const download = page.waitForEvent("download", { timeout: 90_000 });
      await page.getByRole("button", { name: /Download the site/ }).click();
      const file = await download;
      const zip = await JSZip.loadAsync(await streamToBuffer(await file.createReadStream()));
      const names = Object.keys(zip.files);
      assert.ok(names.includes("index.html") || names.some((n) => n.endsWith("/index.html")), "the ZIP holds HTML pages");
      assert.ok(names.includes("sitemap.xml"), "the ZIP holds the sitemap");
      const pages = await Promise.all(names.filter((n) => n.endsWith(".html")).map((n) => zip.file(n)!.async("string")));
      assert.ok(pages.some((html) => html.includes(EDIT)), "the published intro page holds the edit");
      log(`  site.zip: ${names.length} files`);
    });

    assert.deepEqual(errors, [], `console errors:\n${errors.join("\n")}`);
    log("all good");
  } finally {
    await browser.close();
    await server.close();
  }
}

async function assertText(page: Page, selector: string, re: RegExp) {
  await page.waitForFunction(([sel, src]) => new RegExp(src as string, "i").test(document.querySelector(sel as string)?.textContent ?? ""), [selector, re.source], { timeout: 10_000 });
}

async function streamToBuffer(stream: NodeJS.ReadableStream): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const c of stream) chunks.push(Buffer.from(c as Buffer));
  return Buffer.concat(chunks);
}

main().then(
  () => process.exit(0),
  (err) => {
    console.error(err);
    process.exit(1);
  },
);

// Renders a local HTML visual to PNG with the installed Chrome (playwright-core from the repo's devDependencies).
//   node .github/demos/visuals/shot.mjs "<file.html>[?query]" <out.png> <width> <height> [scale]
import { chromium } from "playwright-core";
import { resolve } from "node:path";
const [src, out, w, h, scale = "1"] = process.argv.slice(2);
const [file, query = ""] = src.split("?");
const b = await chromium.launch({ channel: "chrome" });
const p = await b.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: +scale });
await p.goto(`file://${resolve(file)}${query ? "?" + query : ""}`);
await p.evaluate(() => document.fonts.ready);
await p.waitForTimeout(600);
await p.screenshot({ path: out, clip: { x: 0, y: 0, width: +w, height: +h } });
await b.close();
console.log(out);

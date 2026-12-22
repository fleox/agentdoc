// Screenshot of a served page (a built AgentDoc site, the admin) with the installed Chrome.
//   node .github/demos/visuals/page.mjs <url> <out.png> [width height scale light|dark]
import { chromium } from "playwright-core";
const [url, out, w = "1440", h = "900", scale = "1", scheme = "light"] = process.argv.slice(2);
const b = await chromium.launch({ channel: "chrome" });
const p = await b.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: +scale, colorScheme: scheme, locale: "en-US" });
await p.goto(url, { waitUntil: "networkidle" });
await p.evaluate(() => document.fonts.ready);
await p.waitForTimeout(500);
await p.screenshot({ path: out });
await b.close();
console.log(out);

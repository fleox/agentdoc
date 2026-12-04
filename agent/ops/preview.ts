import { createServer, type Server } from "node:http";
import { extname } from "node:path";

// Live preview of a built site, served from memory (127.0.0.1 only): the
// files of buildSite(), swapped whenever the project changes. HTML pages
// get a tiny script that reloads them when a new build is ready.

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".pdf": "application/pdf",
};

export const RELOAD_PATH = "/__agentdoc_build";
const RELOAD_SCRIPT = `<script>(()=>{let v;setInterval(async()=>{try{const t=await (await fetch(${JSON.stringify(RELOAD_PATH)},{cache:"no-store"})).text();if(v&&t!==v)location.reload();v=t}catch{}},1000)})()</script>`;

export interface PreviewState {
  files: Map<string, string | Uint8Array>;
  baseUrl: string;
  buildId: string;
  error?: string;
}

// The file a request path maps to (with or without the baseUrl prefix).
export function lookup(state: Pick<PreviewState, "files" | "baseUrl">, url: string): { path: string; content: string | Uint8Array } | null {
  let pathname: string;
  try {
    pathname = decodeURIComponent(new URL(url, "http://localhost").pathname);
  } catch {
    return null;
  }
  const base = state.baseUrl.replace(/^\/+|\/+$/g, "");
  const clean = pathname.replace(/^\/+/, "");
  const variants = [clean];
  if (base && (clean === base || clean.startsWith(`${base}/`))) variants.push(clean.slice(base.length).replace(/^\/+/, ""));
  else if (base) variants.push(`${base}/${clean}`.replace(/\/+$/, ""));
  for (const v of variants) {
    const p = v.replace(/\/+$/, "");
    for (const candidate of p ? [p, `${p}/index.html`, `${p}.html`] : ["index.html"]) {
      const content = state.files.get(candidate);
      if (content !== undefined) return { path: candidate, content };
    }
  }
  return null;
}

export function startPreviewServer(get: () => PreviewState, host: string, port: number): Promise<Server> {
  const server = createServer((req, res) => {
    const state = get();
    if (req.url?.startsWith(RELOAD_PATH)) {
      res.writeHead(200, { "content-type": "text/plain", "cache-control": "no-store" }).end(state.buildId);
      return;
    }
    if (state.error) {
      res.writeHead(500, { "content-type": "text/html; charset=utf-8" }).end(`<!doctype html><title>Build failed</title><pre>${state.error.replace(/</g, "&lt;")}</pre>${RELOAD_SCRIPT}`);
      return;
    }
    const hit = lookup(state, req.url ?? "/");
    const notFound = hit ? null : (state.files.get("404.html") ?? "Not found");
    const path = hit?.path ?? "404.html";
    let body = hit?.content ?? notFound!;
    const type = MIME[extname(path).toLowerCase()] ?? "application/octet-stream";
    if (type.startsWith("text/html")) {
      const html = typeof body === "string" ? body : new TextDecoder().decode(body);
      body = html.includes("</body>") ? html.replace("</body>", `${RELOAD_SCRIPT}</body>`) : html + RELOAD_SCRIPT;
    }
    res.writeHead(hit ? 200 : 404, { "content-type": type, "cache-control": "no-store", "x-content-type-options": "nosniff" });
    res.end(typeof body === "string" ? body : Buffer.from(body));
  });
  server.on("clientError", (_err, socket) => socket.destroy());
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, host, () => {
      server.off("error", reject);
      resolve(server);
    });
  });
}

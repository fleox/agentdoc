import { spawn } from "node:child_process";
import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer, type Server } from "node:http";
import { extname, join, normalize, sep } from "node:path";
import { CliError, printResult } from "../output";
import { distRoot } from "../paths";
import type { Command } from "./types";
import { boolOpt, strOpt, usage } from "./util";

// Serves the built admin on this computer (127.0.0.1 only) so the user
// can run the setup wizard — or use a "This browser" / local-folder project —
// without cloning or building the repo. With a project (--project, --site,
// or the project folder you are in) it ALSO serves a live preview of the
// built site, rebuilt when the project changes.

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
  ".wasm": "application/wasm",
};

const NO_CACHE = new Set(["/index.html", "/config.js", "/version.json", "/admin-files.json"]);

export function resolveRequestPath(root: string, url: string): string | null {
  let pathname: string;
  try {
    pathname = decodeURIComponent(new URL(url, "http://localhost").pathname);
  } catch {
    return null;
  }
  if (pathname.endsWith("/")) pathname += "index.html";
  const file = normalize(join(root, pathname));
  if (file !== root && !file.startsWith(root.endsWith(sep) ? root : root + sep)) return null;
  return file;
}

function isFile(file: string): boolean {
  try {
    return statSync(file).isFile();
  } catch {
    return false;
  }
}

export function startStaticServer(root: string, host: string, port: number): Promise<Server> {
  const server = createServer((req, res) => {
    if (req.method !== "GET" && req.method !== "HEAD") {
      res.writeHead(405).end();
      return;
    }
    const file = resolveRequestPath(root, req.url ?? "/");
    if (!file || !isFile(file)) {
      res.writeHead(404, { "content-type": "text/plain; charset=utf-8" }).end("Not found");
      return;
    }
    const rel = "/" + file.slice(root.length).split(sep).filter(Boolean).join("/");
    res.writeHead(200, {
      "content-type": MIME[extname(file).toLowerCase()] ?? "application/octet-stream",
      "cache-control": NO_CACHE.has(rel) ? "no-store" : "no-cache",
      "x-content-type-options": "nosniff",
    });
    if (req.method === "HEAD") res.end();
    // A read error (file replaced or removed while serving, e.g. the npx
    // cache re-extracted) must end this response, not crash the server.
    else
      createReadStream(file)
        .on("error", () => res.destroy())
        .pipe(res);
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

function openBrowser(url: string): void {
  const [cmd, args] = process.platform === "darwin" ? ["open", [url]] : process.platform === "win32" ? ["cmd", ["/c", "start", "", url]] : ["xdg-open", [url]];
  try {
    spawn(cmd, args as string[], { stdio: "ignore", detached: true }).on("error", () => undefined).unref();
  } catch {
    /* no browser: the URL is printed */
  }
}

// Binds the first free port from `first`.
async function listenFrom(first: number, start: (port: number) => Promise<Server>): Promise<{ server: Server; port: number }> {
  for (let port = first; port < first + 20 && port <= 65535; port++) {
    try {
      return { server: await start(port), port };
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== "EADDRINUSE") throw e;
    }
  }
  throw new CliError("port-busy", `Ports ${first}-${first + 19} are all in use.`, "Pass --port <n>.");
}

// Live preview: build in memory, rebuild on change (folder polling for a
// local project, store refresh for a registered site).
async function startPreview(options: Record<string, unknown>, port: number, log: (m: string) => void): Promise<{ url: string; stop: () => Promise<void> } | null> {
  const { findProjectDir, openSession, resolveSource } = await import("../ops/session");
  const project = typeof options.project === "string" ? options.project : undefined;
  const alias = typeof options.site === "string" ? options.site : undefined;
  if (!project && !alias && !findProjectDir()) return null;
  resolveSource(alias, project);
  const session = await openSession(alias ?? null, project ? { dir: project } : {});
  const { buildSite, getSiteConfig } = await import("../../src/ops");
  const { treeSignature } = await import("../ops/projectFiles");
  const { startPreviewServer } = await import("../ops/preview");
  let state: import("../ops/preview").PreviewState = { files: new Map(), baseUrl: "/", buildId: "0" };
  let building = false;
  let dirty = true;
  const rebuild = async () => {
    if (building) return;
    building = true;
    dirty = false;
    const started = Date.now();
    try {
      if (session.dir) await session.store.refresh();
      const build = await buildSite(session.ctx);
      state = { files: build.files, baseUrl: getSiteConfig(session.ctx).baseUrl, buildId: String(Date.now()) };
      log(`[preview] built ${build.routes.length} route(s) in ${Date.now() - started} ms${build.warnings.length ? `, ${build.warnings.length} warning(s)` : ""}`);
    } catch (err) {
      state = { ...state, error: (err as Error).message, buildId: String(Date.now()) };
      log(`[preview] build failed: ${(err as Error).message}`);
    } finally {
      building = false;
    }
  };
  await rebuild();
  const unsubscribe = session.store.subscribe(() => void (dirty = true));
  let signature = session.dir ? treeSignature(session.dir) : "";
  const timer = setInterval(() => {
    if (session.dir) {
      const next = treeSignature(session.dir);
      if (next !== signature) {
        signature = next;
        dirty = true;
      }
    } else void session.store.refresh().catch(() => undefined);
    if (dirty) void rebuild();
  }, 1000);
  const { server, port: bound } = await listenFrom(port, (p) => startPreviewServer(() => state, "127.0.0.1", p));
  const base = state.baseUrl.replace(/^\/?/, "/");
  return {
    url: `http://localhost:${bound}${base}`,
    async stop() {
      clearInterval(timer);
      unsubscribe();
      await new Promise<void>((r) => server.close(() => r()));
      await session.close();
    },
  };
}

export const serveCommand: Command = {
  name: "serve",
  usage: "serve [--port <n>] [--dir <admin folder>] [--project <dir> | --site <alias>] [--no-admin] [--no-preview] [--no-open]",
  summary:
    "Serve the admin on this computer (127.0.0.1) and, for a project (the folder you are in, --project or --site), a live preview of the built site that rebuilds when the content changes. Runs until stopped (Ctrl+C).",
  options: [
    { name: "port", type: "string", description: "First port to try for the admin (the next free one is used; the preview takes the following one).", default: "4173" },
    { name: "dir", type: "string", description: "Serve this folder as the admin instead of the bundled one (e.g. a local-folder hosting's admin/)." },
    { name: "project", type: "string", description: "Preview this local project folder." },
    { name: "site", type: "string", description: "Preview this registered site." },
    { name: "no-admin", type: "boolean", description: "Only the site preview." },
    { name: "no-preview", type: "boolean", description: "Only the admin." },
    { name: "no-open", type: "boolean", description: "Don't open a browser." },
  ],
  async run({ io, options }) {
    const first = Number(strOpt(options, "port") ?? 4173);
    if (!Number.isInteger(first) || first < 1 || first > 65535) usage(`Invalid port: ${String(options.port)}`);
    const log = (m: string) => io.err(m);
    let admin: { url: string; root: string; server: Server } | null = null;
    if (!boolOpt(options, "no-admin")) {
      const dir = strOpt(options, "dir");
      let root = dir ?? join(distRoot(), "admin");
      // A local-folder hosting keeps the admin in <path>/admin: accept <path> too.
      if (dir && !existsSync(join(root, "index.html")) && existsSync(join(root, "admin", "index.html"))) root = join(root, "admin");
      if (!existsSync(join(root, "index.html")))
        throw new CliError(
          "admin-missing",
          `No index.html in ${root}.`,
          dir ? "Point --dir at the folder holding the admin's index.html (for a local-folder hosting: <path>/admin)." : "Use the npm package, or run `npm run build` in a clone (or pass --no-admin for the preview only).",
        );
      const { server, port } = await listenFrom(first, (p) => startStaticServer(root, "127.0.0.1", p));
      admin = { url: `http://localhost:${port}/`, root, server };
    }
    let preview: Awaited<ReturnType<typeof startPreview>> = null;
    if (!boolOpt(options, "no-preview")) {
      const port = admin ? Number(new URL(admin.url).port) + 1 : first;
      preview = await startPreview(options, port, log);
    }
    if (!admin && !preview) throw new CliError("nothing-to-serve", "No project to preview here.", "Run it in a project folder, or pass --project <dir> / --site <alias>.", 2);
    printResult(io, { url: admin?.url ?? preview!.url, admin: admin ? { url: admin.url, root: admin.root } : null, preview: preview ? { url: preview.url } : null }, () =>
      [...(admin ? [`AgentDoc admin running at ${admin.url}`] : []), ...(preview ? [`Live preview of the site at ${preview.url} (rebuilds on change)`] : []), "Press Ctrl+C to stop."].join("\n"),
    );
    if (!boolOpt(options, "no-open")) openBrowser(preview?.url ?? admin!.url);
    await new Promise<void>((resolve) => {
      const stop = async () => {
        await preview?.stop().catch(() => undefined);
        if (admin) admin.server.close(() => resolve());
        else resolve();
      };
      process.once("SIGINT", () => void stop());
      process.once("SIGTERM", () => void stop());
    });
  },
};

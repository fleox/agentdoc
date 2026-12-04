// docs-fs backend: the Docusaurus-compatible project as plain files over a
// storage connector (git repo, local folder, bucket, memory). The files
// are the source of truth; the layout (./layout.ts) maps them to the
// DataStore collections.
//
//   load     list the layout folders (listPrefix), read the text files,
//            parse them; assets are known by path, bytes read lazily
//            through `store.files`.
//   write    re-serialize the snapshot, diff it against the last known
//            file set, and send only the changed / deleted files in ONE
//            connector batch (commitBatch → one commit on git).
//            When the remote changed since our last read, the remote is
//            reloaded first: untouched documents → the write is rebased,
//            documents changed remotely → DocConflictError (rolled back).
//   poll     `connector.revision()` when the connector has one (git: head
//            sha, one request; Node folder: path + size + mtime
//            fingerprint, no read), else a listing fingerprint (paths +
//            sizes).
//   message  the human message of each write ("Create doc x.md") is
//            passed to commitBatch → the git commit message.
//
// Usable from the browser (createDocsFsStore with the runtime config) and
// from the CLI (createDocsFsStoreFromConnector with the Node folder
// connector of agent/ops/fsConnector.ts).

import type { RuntimeConfig } from "../../lib/runtimeConfig";
import { bytesToBase64 } from "../../shared/git/encoding";
import type { BatchOp, StorageConnector } from "../../shared/storage/types";
import type { BackendOptions } from "../registry";
import { cloneSnapshot, createStoreCore, type Snapshot } from "../core";
import { applyPatch, normalizeDoc } from "../patch";
import { DocConflictError, type DataStore, type DocMutation, type FileStore, type StoreIdentity, type StoredDoc } from "../types";
import { diffFiles, filesToSnapshot, indexAfterWrite, isAssetPath, isLayoutTextFile, LAYOUT_PREFIXES, LAYOUT_ROOT_FILES, snapshotToFiles, type LayoutIndex, type ProjectFileContent } from "./layout";

export * from "./layout";

export type DocsFsPollMode = "revision" | "list" | "paths" | "none";

export interface DocsFsStoreOptions {
  connector: StorageConnector;
  /** Project folder inside the connector ("" = root). */
  root?: string;
  pollIntervalMs?: number;
  /** How remote changes are detected. Default: revision when the connector has one, else list (sizes) when it can list, else paths. */
  pollMode?: DocsFsPollMode;
  /** A fixed identity, or a function resolving it (null = no access yet → access screen). Default: admin. */
  identity?: StoreIdentity | null | (() => Promise<StoreIdentity | null>);
  now?: () => number;
  /** Max parallel file reads on load. */
  concurrency?: number;
}

interface RemoteState {
  snapshot: Snapshot;
  index: LayoutIndex;
  /** Text files as serialized from `snapshot` (= what is on the target for the files we own). */
  baseline: Map<string, string>;
  fingerprint: string | null;
}

const DEFAULT_IDENTITY: StoreIdentity = { uid: "docs-fs", email: "editor@localhost", displayName: "Editor", role: "admin" };

async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i]);
    }
  });
  await Promise.all(workers);
  return out;
}

function mutationKey(m: DocMutation): [DocMutation["collection"], string] {
  return [m.collection, m.op === "set" ? m.doc.id : m.id];
}

function applyOnto(base: Snapshot, mutations: DocMutation[]): Snapshot {
  const next = cloneSnapshot(base);
  for (const m of mutations) {
    if (m.op === "set") next[m.collection].set(m.doc.id, normalizeDoc(m.doc));
    else if (m.op === "patch") {
      const cur = next[m.collection].get(m.id);
      if (cur) next[m.collection].set(m.id, normalizeDoc(applyPatch(cur, m.fields)));
    } else next[m.collection].delete(m.id);
  }
  return next;
}

export function createDocsFsStoreFromConnector(opts: DocsFsStoreOptions): DataStore {
  const connector = opts.connector;
  const root = (opts.root ?? "").replace(/^\/+|\/+$/g, "");
  const abs = (p: string) => (root ? `${root}/${p}` : p);
  const rel = (p: string) => (root ? p.slice(root.length + 1) : p);
  const now = opts.now ?? Date.now;
  const pollMode: DocsFsPollMode = opts.pollMode ?? (typeof connector.revision === "function" ? "revision" : connector.list && connector.capabilities.list ? "list" : connector.listPrefix ? "paths" : "none");
  let state: RemoteState | null = null;
  // Our state is ahead of what the core has seen (after a rebase).
  let stale = false;

  async function listLayoutPaths(): Promise<{ paths: string[]; sizes: Map<string, number> }> {
    const sizes = new Map<string, number>();
    let paths: string[] = [];
    if (connector.listPrefixItems) {
      // Paths + sizes (asset sizes without reading the bytes).
      const lists = await Promise.all(LAYOUT_PREFIXES.map((p) => connector.listPrefixItems!(abs(p))));
      for (const item of lists.flat()) {
        if (item.type !== "file") continue;
        const p = rel(item.path);
        paths.push(p);
        if (item.size !== undefined) sizes.set(p, item.size);
      }
      const roots = await Promise.all(LAYOUT_ROOT_FILES.map(async (f): Promise<string | null> => ((await connector.listPrefixItems!(abs(f))).some((i) => i.path === abs(f)) ? f : null)));
      for (const f of roots) if (f) paths.push(f);
    } else if (connector.listPrefix) {
      const lists = await Promise.all(LAYOUT_PREFIXES.map((p) => connector.listPrefix!(abs(p))));
      paths = lists.flat().map(rel);
      // Existence through the listing too (no file read; git: the cached tree).
      const roots = await Promise.all(LAYOUT_ROOT_FILES.map(async (f): Promise<string | null> => ((await connector.listPrefix!(abs(f))).includes(abs(f)) ? f : null)));
      for (const f of roots) if (f) paths.push(f);
    } else if (connector.list) {
      for (let page = 1; ; page++) {
        const res = await connector.list(page, 1000);
        for (const item of res.items) {
          if (item.type !== "file") continue;
          if (root && !item.path.startsWith(root + "/")) continue;
          const p = rel(item.path);
          paths.push(p);
          if (item.size !== undefined) sizes.set(p, item.size);
        }
        if (res.items.length < 1000) break;
      }
    } else {
      throw new Error(`The "${connector.id}" connector can't list files.`);
    }
    return { paths: [...new Set(paths)].sort(), sizes };
  }

  async function fingerprint(): Promise<string | null> {
    switch (pollMode) {
      case "revision":
        return connector.revision!();
      case "list": {
        const items: string[] = [];
        for (let page = 1; ; page++) {
          const res = await connector.list!(page, 1000);
          for (const it of res.items) {
            if (it.type !== "file") continue;
            if (root && !it.path.startsWith(root + "/")) continue;
            const p = rel(it.path);
            if (isLayoutTextFile(p) || isAssetPath(p)) items.push(`${p}:${it.size ?? ""}`);
          }
          if (res.items.length < 1000) break;
        }
        return items.sort().join("\n");
      }
      case "paths":
        return (await listLayoutPaths()).paths.join("\n");
      default:
        return null;
    }
  }

  async function loadRemote(previous?: Snapshot): Promise<RemoteState> {
    const fp = fingerprint().catch(() => null);
    const { paths, sizes } = await listLayoutPaths();
    const textPaths = paths.filter(isLayoutTextFile);
    let texts: Array<string | null>;
    if (connector.getMany) {
      // Batched read (git: GraphQL / parallel blob fetches over one tree listing).
      const got = await connector.getMany(textPaths.map(abs));
      texts = textPaths.map((p) => got.get(abs(p)) ?? null);
    } else {
      texts = await mapLimit(textPaths, opts.concurrency ?? 8, async (p) => {
        try {
          return await connector.get(abs(p));
        } catch {
          return null;
        }
      });
    }
    const files = new Map<string, ProjectFileContent>();
    textPaths.forEach((p, i) => {
      const t = texts[i];
      if (t !== null) files.set(p, t);
    });
    const assets = new Map<string, { size?: number }>();
    for (const p of paths) if (isAssetPath(p)) assets.set(p, { size: sizes.get(p) });
    const { snapshot, index, warnings } = filesToSnapshot(files, { assets, now: previous ? now() : 0, previous });
    for (const w of warnings) console.warn("[docs-fs]", w);
    const baseline = snapshotToFiles(snapshot, index).files;
    return { snapshot, index, baseline, fingerprint: await fp };
  }

  async function sendBatch(ops: BatchOp[], message?: string): Promise<void> {
    if (!ops.length) return;
    if (connector.commitBatch) {
      // One write = one commit, with the op's human message ("Create doc x.md").
      await connector.commitBatch(ops, message ? { message } : undefined);
      return;
    }
    for (const op of ops) {
      if (op.type === "put") await connector.put(op);
      else if (op.type === "delete") await connector.delete(op.path);
      else await connector.deletePrefix?.(op.path);
    }
  }

  async function persist(mutations: DocMutation[], before: Snapshot, after: Snapshot, message?: string): Promise<void> {
    if (!state) state = await loadRemote();
    let current = state;
    let target = after;
    // Someone else wrote since our last read: rebase or conflict.
    if (pollMode !== "none" && current.fingerprint !== null) {
      const fp = await fingerprint().catch(() => null);
      if (fp !== null && fp !== current.fingerprint) {
        const remote = await loadRemote(before);
        for (const m of mutations) {
          const [collection, id] = mutationKey(m);
          const base = JSON.stringify(before[collection].get(id) ?? null);
          const theirs = JSON.stringify(remote.snapshot[collection].get(id) ?? null);
          if (base !== theirs && collection !== "assets") {
            state = remote;
            stale = true;
            throw new DocConflictError(`"${id}" was changed by someone else; reload and try again.`, collection, id);
          }
        }
        current = remote;
        target = applyOnto(remote.snapshot, mutations);
        stale = true;
      }
    }
    const desired = snapshotToFiles(target, current.index).files;
    const { put, deleted } = diffFiles(current.baseline, desired);
    const ops: BatchOp[] = [];
    for (const [path, content] of put) ops.push({ type: "put", path: abs(path), content });
    for (const path of deleted) ops.push({ type: "delete", path: abs(path) });
    // Asset documents deleted → their files go in the same batch.
    for (const m of mutations) {
      if (m.collection !== "assets" || m.op !== "delete") continue;
      const asset = before.assets.get(m.id);
      if (asset && typeof asset.path === "string" && !target.assets.has(m.id)) ops.push({ type: "delete", path: abs(asset.path) });
    }
    await sendBatch(ops, message);
    state = {
      snapshot: target,
      index: indexAfterWrite(current.index, desired, target),
      baseline: desired,
      fingerprint: ops.length && pollMode !== "none" ? await fingerprint().catch(() => null) : current.fingerprint,
    };
  }

  const store = createStoreCore({
    kind: "docs-fs",
    pollIntervalMs: opts.pollIntervalMs ?? (connector.model === "commit" ? 30_000 : 10_000),

    async load() {
      state = await loadRemote();
      stale = false;
      return state.snapshot;
    },

    persist,

    ...(pollMode === "none"
      ? {}
      : {
          async poll() {
            if (!state) return null;
            if (stale) {
              stale = false;
              return state.snapshot;
            }
            const fp = await fingerprint();
            if (fp === state.fingerprint) return null;
            state = await loadRemote(state.snapshot);
            return state.snapshot;
          },
        }),

    async identity() {
      if (typeof opts.identity === "function") return opts.identity();
      return opts.identity === undefined ? DEFAULT_IDENTITY : opts.identity;
    },
  });

  const assetPath = (id: string): string | null => {
    const a = store.get("assets", id) as (StoredDoc & { path?: string }) | undefined;
    return a?.path ?? null;
  };
  const files: FileStore = {
    kind: "docs-fs",
    async put(id, bytes, meta) {
      const path = meta?.name ?? assetPath(id);
      if (!path) throw new Error(`docs-fs: unknown asset "${id}" (pass meta.name = its project path).`);
      await connector.put({ path: abs(path), content: bytesToBase64(bytes), encoding: "base64" });
    },
    async putMany(items) {
      const ops: BatchOp[] = [];
      for (const it of items) {
        const path = it.meta?.name ?? assetPath(it.id);
        if (!path) throw new Error(`docs-fs: unknown asset "${it.id}" (pass meta.name = its project path).`);
        ops.push({ type: "put", path: abs(path), content: bytesToBase64(it.bytes), encoding: "base64" });
      }
      await sendBatch(ops, `Upload ${items.length} file(s)`);
    },
    async get(id) {
      const path = assetPath(id);
      if (!path) return null;
      if (connector.getBytes) return connector.getBytes(abs(path));
      try {
        return new TextEncoder().encode(await connector.get(abs(path)));
      } catch {
        return null;
      }
    },
    async delete(id) {
      const path = assetPath(id);
      if (path) await connector.delete(abs(path));
    },
    async list() {
      return store.list("assets").map((a) => a.id);
    },
  };
  Object.defineProperty(store, "files", { value: files, enumerable: false, configurable: true });
  Object.defineProperty(store, "layoutIndex", { value: () => state?.index, enumerable: false, configurable: true });
  return store;
}

/**
 * Who the current user is on a docs-fs project, from the connector settings:
 * null while secrets / folder access are missing (the admin shows its access
 * screen); git repos map the token's repo permission to admin / editor / viewer.
 */
export async function docsFsIdentity(connectorId: string, settings: Record<string, unknown>): Promise<StoreIdentity | null> {
  if (connectorId === "git-pages") {
    const { resolveGitPagesToken } = await import("../../shared/storage/connectors/gitPages");
    const token = resolveGitPagesToken(settings as never);
    if (!token) return null;
    const { createRemoteGitTransport } = await import("../../shared/git");
    const github = settings.provider !== "gitlab";
    const transport = createRemoteGitTransport(
      github
        ? { provider: "github", owner: String(settings.owner ?? ""), repo: String(settings.repo ?? ""), branch: String(settings.branch ?? "main"), token, apiBaseUrl: settings.apiBaseUrl as string | undefined }
        : { provider: "gitlab", project: String(settings.project ?? ""), branch: String(settings.branch ?? "main"), token, apiBaseUrl: settings.apiBaseUrl as string | undefined },
    );
    try {
      const p = await transport.permissions();
      return {
        uid: `${transport.kind}:${p.login}`,
        email: `${p.login}@users.noreply.${github ? "github" : "gitlab"}.com`,
        displayName: p.login,
        role: p.isAdmin ? "admin" : p.canWrite ? "editor" : "viewer",
      };
    } catch {
      return null;
    }
  }
  if (connectorId === "s3") {
    const missing = ["accessKeyId", "secretAccessKey"].some((k) => typeof settings[k] !== "string" || !(settings[k] as string).trim());
    return missing ? null : DEFAULT_IDENTITY;
  }
  if (connectorId === "local-folder") {
    if (typeof indexedDB === "undefined") return DEFAULT_IDENTITY;
    const { loadFolderHandle, ensureFolderPermission } = await import("../../shared/git");
    const { LOCAL_PUBLISH_HANDLE_KEY } = await import("../../shared/storage/connectors/localFolder");
    const key = typeof settings.handleKey === "string" && settings.handleKey ? settings.handleKey : LOCAL_PUBLISH_HANDLE_KEY;
    const handle = await loadFolderHandle(key);
    if (!handle || !(await ensureFolderPermission(handle, false).catch(() => false))) return null;
    return DEFAULT_IDENTITY;
  }
  return DEFAULT_IDENTITY;
}

/** Runtime-config entry point (browser / CLI through createDataStore). */
export async function createDocsFsStore(config: RuntimeConfig, opts: BackendOptions = {}): Promise<DataStore> {
  if (config.backend !== "docs-fs") throw new Error(`createDocsFsStore: expected a docs-fs config, got "${config.backend}".`);
  const { instantiateStorageConnector } = await import("../../shared/storage/registry");
  const settings = { ...config.settings, ...(opts.secrets ?? {}) };
  const connector = instantiateStorageConnector(config.connector, settings);
  let cached: Promise<StoreIdentity | null> | null = null;
  const identity = () => {
    if (!cached) {
      cached = docsFsIdentity(config.connector, settings);
      // Don't cache "no access": a token / grant given later must be picked up.
      cached.then((id) => {
        if (!id) cached = null;
      }, () => (cached = null));
    }
    return cached;
  };
  return createDocsFsStoreFromConnector({ connector, root: config.root, pollIntervalMs: opts.pollIntervalMs, identity });
}

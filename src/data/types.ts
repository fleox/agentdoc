// DataStore API (see CLAUDE.md) — copied from AgentCRM (src/data/types.ts),
// itself a generalisation of cms-ia's docstore
// (src/services/docstore/types.ts): the whole dataset lives in memory,
// reads are synchronous after ready(), writes are optimistic.
//
// Every backend (local IndexedDB, journal over a storage connector,
// git-json, Firebase, memory) implements this interface; src/ops/ only
// ever talks to it.

export type CollectionName =
  | "docs" // DocPage — every version / locale
  | "categories" // CategoryMeta (_category_.json)
  | "sidebars" // SidebarsDoc, one per version
  | "versions" // VersionDef (versions.json + labels)
  | "locales" // LocaleDef
  | "blog" // BlogPost
  | "authors" // BlogAuthor (blog/authors.yml)
  | "pages" // StandalonePage (src/pages/*.md)
  | "assets" // AssetMeta; the bytes live in DataStore.files
  | "redirects" // Redirect
  | "config" // config/site (SiteConfig), config/publish-state, config/modules, config/appearance, config/hosting…
  | "users" // DocUser
  | "extensions"; // installed external extensions

export const COLLECTIONS: readonly CollectionName[] = [
  "docs",
  "categories",
  "sidebars",
  "versions",
  "locales",
  "blog",
  "authors",
  "pages",
  "assets",
  "redirects",
  "config",
  "users",
  "extensions",
];

export function isCollectionName(value: unknown): value is CollectionName {
  return typeof value === "string" && (COLLECTIONS as readonly string[]).includes(value);
}

// JSON-safe document. Dates are epoch milliseconds. Keys holding
// `undefined` are dropped on write.
export interface StoredDoc {
  id: string;
  [key: string]: unknown;
}

// `patch` merges per field: each key of `fields` is a top-level key or a
// dot path ("fields.email", "meta.callDuration"); `undefined` removes the
// key. Patching a document that doesn't exist is a no-op.
export type DocMutation =
  | { op: "set"; collection: CollectionName; doc: StoredDoc }
  | { op: "patch"; collection: CollectionName; id: string; fields: Record<string, unknown> }
  | { op: "delete"; collection: CollectionName; id: string };

// docs-fs = the Docusaurus file layout over a storage connector (git repo,
// local folder, bucket); local = IndexedDB (this browser); journal =
// encrypted journal (private docs, optional); memory = tests / dry runs.
export type BackendKind = "docs-fs" | "local" | "journal" | "memory";

export interface StoreIdentity {
  uid: string;
  email: string;
  displayName: string;
  // Derived from the backend: always admin for single-user backends,
  // repo permission for git repositories.
  role: "admin" | "editor" | "viewer";
}

export interface WriteOptions {
  // Commit message (git) / journal annotation.
  message?: string;
}

export interface DataStore {
  readonly kind: BackendKind;

  // Loads the dataset. Idempotent; reads before it resolves see nothing.
  ready(): Promise<void>;

  // Synchronous reads from the in-memory snapshot. Returned docs are
  // frozen — never mutate them.
  list(collection: CollectionName): StoredDoc[];
  get(collection: CollectionName, id: string): StoredDoc | undefined;

  // Applies mutations to memory immediately (subscribers notified
  // synchronously), then persists. Writes are serialised. On a persist
  // failure only these mutations are rolled back, subscribers notified
  // again, and the error rethrown. One user action = one write().
  write(mutations: DocMutation[], opts?: WriteOptions): Promise<void>;

  // Fires after any change (local write, rollback, remote change picked
  // up by polling / onSnapshot). While at least one listener is
  // registered, polling backends poll their source.
  subscribe(listener: (changed: Set<CollectionName>) => void): () => void;

  // Pull remote changes now.
  refresh(): Promise<void>;

  identity(): Promise<StoreIdentity | null>;

  // Rewrites the storage without history: physically purges deleted
  // documents (journal: new snapshot + delete merged segments).
  compact?(): Promise<void>;

  // Stops timers / listeners.
  close?(): void;

  // Binary storage of the backend (images, attachments) — see
  // src/data/files/. Absent when the backend can't hold files.
  readonly files?: FileStore;

  // File-backed stores (docs-fs): the text of every project file as last
  // read / written, and the name of non-JSON category files — so an export
  // reproduces the project files byte for byte. Absent elsewhere.
  readonly layoutIndex?: () => { texts: Map<string, string>; categoryFiles: Map<string, string>; defaultLocale: string } | undefined;
}

// Bytes of uploaded files, per backend (src/data/files/): ids are
// path-safe ([A-Za-z0-9_-]). Metadata lives in the `files` collection.
export interface FileBlobMeta {
  name?: string;
  mime?: string;
}

export interface FileStore {
  readonly kind: string;
  put(id: string, bytes: Uint8Array, meta?: FileBlobMeta): Promise<void>;
  // Several blobs at once (git: one commit). Optional.
  putMany?(items: { id: string; bytes: Uint8Array; meta?: FileBlobMeta }[]): Promise<void>;
  // null when missing.
  get(id: string): Promise<Uint8Array | null>;
  // Resolves when already gone.
  delete(id: string): Promise<void>;
  // Every stored blob id, when the backend can list (purge of orphans).
  list?(): Promise<string[]>;
}

export class DocConflictError extends Error {
  constructor(
    message: string,
    public readonly collection: CollectionName,
    public readonly id: string,
  ) {
    super(message);
    this.name = "DocConflictError";
  }
}

export class StoreNotReadyError extends Error {
  constructor(message = "The data store is not ready.") {
    super(message);
    this.name = "StoreNotReadyError";
  }
}

// Data access for the admin (mirror of AgentCRM CrmDataContext): the
// store, the signed-in user's OpsContext and the active version / locale
// scope. Every read goes through src/ops/ (synchronous after ready()),
// recomputed when the store changes; every write is an op call.
//
// Ops may still be contract stubs that throw "not implemented yet":
// useOpsQuery() catches and exposes the error so pages render an error
// state instead of crashing.

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { CURRENT_VERSION, type DocUser, type SiteConfig } from "../core/types";
import type { DataStore } from "../data/types";
import { can, createOpsContext, OpsError, type OpsAction, type OpsContext } from "../ops/context";
import type { DocDetails, DocSummary, ListDocsOptions } from "../ops/contract";
import { getDoc, listDocs } from "../ops/docs";
import { getSiteConfig } from "../ops/site";
import i18n from "../i18n";
import { toast } from "../shared/lib/toast";

export interface Scope {
  version: string;
  locale: string;
}

interface DocsDataValue {
  store: DataStore;
  user: DocUser;
  ctx: OpsContext;
  revision: number;
  scope: Scope;
  setScope(patch: Partial<Scope>): void;
}

const DocsDataContext = createContext<DocsDataValue | null>(null);
const SCOPE_KEY = "agentdoc.scope";

function readScope(): Partial<Scope> {
  try {
    const raw = localStorage.getItem(SCOPE_KEY);
    return raw ? (JSON.parse(raw) as Partial<Scope>) : {};
  } catch {
    return {};
  }
}

export function defaultLocaleOf(ctx: OpsContext): string {
  try {
    return getSiteConfig(ctx).i18n?.defaultLocale || "en";
  } catch {
    return "en";
  }
}

export function DocsDataProvider({ store, user, children }: { store: DataStore; user: DocUser; children: ReactNode }) {
  const [revision, setRevision] = useState(0);
  useEffect(() => store.subscribe(() => setRevision((r) => r + 1)), [store]);
  const ctx = useMemo(() => createOpsContext(store, user), [store, user]);
  const [scopeState, setScopeState] = useState<Partial<Scope>>(readScope);
  const scope = useMemo<Scope>(
    () => ({ version: scopeState.version || CURRENT_VERSION, locale: scopeState.locale || defaultLocaleOf(ctx) }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [scopeState, ctx, revision],
  );
  const setScope = useCallback((patch: Partial<Scope>) => {
    setScopeState((s) => {
      const next = { ...s, ...patch };
      try {
        localStorage.setItem(SCOPE_KEY, JSON.stringify(next));
      } catch {
        // Not persisted.
      }
      return next;
    });
  }, []);
  const value = useMemo(() => ({ store, user, ctx, revision, scope, setScope }), [store, user, ctx, revision, scope, setScope]);
  return <DocsDataContext.Provider value={value}>{children}</DocsDataContext.Provider>;
}

export function useDocsData(): DocsDataValue {
  const v = useContext(DocsDataContext);
  if (!v) throw new Error("useDocsData outside <DocsDataProvider>");
  return v;
}

export function useOps(): OpsContext {
  return useDocsData().ctx;
}

export function useScope(): [Scope, (patch: Partial<Scope>) => void] {
  const { scope, setScope } = useDocsData();
  return [scope, setScope];
}

export function useCan(action: OpsAction): boolean {
  return can(useDocsData().user, action);
}

export interface OpsQuery<T> {
  data: T | undefined;
  error: Error | null;
}

// Runs a synchronous read op, recomputed on every store change (and when
// `deps` change). Errors (incl. unimplemented stubs) are returned, never thrown.
export function useOpsQuery<T>(fn: (ctx: OpsContext) => T, deps: unknown[] = []): OpsQuery<T> {
  const { ctx, revision } = useDocsData();
  return useMemo(() => {
    try {
      return { data: fn(ctx), error: null };
    } catch (err) {
      return { data: undefined, error: err as Error };
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ctx, revision, ...deps]);
}

export function useDocs(opts: ListDocsOptions = {}): OpsQuery<DocSummary[]> {
  const [scope] = useScope();
  const key = JSON.stringify(opts);
  return useOpsQuery((ctx) => listDocs(ctx, { version: scope.version, locale: scope.locale, ...opts }), [scope.version, scope.locale, key]);
}

export function useDoc(ref: string | null | undefined): OpsQuery<DocDetails | null> {
  return useOpsQuery((ctx) => (ref ? getDoc(ctx, ref) : null), [ref]);
}

export function useSiteConfig(): OpsQuery<SiteConfig> {
  return useOpsQuery((ctx) => getSiteConfig(ctx));
}

// Human message of an op / store error.
export function errorMessage(err: unknown): string {
  if (err instanceof OpsError) {
    if (err.code === "forbidden") return i18n.t("errors.forbidden");
    return err.message;
  }
  return err instanceof Error ? err.message : String(err);
}

// Runs a write op with a success / error toast. Returns the result, or
// undefined when it failed.
export async function runOp<T>(work: () => Promise<T> | T, opts: { success?: string; quiet?: boolean } = {}): Promise<T | undefined> {
  try {
    const result = await work();
    if (opts.success) toast.success(opts.success);
    return result;
  } catch (err) {
    console.error(err);
    if (!opts.quiet) toast.error(errorMessage(err));
    return undefined;
  }
}

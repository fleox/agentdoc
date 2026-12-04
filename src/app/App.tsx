// Root component (mirror of AgentCRM src/app/App.tsx). Not configured →
// the setup feature's unconfigured routes (wizard). Configured → boot the
// data store: identity (→ login screen slot: git token, folder access…)
// → ready() (→ passphrase prompt for an encrypted journal) → empty
// project (→ create from a template / import a Docusaurus folder) →
// AuthProvider + DocsDataProvider + HashRouter + Layout with every
// feature's routes.

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createHashRouter, HashRouter, Navigate, Outlet, Route, RouterProvider, Routes, type RouteObject } from "react-router-dom";
import { I18nextProvider, useTranslation } from "react-i18next";
import { AlertTriangle, BookOpen, FolderInput, KeyRound, LayoutTemplate, Sparkles } from "lucide-react";
import i18n from "../i18n";
import { Button, Card, ConfirmHost, EmptyState, FormField, Input, Note, Spinner, ToastContainer } from "../components/ui";
import { getDataStore, resetDataStore } from "../data";
import type { DataStore, StoreIdentity } from "../data/types";
import { setStorageConfigSource } from "../shared/storage/registry";
import { forgetSecrets, getHostingSecrets, getRuntimeConfig, resetRuntimeConfigCache, saveLocalRuntimeConfig, setPassphrase, type RuntimeConfig } from "../lib/runtimeConfig";
import { createOpsContext } from "../ops/context";
import { seedNewProject } from "./seed";
import { importDocusaurus } from "../ops/importExport";
import type { DocUser } from "../core/types";
import { isLocalFolderSupported, pickLocalFolder } from "../shared/git";
import { AppControlContext, useAppControl, type AppControl } from "./appControl";
import { AuthProvider, resolveDocUser } from "./AuthContext";
import { DocsDataProvider, errorMessage } from "./DocsDataContext";
import { getFeatures, getSlot, useFeatures } from "./featureRegistry";
import { Layout } from "./Layout";
import { paths } from "./paths";
import { hasDocusaurusConfig, readDirectoryHandle, readFileList } from "./projectFiles";
import { missingDataAccess } from "./access";

export { useAppControl };

export function App() {
  const [version, setVersion] = useState(0);
  const config = useMemo(() => {
    resetRuntimeConfigCache();
    return getRuntimeConfig();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version]);
  const control = useMemo<AppControl>(
    () => ({
      reconfigure: () => {
        resetRuntimeConfigCache();
        resetDataStore();
        setVersion((v) => v + 1);
      },
    }),
    [],
  );
  return (
    <I18nextProvider i18n={i18n}>
      <AppControlContext.Provider value={control}>
        {config ? <ConfiguredApp key={version} config={config} /> : <UnconfiguredApp />}
        <ToastContainer />
        <ConfirmHost />
      </AppControlContext.Provider>
    </I18nextProvider>
  );
}

function UnconfiguredApp() {
  const { t } = useTranslation();
  const routes = getFeatures().flatMap((f) => f.unconfiguredRoutes ?? []);
  return (
    <HashRouter>
      <Routes>
        {routes.map((r) => (
          <Route key={r.path} path={r.path} element={r.element} />
        ))}
        {!routes.some((r) => r.path === "*" || r.path === "/*") && (
          <Route
            path="*"
            element={
              <CenteredScreen>
                <EmptyState icon={<BookOpen />} title={t("setupRequired.title")} />
              </CenteredScreen>
            }
          />
        )}
      </Routes>
    </HashRouter>
  );
}

// ─── Boot ───────────────────────────────────────────────────────────────

type BootState =
  | { phase: "loading" }
  | { phase: "signIn"; store: DataStore }
  | { phase: "passphrase"; store: DataStore; wrong: boolean }
  | { phase: "empty"; store: DataStore; identity: StoreIdentity }
  | { phase: "ready"; store: DataStore; identity: StoreIdentity; user: DocUser }
  | { phase: "error"; error: Error };

export function CenteredScreen({ children }: { children: ReactNode }) {
  return <div className="flex min-h-screen items-center justify-center bg-surface-50 p-6 dark:bg-surface-950">{children}</div>;
}

// A project is empty when it has no doc and no site config yet.
export function isEmptyProject(store: DataStore): boolean {
  return store.list("docs").length === 0 && !store.get("config", "site");
}

function ConfiguredApp({ config }: { config: RuntimeConfig }) {
  const [state, setState] = useState<BootState>({ phase: "loading" });
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => setAttempt((a) => a + 1), []);

  useEffect(() => {
    let cancelled = false;
    const set = (s: BootState) => !cancelled && setState(s);
    (async () => {
      let store: DataStore;
      try {
        store = await getDataStore();
      } catch (err) {
        return set({ phase: "error", error: err as Error });
      }
      try {
        if ((await missingDataAccess(config)).length) return set({ phase: "signIn", store });
        const identity = await store.identity();
        if (!identity) return set({ phase: "signIn", store });
        await store.ready();
        // Hosting target of the siteFiles facade (admin deploy): public part
        // in the runtime config, secrets in this browser.
        setStorageConfigSource(async () => (config.hosting ? { connectorId: config.hosting.connectorId, settings: { ...config.hosting.settings, ...getHostingSecrets(config) } } : null));
        if (isEmptyProject(store)) return set({ phase: "empty", store, identity });
        set({ phase: "ready", store, identity, user: resolveDocUser(store, identity) });
      } catch (err) {
        const e = err as Error & { reason?: string };
        if (e.name === "PassphraseError") return set({ phase: "passphrase", store, wrong: e.reason === "wrong" });
        set({ phase: "error", error: e });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [attempt, config]);

  const signOut = useCallback(async () => {
    forgetSecrets(config);
    resetDataStore();
    retry();
  }, [config, retry]);

  switch (state.phase) {
    case "loading":
      return (
        <CenteredScreen>
          <Spinner size="lg" />
        </CenteredScreen>
      );
    case "error":
      return <BootError error={state.error} onRetry={retry} />;
    case "passphrase":
      return <PassphraseGate config={config} wrong={state.wrong} onSubmit={retry} />;
    case "signIn":
      return <SignInScreen onSignedIn={retry} />;
    case "empty":
      return <EmptyProject store={state.store} onDone={retry} />;
    case "ready":
      return (
        <AuthProvider backend={config.backend} identity={state.identity} user={state.user} onSignOut={signOut}>
          <DocsDataProvider store={state.store} user={state.user}>
            <Shell role={state.user.role} />
          </DocsDataProvider>
        </AuthProvider>
      );
  }
}

function Shell({ role }: { role: DocUser["role"] }) {
  const features = useFeatures();
  // Data router (useBlocker for unsaved-changes guards). Built once per
  // feature set / role.
  const router = useMemo(() => {
    const routes = features.flatMap((f) => f.routes.filter((r) => !r.roles || r.roles.includes(role)));
    const children: RouteObject[] = [
      ...routes.map((r) => ({ path: r.path, element: r.element })),
      ...(routes.some((r) => r.path === "/") ? [] : [{ path: "/", element: <Navigate to={paths.docs()} replace /> }]),
      { path: "/setup/*", element: <Navigate to="/" replace /> },
      { path: "*", element: <NotFound /> },
    ];
    return createHashRouter([
      {
        element: (
          <Layout>
            <Outlet />
          </Layout>
        ),
        children,
      },
    ]);
  }, [features, role]);
  useEffect(() => () => router.dispose(), [router]);
  return <RouterProvider router={router} />;
}

function NotFound() {
  const { t } = useTranslation();
  return (
    <EmptyState
      className="py-24"
      title={t("app.notFound")}
      action={
        <Button variant="outline" onClick={() => (window.location.hash = "#/")}>
          {t("app.backHome")}
        </Button>
      }
    />
  );
}

function BootError({ error, onRetry }: { error: Error; onRetry(): void }) {
  const { t } = useTranslation();
  const control = useAppControl();
  return (
    <CenteredScreen>
      <Card className="w-full max-w-md">
        <EmptyState
          icon={<AlertTriangle />}
          title={t("app.loadError")}
          description={<span className="break-words font-mono text-xs">{error.message}</span>}
          action={
            <div className="flex gap-2">
              <Button variant="primary" onClick={onRetry}>
                {t("app.retry")}
              </Button>
              <Button
                variant="ghost"
                onClick={() => {
                  saveLocalRuntimeConfig(null);
                  control.reconfigure();
                }}
              >
                {t("app.resetSetup")}
              </Button>
            </div>
          }
        />
      </Card>
    </CenteredScreen>
  );
}

function PassphraseGate({ config, wrong, onSubmit }: { config: RuntimeConfig; wrong: boolean; onSubmit(): void }) {
  const { t } = useTranslation();
  const [value, setValue] = useState("");
  return (
    <CenteredScreen>
      <Card className="w-full max-w-sm">
        <form
          data-form-type="other"
          onSubmit={(e) => {
            e.preventDefault();
            setPassphrase(config, value.trim());
            onSubmit();
          }}
          className="space-y-4"
        >
          <div className="flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-surface-500" />
            <h1 className="text-base font-semibold">{t("app.passphraseTitle")}</h1>
          </div>
          <p className="text-sm text-surface-500">{t("app.passphraseHint")}</p>
          <FormField label={t("app.passphrase")} htmlFor="passphrase" error={wrong ? t("app.passphraseWrong") : undefined}>
            <Input id="passphrase" type="password" autoComplete="off" autoFocus value={value} onChange={(e) => setValue(e.target.value)} invalid={wrong} />
          </FormField>
          <Button type="submit" variant="primary" className="w-full" disabled={!value.trim()} icon={<KeyRound />}>
            {t("app.unlock")}
          </Button>
        </form>
      </Card>
    </CenteredScreen>
  );
}

function SignInScreen({ onSignedIn }: { onSignedIn(): void }) {
  const { t } = useTranslation();
  const Login = getSlot("loginScreen")[0];
  if (Login) return <Login onSignedIn={onSignedIn} />;
  return (
    <CenteredScreen>
      <EmptyState icon={<KeyRound />} title={t("errors.forbidden")} />
    </CenteredScreen>
  );
}

// A configured but empty project: start from a template or import an
// existing Docusaurus folder.
export function EmptyProject({ store, onDone }: { store: DataStore; onDone(): void }) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState<"starter" | "empty" | "import" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);
  const ctx = useMemo(() => createOpsContext(store, null), [store]);

  const seed = async (template: "starter" | "empty") => {
    setBusy(template);
    setError(null);
    try {
      await seedNewProject(ctx, { template, title: title.trim() || undefined, locale: i18n.language === "fr" ? "fr" : "en" });
      onDone();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const importFiles = async (load: () => Promise<Map<string, string | Uint8Array>>) => {
    setBusy("import");
    setError(null);
    try {
      const files = await load();
      if (!hasDocusaurusConfig(files.keys()) && ![...files.keys()].some((p) => p.startsWith("docs/"))) throw new Error(t("app.empty.notDocusaurus"));
      await importDocusaurus(ctx, files, {});
      onDone();
    } catch (err) {
      if ((err as Error).name !== "AbortError") setError(errorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const pickFolder = () => {
    if (isLocalFolderSupported()) void importFiles(async () => readDirectoryHandle(await pickLocalFolder()));
    else fileInput.current?.click();
  };

  return (
    <CenteredScreen>
      <Card className="w-full max-w-lg">
        <div className="space-y-5 p-2">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-surface-900 text-white dark:bg-white dark:text-surface-900">
              <Sparkles className="h-5 w-5" />
            </span>
            <div>
              <h1 className="text-base font-semibold">{t("app.empty.title")}</h1>
              <p className="text-sm text-surface-500">{t("app.empty.hint")}</p>
            </div>
          </div>
          <FormField label={t("app.empty.siteTitle")} htmlFor="empty-title">
            <Input id="empty-title" value={title} placeholder="My Docs" onChange={(e) => setTitle(e.target.value)} />
          </FormField>
          <div className="grid gap-2 sm:grid-cols-2">
            <Button variant="primary" icon={<LayoutTemplate />} loading={busy === "starter"} disabled={!!busy} onClick={() => void seed("starter")}>
              {t("app.empty.starter")}
            </Button>
            <Button variant="outline" loading={busy === "empty"} disabled={!!busy} onClick={() => void seed("empty")}>
              {t("app.empty.blank")}
            </Button>
          </div>
          <div className="rounded-lg border border-dashed border-surface-300 p-3 dark:border-surface-700">
            <p className="text-sm font-medium">{t("app.empty.importTitle")}</p>
            <p className="mb-2 text-xs text-surface-500">{t("app.empty.importHint")}</p>
            <Button size="sm" icon={<FolderInput />} loading={busy === "import"} disabled={!!busy} onClick={pickFolder}>
              {t("app.empty.importButton")}
            </Button>
            <input
              ref={fileInput}
              type="file"
              className="hidden"
              multiple
              {...({ webkitdirectory: "", directory: "" } as Record<string, string>)}
              onChange={(e) => {
                const list = e.target.files;
                if (list?.length) void importFiles(() => readFileList(list));
                e.target.value = "";
              }}
            />
          </div>
          {error && <Note tone="danger">{error}</Note>}
        </div>
      </Card>
    </CenteredScreen>
  );
}

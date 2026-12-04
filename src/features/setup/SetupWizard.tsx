// Setup wizard (mirror of cms-ia SetupForm / AgentCRM SetupWizard):
// Terms → Content (where the docs live) → Hosting (where the site is
// published) → Install (seed a starter project or import the existing
// Docusaurus project found there; optionally deploy the admin to /admin/).

import i18next from "i18next";
import { useCallback, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { BookOpen, CheckCircle2, Cloud, Download, ExternalLink, FolderOpen, Github, Gitlab, Globe, HardDrive, Loader2, Monitor, Package, Rocket, XCircle } from "lucide-react";
import { Button, Card, Checkbox, downloadBlob, FormField, Input, Note, Select } from "../../components/ui";
import { useAppControl } from "../../app/appControl";
import { isSupportedLocale, LOCALE_LABELS, setActiveLocale, SUPPORTED_LOCALES } from "../../i18n";
import { cn } from "../../shared/lib/utils";
import { ChoiceCards, ConnectorFields, FolderPicker, RecommendedBadge, SectionTitle, StepFooter, Stepper } from "./components/SetupUi";
import { configJsBlob } from "./services/adminDeploy";
import { install, SetupError, testContent, type InstallResult } from "./services/installers";
import { CONTENT_FIELDS, CONTENT_PRESETS, HOSTING_FIELDS, hostingOption, missingRequired, type ContentLocationId, type HostingOptionId } from "./services/locations";

type StepId = "terms" | "content" | "hosting" | "install";
const STEPS: StepId[] = ["terms", "content", "hosting", "install"];

export interface WizardState {
  contentId: ContentLocationId;
  content: Record<string, unknown>;
  folderName: string | null;
  hostingId: HostingOptionId;
  hosting: Record<string, unknown>;
  deployAdmin: boolean;
  folder: string;
  title: string;
  template: "starter" | "empty" | "import";
}

export const initialWizardState: WizardState = {
  contentId: "github",
  content: { ...CONTENT_PRESETS.github },
  folderName: null,
  hostingId: "github-pages",
  hosting: { ...hostingOption("github-pages").preset },
  deployAdmin: true,
  folder: "admin",
  title: "",
  template: "starter",
};

interface StepProps {
  state: WizardState;
  update(patch: Partial<WizardState>): void;
  onBack(): void;
  onNext(): void;
}

export function setupErrorMessage(t: (k: string, o?: Record<string, unknown>) => string, err: unknown): string {
  if (err instanceof SetupError) return t(`errors.${err.kind}`, { detail: err.detail ?? "" });
  return (err as Error)?.message ?? String(err);
}

export function SetupWizard() {
  const { t, i18n } = useTranslation("setup");
  const [state, setState] = useState<WizardState>(initialWizardState);
  const [step, setStep] = useState<StepId>("terms");
  const update = useCallback((patch: Partial<WizardState>) => setState((s) => ({ ...s, ...patch })), []);
  const go = (delta: 1 | -1) => setStep((cur) => STEPS[Math.max(0, Math.min(STEPS.length - 1, STEPS.indexOf(cur) + delta))]);
  const props: StepProps = { state, update, onBack: () => go(-1), onNext: () => go(1) };

  return (
    <div className="min-h-screen bg-surface-50 px-4 py-8 dark:bg-surface-950 sm:py-12">
      <div className="mx-auto w-full max-w-2xl space-y-5">
        <header className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-surface-900 text-white dark:bg-white dark:text-surface-900">
              <BookOpen className="h-4 w-4" />
            </span>
            <div>
              <h1 className="text-base font-semibold text-surface-900 dark:text-white">{t("wizard.title")}</h1>
              <p className="text-xs text-surface-500">{t("wizard.subtitle")}</p>
            </div>
          </div>
          <Select
            aria-label={t("wizard.language")}
            className="w-32"
            value={isSupportedLocale(i18n.language) ? i18n.language : "en"}
            onChange={(e) => void setActiveLocale(e.target.value as (typeof SUPPORTED_LOCALES)[number])}
            options={SUPPORTED_LOCALES.map((l) => ({ value: l, label: LOCALE_LABELS[l] }))}
          />
        </header>
        <Stepper steps={STEPS.map((id) => ({ id, label: t(`wizard.steps.${id}`) }))} current={step} />
        <Card className="p-5 sm:p-6">
          {step === "terms" && (
            <TermsStep
              onNext={() => go(1)}
              onQuickStart={() => {
                update({ contentId: "browser", content: {}, hostingId: "zip", hosting: {}, deployAdmin: false });
                setStep("install");
              }}
            />
          )}
          {step === "content" && <ContentStep {...props} />}
          {step === "hosting" && <HostingStep {...props} />}
          {step === "install" && <InstallStep {...props} />}
        </Card>
      </div>
    </div>
  );
}

function TermsStep({ onNext, onQuickStart }: { onNext(): void; onQuickStart(): void }) {
  const { t } = useTranslation("setup");
  const [accepted, setAccepted] = useState(false);
  return (
    <form
      data-form-type="other"
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        if (accepted) onNext();
      }}
    >
      <SectionTitle hint={t("terms.hint")}>{t("terms.title")}</SectionTitle>
      <ul className="space-y-2 text-sm text-surface-700 dark:text-surface-300">
        {(["static", "docusaurus", "yourData", "secrets", "warranty"] as const).map((k) => (
          <li key={k} className="flex gap-2">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-accent-600" />
            <span>{t(`terms.points.${k}`)}</span>
          </li>
        ))}
      </ul>
      <Checkbox label={t("terms.accept")} checked={accepted} onChange={(e) => setAccepted(e.target.checked)} />
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-dashed border-surface-300 p-3 dark:border-surface-700">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-sm font-medium">
            <Monitor className="h-4 w-4 text-surface-500" /> {t("terms.quickTitle")}
          </p>
          <p className="text-xs text-surface-500">{t("terms.quickHint")}</p>
        </div>
        <Button size="sm" disabled={!accepted} onClick={onQuickStart}>
          {t("terms.quickStart")}
        </Button>
      </div>
      <StepFooter nextDisabled={!accepted} nextLabel={t("terms.start")} />
    </form>
  );
}

function ContentStep({ state, update, onBack, onNext }: StepProps) {
  const { t } = useTranslation("setup");
  const [testing, setTesting] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; detail: string } | null>(null);
  const fields = CONTENT_FIELDS[state.contentId];
  const missing = missingRequired(fields, state.content);
  const needsFolder = state.contentId === "local-folder" && !state.folderName;
  const test = async () => {
    setTesting(true);
    setResult(null);
    try {
      const detail = await testContent({ locationId: state.contentId, settings: state.content });
      setResult({ ok: true, detail });
      return true;
    } catch (err) {
      setResult({ ok: false, detail: setupErrorMessage(t, err) });
      return false;
    } finally {
      setTesting(false);
    }
  };
  return (
    <form
      data-form-type="other"
      className="space-y-5"
      onSubmit={async (e) => {
        e.preventDefault();
        if (missing.length || needsFolder) return;
        if (state.contentId === "browser" || (await test())) onNext();
      }}
    >
      <SectionTitle hint={t("content.hint")}>{t("content.title")}</SectionTitle>
      <ChoiceCards<ContentLocationId>
        value={state.contentId}
        onChange={(contentId) => {
          update({ contentId, content: { ...CONTENT_PRESETS[contentId] }, folderName: null, ...(contentId === "browser" ? { hostingId: "zip" as const, hosting: {} } : {}) });
          setResult(null);
        }}
        choices={[
          { id: "github", icon: <Github />, title: t("content.options.github.title"), description: t("content.options.github.description"), badge: <RecommendedBadge /> },
          { id: "gitlab", icon: <Gitlab />, title: t("content.options.gitlab.title"), description: t("content.options.gitlab.description") },
          { id: "local-folder", icon: <FolderOpen />, title: t("content.options.local-folder.title"), description: t("content.options.local-folder.description") },
          { id: "browser", icon: <Monitor />, title: t("content.options.browser.title"), description: t("content.options.browser.description") },
        ]}
      />
      {state.contentId === "local-folder" && <FolderPicker handleKey="data-folder" picked={state.folderName} onPicked={(folderName) => update({ folderName })} />}
      {fields.length > 0 && <ConnectorFields idPrefix="content" fields={fields} value={state.content} onChange={(content) => update({ content })} />}
      <Note tone="info">{t(`content.options.${state.contentId}.details`)}</Note>
      {result && (
        <Note tone={result.ok ? "success" : "danger"} title={result.ok ? t("content.testOk") : t("content.testFailed")}>
          {result.detail}
        </Note>
      )}
      <StepFooter onBack={onBack} busy={testing} nextDisabled={missing.length > 0 || needsFolder} />
    </form>
  );
}

function HostingStep({ state, update, onBack, onNext }: StepProps) {
  const { t } = useTranslation("setup");
  const fields = state.hostingId === "none" ? [] : HOSTING_FIELDS[state.hostingId];
  const missing = missingRequired(fields, state.hosting);
  const icons: Record<HostingOptionId, ReactNode> = {
    "github-pages": <Github />,
    "gitlab-pages": <Gitlab />,
    "cloudflare-pages": <Cloud />,
    s3: <HardDrive />,
    "local-folder": <FolderOpen />,
    zip: <Package />,
    none: <XCircle />,
  };
  return (
    <form
      data-form-type="other"
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        if (!missing.length) onNext();
      }}
    >
      <SectionTitle hint={t("hosting.hint")}>{t("hosting.title")}</SectionTitle>
      <ChoiceCards<HostingOptionId>
        columns={2}
        value={state.hostingId}
        onChange={(hostingId) => update({ hostingId, hosting: { ...hostingOption(hostingId).preset } })}
        choices={(["github-pages", "gitlab-pages", "cloudflare-pages", "s3", "local-folder", "zip", "none"] as HostingOptionId[]).map((id) => ({
          id,
          icon: icons[id],
          title: t(`hosting.options.${id}.title`),
          description: t(`hosting.options.${id}.description`),
        }))}
      />
      {state.hostingId === "local-folder" && <FolderPicker handleKey="publish-target" picked={(state.hosting.folderName as string) ?? null} onPicked={(folderName) => update({ hosting: { ...state.hosting, folderName } })} />}
      {fields.length > 0 && <ConnectorFields idPrefix="hosting" fields={fields} value={state.hosting} onChange={(hosting) => update({ hosting })} />}
      {state.hostingId !== "none" && (
        <div className="space-y-2 rounded-lg border border-surface-200 p-3 dark:border-surface-800">
          <Checkbox label={state.hostingId === "zip" ? t("hosting.adminZip") : t("hosting.deployAdmin")} checked={state.deployAdmin} onChange={(e) => update({ deployAdmin: e.target.checked })} />
          {state.deployAdmin && state.hostingId !== "zip" && (
            <FormField label={t("hosting.folder")} htmlFor="admin-folder" help={t("hosting.folderHelp")}>
              <Input id="admin-folder" className="max-w-[12rem]" value={state.folder} onChange={(e) => update({ folder: e.target.value })} />
            </FormField>
          )}
        </div>
      )}
      <StepFooter onBack={onBack} nextDisabled={missing.length > 0} />
    </form>
  );
}

type LogLine = { id: string; label: string; status: "running" | "done" | "error" };

function InstallStep({ state, update, onBack }: StepProps) {
  const { t } = useTranslation("setup");
  const control = useAppControl();
  const [log, setLog] = useState<LogLine[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<InstallResult | null>(null);

  const run = async () => {
    setBusy(true);
    setError(null);
    setLog([]);
    const progress = {
      step: (id: string, detail?: string) =>
        setLog((l) => {
          const label = `${t(`install.steps.${id}`)}${detail ? ` ${detail}` : ""}`;
          const i = l.findIndex((x) => x.id === id);
          if (i === -1) return [...l, { id, label, status: "running" as const }];
          const next = [...l];
          next[i] = { ...next[i], label, status: "running" };
          return next;
        }),
      done: (id: string) => setLog((l) => l.map((x) => (x.id === id ? { ...x, label: t(`install.steps.${id}`), status: "done" as const } : x))),
    };
    try {
      const res = await install(
        {
          content: { locationId: state.contentId, settings: state.content },
          hosting: { optionId: state.hostingId, settings: state.hosting, deployAdmin: state.deployAdmin, folder: state.folder },
          project: { title: state.title, template: state.template, locale: i18next.language === "fr" ? "fr" : "en" },
        },
        progress,
      );
      setResult(res);
    } catch (err) {
      setLog((l) => l.map((x) => (x.status === "running" ? { ...x, status: "error" } : x)));
      setError(setupErrorMessage(t, err));
    } finally {
      setBusy(false);
    }
  };

  if (result) {
    return (
      <div className="space-y-5">
        <div className="flex items-center gap-3">
          <CheckCircle2 className="h-8 w-8 text-emerald-600" />
          <div>
            <h2 className="text-base font-semibold">{t("install.doneTitle")}</h2>
            <p className="text-sm text-surface-500">{t(`install.mode.${result.mode}`)}</p>
          </div>
        </div>
        {result.adminUrl && (
          <Note tone="success" title={t("install.adminDeployed")}>
            <a className="inline-flex items-center gap-1 font-medium underline" href={result.adminUrl} target="_blank" rel="noreferrer">
              {result.adminUrl} <ExternalLink className="h-3 w-3" />
            </a>
          </Note>
        )}
        {result.adminError && (
          <Note tone="warning" title={t("install.adminFailed")}>
            {result.adminError}
          </Note>
        )}
        {result.adminZip && (
          <Button icon={<Download />} onClick={() => downloadBlob("agentdoc-admin.zip", result.adminZip!)}>
            agentdoc-admin.zip
          </Button>
        )}
        {result.runtime.backend !== "local" && !result.adminUrl && (
          <Note tone="info" title={t("install.configJsTitle")}>
            <p>{t("install.configJsBody")}</p>
            <Button size="sm" className="mt-2" icon={<Download />} onClick={() => downloadBlob("config.js", configJsBlob(result.runtime))}>
              config.js
            </Button>
          </Note>
        )}
        <div className="flex justify-end">
          <Button variant="primary" icon={<Rocket />} onClick={() => control.reconfigure()}>
            {t("install.open")}
          </Button>
        </div>
      </div>
    );
  }

  const rows: [string, string][] = [
    [t("install.summary.content"), t(`content.options.${state.contentId}.title`) + (state.contentId === "github" ? ` · ${state.content.owner}/${state.content.repo}@${state.content.branch}` : state.contentId === "gitlab" ? ` · ${state.content.project}@${state.content.branch}` : state.folderName ? ` · ${state.folderName}` : "")],
    [t("install.summary.hosting"), t(`hosting.options.${state.hostingId}.title`) + (typeof state.hosting.siteUrl === "string" && state.hosting.siteUrl ? ` · ${state.hosting.siteUrl}` : "")],
  ];

  return (
    <form
      data-form-type="other"
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        if (!busy) void run();
      }}
    >
      <SectionTitle hint={t("install.hint")}>{t("install.title")}</SectionTitle>
      <dl className="divide-y divide-surface-100 rounded-lg border border-surface-200 text-sm dark:divide-surface-800 dark:border-surface-800">
        {rows.map(([k, v]) => (
          <div key={k} className="flex gap-4 px-3 py-2">
            <dt className="w-32 shrink-0 text-surface-500">{k}</dt>
            <dd className="min-w-0 break-words font-medium text-surface-900 dark:text-surface-100">{v}</dd>
          </div>
        ))}
      </dl>
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField label={t("install.siteTitle")} htmlFor="site-title" help={t("install.siteTitleHelp")}>
          <Input id="site-title" value={state.title} placeholder="My Docs" onChange={(e) => update({ title: e.target.value })} />
        </FormField>
        <FormField label={t("install.template")} htmlFor="site-template" help={t("install.templateHelp")}>
          <Select
            id="site-template"
            value={state.template}
            onChange={(e) => update({ template: e.target.value as WizardState["template"] })}
            options={[
              { value: "starter", label: t("install.templates.starter") },
              { value: "empty", label: t("install.templates.empty") },
              { value: "import", label: t("install.templates.import") },
            ]}
          />
        </FormField>
      </div>
      {log.length > 0 && (
        <ul className="space-y-1.5 rounded-lg bg-surface-50 p-3 text-xs dark:bg-surface-950" aria-live="polite">
          {log.map((l) => (
            <li key={l.id} className="flex items-center gap-2">
              <span className={cn("inline-flex [&>svg]:h-3.5 [&>svg]:w-3.5", l.status === "done" && "text-emerald-600", l.status === "error" && "text-red-600", l.status === "running" && "text-surface-500")}>
                <span className={cn("inline-flex", l.status !== "running" && "hidden")}>
                  <Loader2 className="animate-spin" />
                </span>
                <span className={cn("inline-flex", l.status !== "done" && "hidden")}>
                  <CheckCircle2 />
                </span>
                <span className={cn("inline-flex", l.status !== "error" && "hidden")}>
                  <XCircle />
                </span>
              </span>
              <span>{l.label}</span>
            </li>
          ))}
        </ul>
      )}
      {error && (
        <Note tone="danger" title={t("install.failed")}>
          {error}
        </Note>
      )}
      <StepFooter onBack={busy ? undefined : onBack} busy={busy} nextLabel={error ? t("install.retry") : t("install.run")} nextIcon={<Rocket />} />
      <p className="flex items-center gap-1.5 text-xs text-surface-400">
        <Globe className="h-3 w-3" /> {t("install.footer")}
      </p>
    </form>
  );
}

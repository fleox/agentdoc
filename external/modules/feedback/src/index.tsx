// Page feedback — an AgentDoc module extension.
//
//   - publish hook `page.html`: a "Was this page helpful?" widget at the end
//     of the article of every doc page (static HTML; client.js handles the clicks),
//   - a settings page (Settings → Extensions → Page feedback) editing the
//     module configuration (config/modules → config.feedback),
//   - an AI tool `feedback_settings` (MCP, assistant, `agentdoc tools`).
//
// Answers go nowhere by default (the widget only thanks the reader). Set an
// endpoint YOU own (a form service, your analytics) to receive
// { page, helpful, locale } as a JSON POST — AgentDoc has no server.

import { useEffect, useState } from "react";
import { Button, defineModule, escapeAttr, escapeHtml, FieldRow, Input, ops, runOp, SectionCard, Switch, useModuleConfig, useOps, type OpsContext } from "@agent-doc/runtime";

const ID = "feedback";

export interface FeedbackConfig {
  question?: string;
  yes?: string;
  no?: string;
  thanks?: string;
  // https URL receiving a JSON POST per answer (optional).
  endpoint?: string;
  // Also show it on blog posts.
  blog?: boolean;
}

const DEFAULTS: Record<"en" | "fr", Required<Omit<FeedbackConfig, "endpoint" | "blog">>> = {
  en: { question: "Was this page helpful?", yes: "Yes", no: "No", thanks: "Thanks for your feedback!" },
  fr: { question: "Cette page vous a-t-elle été utile ?", yes: "Oui", no: "Non", thanks: "Merci pour votre retour !" },
};

function readConfig(ctx: OpsContext): FeedbackConfig {
  const c = ops.getModuleConfig<FeedbackConfig>(ctx, ID);
  return c && typeof c === "object" ? c : {};
}

export function widgetHtml(config: FeedbackConfig, locale: string, page: string): string {
  const d = DEFAULTS[locale.startsWith("fr") ? "fr" : "en"];
  const text = (v: string | undefined, fallback: string) => escapeHtml(v?.trim() || fallback);
  const endpoint = config.endpoint && /^https:\/\/\S+$/.test(config.endpoint) ? ` data-endpoint="${escapeAttr(config.endpoint)}"` : "";
  return (
    `<aside class="adoc-feedback" data-page="${escapeAttr(page)}" data-locale="${escapeAttr(locale)}"${endpoint} aria-live="polite">` +
    `<span class="adoc-feedback-question">${text(config.question, d.question)}</span>` +
    `<span class="adoc-feedback-buttons"><button type="button" data-helpful="yes">${text(config.yes, d.yes)}</button><button type="button" data-helpful="no">${text(config.no, d.no)}</button></span>` +
    `<span class="adoc-feedback-thanks" hidden>${text(config.thanks, d.thanks)}</span>` +
    `</aside>`
  );
}

function SettingsPage() {
  const ctx = useOps();
  const stored = useModuleConfig<FeedbackConfig>(ID);
  const [draft, setDraft] = useState<FeedbackConfig>(stored ?? {});
  // Reset the form only when the stored configuration really changes.
  const storedKey = JSON.stringify(stored ?? {});
  useEffect(() => setDraft(stored ?? {}), [storedKey]);
  const set = (patch: Partial<FeedbackConfig>) => setDraft((d) => ({ ...d, ...patch }));
  const endpointOk = !draft.endpoint || /^https:\/\/\S+$/.test(draft.endpoint);
  return (
    <SectionCard title="Page feedback" description="A “Was this page helpful?” widget at the end of every doc page. Leave a field empty to use the default (English / French).">
      <FieldRow label="Question">
        <Input value={draft.question ?? ""} placeholder={DEFAULTS.en.question} onChange={(e) => set({ question: e.target.value })} />
      </FieldRow>
      <FieldRow label="Buttons">
        <div style={{ display: "flex", gap: "0.5rem" }}>
          <Input value={draft.yes ?? ""} placeholder={DEFAULTS.en.yes} onChange={(e) => set({ yes: e.target.value })} />
          <Input value={draft.no ?? ""} placeholder={DEFAULTS.en.no} onChange={(e) => set({ no: e.target.value })} />
        </div>
      </FieldRow>
      <FieldRow label="Thank-you message">
        <Input value={draft.thanks ?? ""} placeholder={DEFAULTS.en.thanks} onChange={(e) => set({ thanks: e.target.value })} />
      </FieldRow>
      <FieldRow label="Endpoint (optional)" help="An https URL you own that receives { page, helpful, locale } as JSON. Without it answers are not collected.">
        <Input value={draft.endpoint ?? ""} placeholder="https://…" onChange={(e) => set({ endpoint: e.target.value })} />
      </FieldRow>
      <FieldRow label="Blog posts">
        <Switch checked={draft.blog === true} onChange={(blog) => set({ blog })} label="Also show it on blog posts" />
      </FieldRow>
      <div>
        <Button variant="primary" disabled={!endpointOk} onClick={() => void runOp(() => ops.setModuleConfig(ctx, ID, draft), { success: "Saved — republish to update the site." })}>
          Save
        </Button>
      </div>
    </SectionCard>
  );
}

export default defineModule({
  id: ID,
  apiVersion: "1.0.0",
  settingsPage: SettingsPage,
  register(api) {
    // `page.html` sees the final document: the widget goes at the end of the
    // page's article (any theme), else just before </body>.
    api.addFilter("page.html", (html, info) => {
      const config = readConfig(info.ctx as OpsContext);
      const kinds = config.blog ? ["doc", "blogPost"] : ["doc"];
      if (!kinds.includes(info.kind)) return html;
      const widget = widgetHtml(config, info.locale, info.path);
      const at = html.lastIndexOf("</article>");
      if (at >= 0) return html.slice(0, at) + widget + html.slice(at);
      const end = html.lastIndexOf("</body>");
      return end >= 0 ? html.slice(0, end) + widget + html.slice(end) : html + widget;
    });
  },
  aiTools: [
    {
      name: "feedback_settings",
      description:
        'Read the settings of the "Was this page helpful?" widget (Page feedback extension): question, button labels, thank-you text, the endpoint receiving answers (if any) and whether blog posts show it. Change them in Settings → Extensions → Page feedback.',
      inputSchema: { type: "object", properties: {} },
      mutating: false,
      handler: (ctx) => {
        const config = readConfig(ctx);
        return { enabled: true, config, defaults: DEFAULTS, collectsAnswers: !!config.endpoint, shownOn: config.blog ? ["doc pages", "blog posts"] : ["doc pages"] };
      },
    },
  ],
});

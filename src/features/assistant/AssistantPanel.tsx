// Assistant panel (mirror of AgentCRM features/assistant): chat with
// Claude using the user's own API key, tool calls over the shared AI tool
// catalog, a confirmation card before every mutating tool.
import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Check, ChevronRight, KeyRound, Loader2, Plus, Send, Sparkles, Square, Wrench, X } from "lucide-react";
import { Button, IconButton, Markdown, Note, Textarea } from "../../components/ui";
import { useDocsData, useScope, useSiteConfig } from "../../app/DocsDataContext";
import { publishTargetFor } from "../../app/hosting";
import { paths } from "../../app/paths";
import { useShellEvent } from "../../app/shellEvents";
import { setPublishTargetResolver } from "../../ai/tools";
import { cn } from "../../shared/lib/utils";
import { AssistantError, buildSystemPrompt, loadSettings, runAssistantLoop, type ContentBlock, type Message } from "./runtime";

type ToolState = { status: "pending" | "running" | "done" | "error" | "rejected"; result?: string };
type Approval = { id: string; name: string; input: Record<string, unknown>; resolve(ok: boolean): void };

const OPEN_KEY = "agentdoc.assistantOpen";

export function AssistantPanel() {
  const { t } = useTranslation("assistant");
  const { ctx, user } = useDocsData();
  const [scope] = useScope();
  const site = useSiteConfig().data;
  const location = useLocation();
  const navigate = useNavigate();
  const [open, setOpen] = useState(() => {
    try {
      return sessionStorage.getItem(OPEN_KEY) === "1";
    } catch {
      return false;
    }
  });
  const [messages, setMessages] = useState<Message[]>([]);
  const [tools, setTools] = useState<Record<string, ToolState>>({});
  const [approval, setApproval] = useState<Approval | null>(null);
  const [input, setInput] = useState("");
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const controller = useRef<AbortController | null>(null);
  const autoApproved = useRef(new Set<string>());
  const scroller = useRef<HTMLDivElement>(null);

  useShellEvent("assistant.toggle", () => setOpen((o) => !o));
  useEffect(() => {
    try {
      sessionStorage.setItem(OPEN_KEY, open ? "1" : "0");
    } catch {
      // Not persisted.
    }
  }, [open]);
  // publish_site uploads to this browser's hosting target.
  useEffect(() => {
    setPublishTargetResolver(() => publishTargetFor());
    return () => setPublishTargetResolver(null);
  }, []);
  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight });
  }, [messages, tools, approval]);

  if (!open) return null;
  const settings = loadSettings();

  const send = async () => {
    const text = input.trim();
    if (!text || running) return;
    setInput("");
    setError(null);
    const next: Message[] = [...messages, { role: "user", content: text }];
    setMessages(next);
    setRunning(true);
    const ac = new AbortController();
    controller.current = ac;
    const page = new URLSearchParams(location.search).get("id") ?? location.pathname;
    try {
      const res = await runAssistantLoop({
        ctx,
        settings,
        system: buildSystemPrompt({ siteTitle: site?.title ?? "Docs", version: scope.version, locale: scope.locale, page, styleNotes: site?.styleGuide?.notes, userName: user.name, role: user.role }),
        messages: next,
        signal: ac.signal,
        approve: (call) =>
          autoApproved.current.has(call.name)
            ? Promise.resolve(true)
            : new Promise<boolean>((resolve) => {
                setTools((s) => ({ ...s, [call.id]: { status: "pending" } }));
                setApproval({ ...call, resolve });
              }),
        onEvent: (ev) => {
          if (ev.type === "message") setMessages(ev.messages);
          if (ev.type === "tool_start") setTools((s) => ({ ...s, [ev.id]: { status: "running" } }));
          if (ev.type === "tool_end") setTools((s) => ({ ...s, [ev.id]: { status: ev.rejected ? "rejected" : ev.isError ? "error" : "done", result: ev.result } }));
        },
      });
      if (res.status === "maxIterations") setError(t("maxIterations"));
    } catch (err) {
      setError(err instanceof AssistantError && err.status === 401 ? t("badKey") : (err as Error).message);
    } finally {
      setRunning(false);
      setApproval(null);
      controller.current = null;
    }
  };

  const decide = (ok: boolean, always = false) => {
    if (!approval) return;
    if (always) autoApproved.current.add(approval.name);
    approval.resolve(ok);
    setApproval(null);
  };

  return (
    <aside className="flex h-full w-[380px] shrink-0 flex-col border-l border-surface-200 bg-white dark:border-surface-800 dark:bg-surface-950" aria-label={t("title")}>
      <div className="flex h-12 shrink-0 items-center gap-2 border-b border-surface-200 px-3 dark:border-surface-800">
        <Sparkles className="h-4 w-4 text-accent-600" />
        <span className="text-sm font-semibold">{t("title")}</span>
        <div className="ml-auto flex items-center">
          <IconButton
            size="xs"
            label={t("newChat")}
            icon={<Plus />}
            onClick={() => {
              controller.current?.abort();
              setMessages([]);
              setTools({});
              setError(null);
            }}
          />
          <IconButton size="xs" label={t("close")} icon={<X />} onClick={() => setOpen(false)} />
        </div>
      </div>
      {!settings.apiKey ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
          <KeyRound className="h-8 w-8 text-surface-300" />
          <p className="text-sm text-surface-600 dark:text-surface-300">{t("noKey")}</p>
          <Button variant="primary" onClick={() => navigate(paths.settings("assistant"))}>
            {t("configure")}
          </Button>
        </div>
      ) : (
        <>
          <div ref={scroller} className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3">
            {messages.length === 0 && (
              <div className="space-y-2 pt-6 text-center">
                <p className="text-sm text-surface-500">{t("intro")}</p>
                {(["s1", "s2", "s3"] as const).map((k) => (
                  <button key={k} type="button" onClick={() => setInput(t(`suggestions.${k}`))} className="block w-full rounded-md border border-surface-200 px-3 py-2 text-left text-xs hover:bg-surface-50 dark:border-surface-800 dark:hover:bg-surface-900">
                    {t(`suggestions.${k}`)}
                  </button>
                ))}
              </div>
            )}
            {messages.map((m, i) => (
              <MessageView key={i} message={m} tools={tools} />
            ))}
            {approval && (
              <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs dark:border-amber-500/40 dark:bg-amber-500/10">
                <p className="mb-1 font-semibold text-amber-900 dark:text-amber-100">{t("approve.title", { name: approval.name })}</p>
                <pre className="mb-2 max-h-40 overflow-auto whitespace-pre-wrap rounded bg-white/70 p-2 font-mono text-2xs dark:bg-black/20">{JSON.stringify(approval.input, null, 2)}</pre>
                <div className="flex flex-wrap gap-1.5">
                  <Button size="xs" variant="primary" icon={<Check />} onClick={() => decide(true)}>
                    {t("approve.allow")}
                  </Button>
                  <Button size="xs" onClick={() => decide(true, true)}>
                    {t("approve.always")}
                  </Button>
                  <Button size="xs" variant="ghost" icon={<X />} onClick={() => decide(false)}>
                    {t("approve.reject")}
                  </Button>
                </div>
              </div>
            )}
            {running && !approval && (
              <p className="flex items-center gap-1.5 text-xs text-surface-500">
                <Loader2 className="h-3.5 w-3.5 animate-spin" /> {t("thinking")}
              </p>
            )}
            {error && <Note tone="danger">{error}</Note>}
          </div>
          <form
            data-form-type="other"
            className="border-t border-surface-200 p-2 dark:border-surface-800"
            onSubmit={(e) => {
              e.preventDefault();
              void send();
            }}
          >
            <Textarea
              rows={3}
              value={input}
              placeholder={t("placeholder")}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void send();
                }
              }}
              className="resize-none text-sm"
            />
            <div className="mt-1.5 flex items-center justify-between">
              <span className="text-2xs text-surface-400">{settings.model}</span>
              {running ? (
                <Button size="sm" icon={<Square />} onClick={() => controller.current?.abort()}>
                  {t("stop")}
                </Button>
              ) : (
                <Button type="submit" size="sm" variant="primary" icon={<Send />} disabled={!input.trim()}>
                  {t("send")}
                </Button>
              )}
            </div>
          </form>
        </>
      )}
    </aside>
  );
}

function MessageView({ message, tools }: { message: Message; tools: Record<string, ToolState> }) {
  const blocks: ContentBlock[] = typeof message.content === "string" ? [{ type: "text", text: message.content }] : message.content;
  if (message.role === "user") {
    const texts = blocks.filter((b): b is Extract<ContentBlock, { type: "text" }> => b.type === "text");
    if (!texts.length) return null;
    return <div className="ml-8 whitespace-pre-wrap rounded-lg bg-surface-100 px-3 py-2 text-sm dark:bg-surface-800">{texts.map((b) => b.text).join("\n")}</div>;
  }
  return (
    <div className="space-y-1.5">
      {blocks.map((b, i) =>
        b.type === "text" ? (
          <Markdown key={i} source={b.text} className="text-sm" />
        ) : b.type === "tool_use" ? (
          <ToolChip key={i} name={b.name} input={b.input} state={tools[b.id]} />
        ) : null,
      )}
    </div>
  );
}

function ToolChip({ name, input, state }: { name: string; input: unknown; state?: ToolState }) {
  const [open, setOpen] = useState(false);
  const status = state?.status ?? "done";
  return (
    <div className="rounded-md border border-surface-200 text-xs dark:border-surface-800">
      <button type="button" onClick={() => setOpen((o) => !o)} className="flex w-full items-center gap-1.5 px-2 py-1">
        <ChevronRight className={cn("h-3 w-3 text-surface-400 transition", open && "rotate-90")} />
        <Wrench className="h-3 w-3 text-surface-400" />
        <span className="font-mono">{name}</span>
        <span className={cn("ml-auto text-2xs", status === "error" || status === "rejected" ? "text-red-600" : status === "done" ? "text-emerald-600" : "text-surface-500")}>{status}</span>
      </button>
      {open && (
        <pre className="max-h-48 overflow-auto whitespace-pre-wrap border-t border-surface-100 p-2 font-mono text-2xs text-surface-600 dark:border-surface-800 dark:text-surface-300">
          {JSON.stringify(input, null, 2)}
          {state?.result ? `\n→ ${state.result.slice(0, 2000)}` : ""}
        </pre>
      )}
    </div>
  );
}

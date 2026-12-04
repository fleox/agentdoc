import { describe, expect, it, vi } from "vitest";
import { REJECTED_MESSAGE, runAssistantLoop, type ToolCatalog } from "./runtime";
import type { OpsContext } from "../../ops/context";

const reply = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });

function catalog(calls: string[]): ToolCatalog {
  const tools = [
    { name: "list_docs", description: "", inputSchema: { type: "object" as const }, mutating: false, handler: () => [] },
    { name: "update_doc", description: "", inputSchema: { type: "object" as const }, mutating: true, handler: () => ({ ok: true }) },
  ];
  return {
    list: () => tools,
    find: (n) => tools.find((t) => t.name === n),
    call: async (_ctx, name) => {
      calls.push(name);
      return { ok: name };
    },
  };
}

describe("assistant loop", () => {
  it("runs read tools, asks before mutating ones, sends tool results back", async () => {
    const calls: string[] = [];
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(
        reply({
          stop_reason: "tool_use",
          content: [
            { type: "tool_use", id: "a", name: "list_docs", input: {} },
            { type: "tool_use", id: "b", name: "update_doc", input: { ref: "x" } },
          ],
        }),
      )
      .mockResolvedValueOnce(reply({ stop_reason: "end_turn", content: [{ type: "text", text: "Done." }] }));
    const approve = vi.fn().mockResolvedValue(false);
    const res = await runAssistantLoop({
      ctx: {} as OpsContext,
      settings: { apiKey: "sk-test", model: "claude-sonnet-5-5", maxTokens: 100 },
      system: "sys",
      messages: [{ role: "user", content: "hi" }],
      approve,
      catalog: catalog(calls),
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    expect(res.status).toBe("done");
    expect(calls).toEqual(["list_docs"]);
    expect(approve).toHaveBeenCalledWith({ id: "b", name: "update_doc", input: { ref: "x" } });
    const [url, init] = fetchImpl.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://api.anthropic.com/v1/messages");
    expect(init.headers).toMatchObject({ "x-api-key": "sk-test", "anthropic-version": "2023-06-01", "anthropic-dangerous-direct-browser-access": "true" });
    const second = JSON.parse(String((fetchImpl.mock.calls[1] as [string, RequestInit])[1].body));
    expect(second.model).toBe("claude-sonnet-5-5");
    expect(second.messages[2].content).toEqual([
      { type: "tool_result", tool_use_id: "a", content: JSON.stringify({ ok: "list_docs" }) },
      { type: "tool_result", tool_use_id: "b", content: REJECTED_MESSAGE, is_error: true },
    ]);
  });

  it("surfaces API errors", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: { message: "invalid x-api-key" } }), { status: 401 }));
    await expect(
      runAssistantLoop({ ctx: {} as OpsContext, settings: { apiKey: "bad", model: "m", maxTokens: 1 }, system: "", messages: [], approve: async () => true, catalog: catalog([]), fetchImpl: fetchImpl as unknown as typeof fetch }),
    ).rejects.toThrow("invalid x-api-key");
  });
});

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { runtimeApi } from "./runtime";

// website/docs/extensions/runtime-api.md documents every value export of
// `@agent-doc/runtime` (runtimeApi) and every type exported by
// types/agentdoc-runtime.d.ts (mirror of AgentCRM scripts/docs.test.ts).

const root = resolve(__dirname, "../..");
const doc = readFileSync(resolve(root, "website/docs/extensions/runtime-api.md"), "utf8");

describe("website/docs/extensions/runtime-api.md", () => {
  it("lists every runtime value export", () => {
    expect(Object.keys(runtimeApi).filter((name) => !doc.includes(`\`${name}\``))).toEqual([]);
  });

  it("lists every exported type of the public typings", () => {
    const dts = readFileSync(resolve(root, "types/agentdoc-runtime.d.ts"), "utf8");
    const types = [...dts.matchAll(/^export (?:interface|type) (\w+)/gm)].map((m) => m[1]);
    expect(types.length).toBeGreaterThan(40);
    expect(types.filter((name) => !doc.includes(`\`${name}\``))).toEqual([]);
  });
});

import type { OpsContext } from "../../../src/ops/context";
import type { DocSummary } from "../../../src/ops/contract";
import { applyReference, planReference, type ReferenceOps } from "./apply";
import { cliHelpToReference } from "./cliHelp";
import { openApiToReference, schemaType } from "./openapi";
import { GENERATED_KEY } from "./types";

const SPEC = {
  openapi: "3.1.0",
  info: { title: "Pets API", version: "1.2.0", description: "Manage <pets>." },
  servers: [{ url: "https://api.example.com/v1" }],
  tags: [{ name: "Pets", description: "Everything about pets." }],
  components: {
    securitySchemes: { bearer: { type: "http", scheme: "bearer" } },
    schemas: { Pet: { type: "object", required: ["id"], properties: { id: { type: "string" }, tags: { type: "array", items: { type: "string" } }, owner: { $ref: "#/components/schemas/Owner" } } }, Owner: { type: "object", properties: { name: { type: "string" } } } },
  },
  paths: {
    "/pets": {
      get: { tags: ["Pets"], operationId: "listPets", summary: "List pets", parameters: [{ name: "limit", in: "query", schema: { type: "integer" }, description: "Max | items" }], responses: { "200": { description: "OK", content: { "application/json": { schema: { type: "array", items: { $ref: "#/components/schemas/Pet" } } } } } } },
      post: { tags: ["Pets"], operationId: "createPet", requestBody: { required: true, content: { "application/json": { schema: { $ref: "#/components/schemas/Pet" } } } }, responses: { "201": { description: "Created" } } },
    },
    "/health": { get: { responses: { "200": { description: "Up" } } } },
  },
};

const HELP = {
  ok: true,
  data: {
    name: "agentdoc",
    version: "0.1.0",
    globalOptions: [{ name: "json", type: "boolean", description: "JSON output." }],
    commands: [
      { name: "lint", summary: "Check the docs. Exits 1 on errors.", usage: "lint [--all]", options: [{ name: "all", type: "boolean", description: "Every version." }] },
      { name: "docs", summary: "Work with docs.", usage: "docs <list|move>", options: [], subcommands: [{ name: "list", usage: "docs list", summary: "List docs." }, { name: "move", usage: "docs move <ref> <path>", summary: "Move a doc.", destructive: true }] },
    ],
  },
};

describe("reference generators", () => {
  it("turns an OpenAPI document into an overview, one page per tag and schemas", () => {
    const ref = openApiToReference(SPEC, { into: "/docs/reference/api/" });
    expect(ref.into).toBe("reference/api");
    expect(ref.docs.map((d) => d.path)).toEqual(["reference/api/index.md", "reference/api/pets.md", "reference/api/default.md", "reference/api/schemas.md"]);
    const [index, pets, , schemas] = ref.docs;
    expect(index.body).toContain("https://api.example.com/v1");
    expect(index.body).toContain("[Pets](./pets.md)");
    expect(index.body).toContain("Manage &lt;pets>.");
    expect(pets.body).toContain("## List pets {#listpets}");
    expect(pets.body).toContain("GET /pets");
    expect(pets.body).toContain("Max \\| items");
    expect(pets.body).toContain("`application/json` — Pet (required)");
    expect(pets.body).toContain("| `id` | string | yes |");
    expect(schemas.body).toContain("## Owner {#owner}");
    expect(schemaType({ type: "array", items: { $ref: "#/x/Pet" } })).toBe("Pet[]");
    expect(openApiToReference(SPEC, { into: "r" })).toEqual(openApiToReference(SPEC, { into: "r" }));
    expect(() => openApiToReference({ hello: 1 }, { into: "x" })).toThrow(/Not an OpenAPI/);
  });

  it("turns `help --json` into one page per command", () => {
    const ref = cliHelpToReference(HELP, { into: "reference/cli" });
    expect(ref.docs.map((d) => d.path)).toEqual(["reference/cli/index.md", "reference/cli/lint.md", "reference/cli/docs.md"]);
    expect(ref.docs[0].body).toContain("[`lint`](./lint.md)");
    expect(ref.docs[2].body).toContain("### docs move {#docs-move}");
    expect(ref.docs[2].body).toContain("yes (plan unless --yes)");
    expect(ref.docs[1]).toMatchObject({ title: "agentdoc lint", description: "Check the docs.", frontMatter: { sidebar_label: "lint" } });
    expect(() => cliHelpToReference({ nope: true }, { into: "x" })).toThrow(/help --json/);
  });
});

// In-memory fake of the ops apply.ts uses.
function fakeOps() {
  const docs = new Map<string, { frontMatter: Record<string, unknown>; body: string }>();
  const cats: { dir: string; label?: string }[] = [];
  let writes = 0;
  const summary = (path: string): DocSummary => ({ storeId: `current:en:${path}`, docId: path.replace(/\.md$/, ""), version: "current", locale: "en", path, filePath: `docs/${path}`, permalink: `/${path}`, title: "", sidebarLabel: "", draft: false, unlisted: false, updatedAt: 0, words: 0 });
  const ops: ReferenceOps = {
    listDocs: (_c, o) => [...docs.keys()].filter((p) => !o.dir || p.startsWith(`${o.dir}/`)).map(summary),
    getDoc: (_c, ref) => ({ page: docs.get(ref.replace(/^current:en:/, ""))! }),
    createDoc: async (_c, input) => void docs.set(input.path, { frontMatter: input.frontMatter ?? {}, body: input.body ?? "" }),
    updateDoc: async (_c, ref, patch) => {
      const path = ref.replace(/^current:en:/, "");
      const d = docs.get(path)!;
      docs.set(path, { frontMatter: { ...d.frontMatter, ...patch.frontMatter }, body: patch.body ?? d.body });
    },
    listCategories: () => cats,
    setCategory: async (_c, input) => void cats.push({ dir: input.dir, label: input.label }),
    runStaged: async (ctx, work) => {
      writes++;
      return work(ctx);
    },
  };
  return { ops, docs, cats, writes: () => writes };
}

describe("applying a generated reference", () => {
  const ctx = {} as OpsContext;
  it("creates, then is idempotent, updates changes and never touches hand-written docs", async () => {
    const f = fakeOps();
    f.docs.set("reference/cli/lint.md", { frontMatter: { title: "Lint by hand" }, body: "mine" });
    const gen = cliHelpToReference(HELP, { into: "reference/cli" });
    const first = await applyReference(ctx, f.ops, gen);
    expect(first).toMatchObject({ create: ["reference/cli/index.md", "reference/cli/docs.md"], update: [], kept: ["reference/cli/lint.md"], category: "create" });
    expect(f.writes()).toBe(1);
    expect(f.docs.get("reference/cli/docs.md")!.frontMatter).toMatchObject({ title: "agentdoc docs", sidebar_position: 2, [GENERATED_KEY]: "cli-help: agentdoc" });
    expect(f.docs.get("reference/cli/lint.md")!.body).toBe("mine");
    expect(f.cats).toEqual([{ dir: "reference/cli", label: "agentdoc CLI" }]);

    const again = await applyReference(ctx, f.ops, gen);
    expect(again).toMatchObject({ create: [], update: [], unchanged: ["reference/cli/index.md", "reference/cli/docs.md"], category: "unchanged" });
    expect(f.writes()).toBe(1);

    const changed = structuredClone(HELP);
    changed.data.commands = [changed.data.commands[0]];
    changed.data.commands[0].summary = "Check the docs again.";
    const plan = planReference(ctx, f.ops, cliHelpToReference(changed, { into: "reference/cli" }));
    expect(plan).toMatchObject({ update: ["reference/cli/index.md"], stale: ["reference/cli/docs.md"] });
  });
});

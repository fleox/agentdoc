import { cleanDir, prose, slugify, table, type GeneratedDoc, type GeneratedReference } from "./types";

// OpenAPI 3.x (and Swagger 2.0) → reference docs: an overview page, one
// page per tag with every operation (parameters, request body, responses)
// and a schemas page. Deterministic: the same spec gives the same files.

type Obj = Record<string, unknown>;
const HTTP_METHODS = ["get", "put", "post", "delete", "options", "head", "patch", "trace"];

function obj(v: unknown): Obj {
  return v && typeof v === "object" && !Array.isArray(v) ? (v as Obj) : {};
}
function arr(v: unknown): unknown[] {
  return Array.isArray(v) ? v : [];
}
function s(v: unknown): string {
  return typeof v === "string" ? v : "";
}

function refName(ref: string): string {
  return ref.split("/").pop() ?? ref;
}

// Short type label of a schema: "string (date-time)", "User[]", "object".
export function schemaType(schema: unknown): string {
  const sc = obj(schema);
  if (typeof sc.$ref === "string") return refName(sc.$ref);
  for (const k of ["oneOf", "anyOf", "allOf"]) {
    if (Array.isArray(sc[k])) return (sc[k] as unknown[]).map(schemaType).join(k === "allOf" ? " & " : " | ");
  }
  const type = Array.isArray(sc.type) ? (sc.type as string[]).join(" | ") : s(sc.type);
  if (type === "array") return `${schemaType(sc.items)}[]`;
  if (Array.isArray(sc.enum)) return `${type || "enum"}: ${(sc.enum as unknown[]).map((e) => JSON.stringify(e)).join(", ")}`;
  return `${type || "object"}${sc.format ? ` (${s(sc.format)})` : ""}`;
}

function resolveRef(spec: Obj, v: unknown): Obj {
  const o = obj(v);
  if (typeof o.$ref !== "string" || !o.$ref.startsWith("#/")) return o;
  let cur: unknown = spec;
  for (const part of o.$ref.slice(2).split("/")) cur = obj(cur)[part.replace(/~1/g, "/").replace(/~0/g, "~")];
  return obj(cur);
}

function propertiesTable(spec: Obj, schema: Obj): string {
  const sc = resolveRef(spec, schema);
  const props = obj(sc.properties);
  const required = new Set(arr(sc.required).map(String));
  return table(
    ["Field", "Type", "Required", "Description"],
    Object.entries(props).map(([name, p]) => [`\`${name}\``, schemaType(p), required.has(name) ? "yes" : "", prose(obj(p).description)]),
  );
}

interface Operation {
  method: string;
  path: string;
  op: Obj;
  params: Obj[];
}

function operationId(o: Operation): string {
  return s(o.op.operationId) || `${o.method}-${o.path}`;
}

function renderOperation(spec: Obj, o: Operation, swagger2: boolean): string {
  const out: string[] = [];
  const id = slugify(operationId(o));
  out.push(`## ${s(o.op.summary) || `${o.method.toUpperCase()} ${o.path}`} {#${id}}`, "");
  out.push("```http", `${o.method.toUpperCase()} ${o.path}`, "```", "");
  if (o.op.deprecated === true) out.push(":::warning Deprecated", "This operation is deprecated.", ":::", "");
  if (s(o.op.description)) out.push(prose(o.op.description), "");
  const params = o.params.map((p) => resolveRef(spec, p)).filter((p) => !(swagger2 && p.in === "body"));
  if (params.length) {
    out.push("### Parameters", "", table(["Name", "In", "Type", "Required", "Description"], params.map((p) => [`\`${s(p.name)}\``, s(p.in), schemaType(swagger2 ? p : p.schema), p.required === true ? "yes" : "", prose(p.description)])), "");
  }
  // Request body.
  const body = swagger2 ? o.params.map((p) => resolveRef(spec, p)).find((p) => p.in === "body") : resolveRef(spec, o.op.requestBody);
  if (body && Object.keys(body).length) {
    out.push("### Request body", "");
    if (s(body.description)) out.push(prose(body.description), "");
    const content = swagger2 ? { "application/json": { schema: body.schema } } : obj(body.content);
    for (const [type, media] of Object.entries(content)) {
      const schema = obj(obj(media).schema);
      out.push(`\`${type}\` — ${schemaType(schema)}${body.required === true ? " (required)" : ""}`, "");
      const t = propertiesTable(spec, schema);
      if (t) out.push(t, "");
    }
  }
  const responses = Object.entries(obj(o.op.responses));
  if (responses.length) {
    out.push(
      "### Responses",
      "",
      table(
        ["Status", "Description", "Body"],
        responses.map(([status, r]) => {
          const res = resolveRef(spec, r);
          const content = swagger2 ? (res.schema ? { "application/json": { schema: res.schema } } : {}) : obj(res.content);
          const bodies = Object.entries(content).map(([type, m]) => `${type}: ${schemaType(obj(m).schema)}`);
          return [`\`${status}\``, prose(res.description), bodies.join(", ")];
        }),
      ),
      "",
    );
  }
  return out.join("\n");
}

export interface OpenApiOptions {
  into: string;
  label?: string;
  position?: number;
}

export function openApiToReference(input: unknown, opts: OpenApiOptions): GeneratedReference {
  const spec = obj(input);
  const swagger2 = typeof spec.swagger === "string";
  if (!swagger2 && typeof spec.openapi !== "string") throw new Error('Not an OpenAPI document (no "openapi" or "swagger" version field).');
  const into = cleanDir(opts.into);
  const info = obj(spec.info);
  const title = s(info.title) || "API";
  const prefix = into ? `${into}/` : "";

  // Operations grouped by their first tag (untagged → "default").
  const tagDefs = new Map<string, Obj>(arr(spec.tags).map((t) => [s(obj(t).name), obj(t)]));
  const groups = new Map<string, Operation[]>();
  for (const [path, item] of Object.entries(obj(spec.paths))) {
    const pathItem = obj(item);
    const shared = arr(pathItem.parameters).map(obj);
    for (const method of HTTP_METHODS) {
      if (!pathItem[method]) continue;
      const op = obj(pathItem[method]);
      const own = arr(op.parameters).map(obj);
      const ownKeys = new Set(own.map((p) => `${s(p.in)}:${s(p.name)}`));
      const params = [...shared.filter((p) => !ownKeys.has(`${s(p.in)}:${s(p.name)}`)), ...own];
      const tag = s(arr(op.tags)[0]) || "default";
      if (!groups.has(tag)) groups.set(tag, []);
      groups.get(tag)!.push({ method, path, op, params });
    }
  }
  // Declared tags first (their order), then the others alphabetically.
  const tags = [...[...tagDefs.keys()].filter((t) => groups.has(t)), ...[...groups.keys()].filter((t) => !tagDefs.has(t)).sort()];

  const docs: GeneratedDoc[] = [];
  const servers = swagger2 ? (spec.host ? [`${arr(spec.schemes)[0] ?? "https"}://${s(spec.host)}${s(spec.basePath)}`] : []) : arr(spec.servers).map((sv) => s(obj(sv).url)).filter(Boolean);
  const security = Object.entries(obj(swagger2 ? spec.securityDefinitions : obj(spec.components).securitySchemes)).map(([name, sc]) => {
    const o = obj(sc);
    return [`\`${name}\``, s(o.type), [s(o.scheme), s(o.in), s(o.name), s(o.bearerFormat)].filter(Boolean).join(" "), prose(o.description)];
  });
  const overview = [
    prose(info.description),
    "",
    `**Version:** ${s(info.version) || "unversioned"}`,
    "",
    ...(servers.length ? ["## Servers", "", ...servers.map((u) => `- \`${u}\``), ""] : []),
    ...(security.length ? ["## Authentication", "", table(["Scheme", "Type", "Details", "Description"], security), ""] : []),
    "## Endpoints",
    "",
    table(
      ["Group", "Operations"],
      tags.map((t) => [`[${t}](./${slugify(t)}.md)`, groups.get(t)!.map((o) => `\`${o.method.toUpperCase()} ${o.path}\``).join(", ")]),
    ),
    "",
  ];
  docs.push({ path: `${prefix}index.md`, title, description: s(info.summary) || `Reference of the ${title} HTTP API.`, sidebarPosition: 0, body: overview.join("\n").replace(/^\n+/, "") });
  tags.forEach((tag, i) => {
    const def = tagDefs.get(tag) ?? {};
    const ops = groups.get(tag)!;
    docs.push({
      path: `${prefix}${slugify(tag)}.md`,
      title: tag,
      description: prose(def.description).split("\n")[0] || `${tag} operations of the ${title} API.`,
      sidebarPosition: i + 1,
      body: [...(s(def.description) ? [prose(def.description), ""] : []), ...ops.map((o) => renderOperation(spec, o, swagger2))].join("\n"),
    });
  });
  const schemas = Object.entries(obj(swagger2 ? spec.definitions : obj(spec.components).schemas));
  if (schemas.length) {
    docs.push({
      path: `${prefix}schemas.md`,
      title: "Schemas",
      description: `Data types used by the ${title} API.`,
      sidebarPosition: tags.length + 1,
      body: schemas
        .map(([name, sc]) => {
          const o = obj(sc);
          const t = propertiesTable(spec, o);
          return [`## ${name} {#${slugify(name)}}`, "", ...(s(o.description) ? [prose(o.description), ""] : []), t || `Type: \`${schemaType(o)}\``, ""].join("\n");
        })
        .join("\n"),
    });
  }
  return { kind: "openapi", source: title, into, category: { label: opts.label ?? `${title} reference`, position: opts.position, description: `Generated from the OpenAPI document of ${title}.` }, docs };
}

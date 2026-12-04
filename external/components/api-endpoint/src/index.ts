// API endpoint — MDX components for AgentDoc, rendered at build time to
// static HTML (no JavaScript on the published page).
//
//   <ApiEndpoint method="POST" path="/v1/sites/{siteId}/deploys" summary="Start a deploy" auth="Bearer token">
//
//   Optional Markdown description.
//
//   <Param name="siteId" in="path" type="string" required>The site id.</Param>
//   <Param name="force" in="query" type="boolean" default="false">Upload every file.</Param>
//   </ApiEndpoint>
//
// Parameters can also be given as a literal: params={[{ name: "id", in: "path", type: "string", required: true, description: "…" }]}.
// Attributes are inert literals (never evaluated); everything is escaped.

import { attrBool, attrString, defineComponents, escapeAttr, escapeHtml, type JsxValue, type MdxComponentNode, type MdxRenderApi } from "@agent-doc/runtime";

const METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"];
const LOCATIONS = ["path", "query", "header", "body", "cookie"];

interface ParamRow {
  name: string;
  in: string;
  type?: string;
  required: boolean;
  defaultValue?: string;
  descriptionHtml: string;
}

const LABELS: Record<string, Record<string, string>> = {
  en: { parameters: "Parameters", name: "Name", in: "In", type: "Type", description: "Description", required: "required", default: "Default", auth: "Authentication" },
  fr: { parameters: "Paramètres", name: "Nom", in: "Dans", type: "Type", description: "Description", required: "obligatoire", default: "Défaut", auth: "Authentification" },
};

function labels(api: MdxRenderApi): Record<string, string> {
  // The render API carries the page's theme strings, not its locale: the
  // translated admonition title tells French pages apart.
  return api.strings["theme.admonition.tip"] === "Astuce" ? LABELS.fr : LABELS.en;
}

function stripP(html: string): string {
  const trimmed = html.trim();
  const m = /^<p>([\s\S]*)<\/p>$/.exec(trimmed);
  return m && !m[1].includes("<p>") ? m[1] : trimmed;
}

function str(v: JsxValue | undefined): string | undefined {
  return typeof v === "string" ? v : typeof v === "number" || typeof v === "boolean" ? String(v) : undefined;
}

function rowsFromLiteral(node: MdxComponentNode, api: MdxRenderApi): ParamRow[] {
  const v = node.attrs.params?.value;
  if (v === undefined) return [];
  if (!Array.isArray(v)) {
    api.report({ rule: "unsupported-mdx", message: "<ApiEndpoint params> must be an array literal of { name, in, type, required, description }.", line: node.line });
    return [];
  }
  return v.flatMap((item) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) return [];
    const o = item as Record<string, JsxValue>;
    const name = str(o.name);
    if (!name) return [];
    return [{ name, in: str(o.in) ?? "query", type: str(o.type), required: o.required === true, defaultValue: str(o.default), descriptionHtml: o.description ? api.renderInline(String(o.description)) : "" }];
  });
}

function rowsFromChildren(node: MdxComponentNode, api: MdxRenderApi): ParamRow[] {
  return node.children.flatMap((child) => {
    if (child.type !== "component" || child.name !== "Param") return [];
    const name = attrString(child.attrs, "name");
    if (!name) {
      api.report({ rule: "unsupported-mdx", message: "<Param> needs a name.", line: child.line });
      return [];
    }
    return [{ name, in: attrString(child.attrs, "in") ?? "query", type: attrString(child.attrs, "type"), required: attrBool(child.attrs, "required"), defaultValue: attrString(child.attrs, "default"), descriptionHtml: stripP(api.renderChildren(child.children)) }];
  });
}

function pathHtml(path: string): string {
  return escapeHtml(path).replace(/\{([^}]+)\}/g, '<span class="api-endpoint-path-param">{$1}</span>');
}

function renderEndpoint(node: MdxComponentNode, api: MdxRenderApi): string {
  const l = labels(api);
  const rawMethod = (attrString(node.attrs, "method") ?? "GET").toUpperCase();
  const method = METHODS.includes(rawMethod) ? rawMethod : "GET";
  if (method !== rawMethod) api.report({ rule: "unsupported-mdx", message: `<ApiEndpoint method="${rawMethod}"> is not an HTTP method; shown as GET.`, line: node.line });
  const path = attrString(node.attrs, "path") ?? "/";
  const summary = attrString(node.attrs, "summary");
  const auth = attrString(node.attrs, "auth");
  const deprecated = attrBool(node.attrs, "deprecated");
  const rows = [...rowsFromLiteral(node, api), ...rowsFromChildren(node, api)];
  for (const r of rows) if (!LOCATIONS.includes(r.in)) api.report({ rule: "unsupported-mdx", message: `<Param name="${r.name}" in="${r.in}">: "in" should be one of ${LOCATIONS.join(", ")}.`, line: node.line });
  const description = api.renderChildren(node.children.filter((c) => !(c.type === "component" && c.name === "Param")));
  const id = api.uniqueId("api-endpoint");
  const table = rows.length
    ? `<table class="api-endpoint-params"><caption>${escapeHtml(l.parameters)}</caption><thead><tr><th scope="col">${escapeHtml(l.name)}</th><th scope="col">${escapeHtml(l.in)}</th><th scope="col">${escapeHtml(l.type)}</th><th scope="col">${escapeHtml(l.description)}</th></tr></thead><tbody>${rows
        .map(
          (r) =>
            `<tr><td><code>${escapeHtml(r.name)}</code>${r.required ? ` <span class="api-endpoint-required">${escapeHtml(l.required)}</span>` : ""}</td><td>${escapeHtml(r.in)}</td><td>${r.type ? `<code>${escapeHtml(r.type)}</code>` : ""}</td><td>${r.descriptionHtml}${r.defaultValue !== undefined ? ` <span class="api-endpoint-default">${escapeHtml(l.default)}: <code>${escapeHtml(r.defaultValue)}</code></span>` : ""}</td></tr>`,
        )
        .join("")}</tbody></table>`
    : "";
  return (
    `<section class="api-endpoint api-endpoint--${method.toLowerCase()}${deprecated ? " api-endpoint--deprecated" : ""}" id="${escapeAttr(id)}" data-method="${method}">` +
    `<header class="api-endpoint-header"><span class="api-endpoint-method">${method}</span><code class="api-endpoint-path">${pathHtml(path)}</code></header>` +
    (summary ? `<p class="api-endpoint-summary">${escapeHtml(summary)}</p>` : "") +
    (auth ? `<p class="api-endpoint-auth"><b>${escapeHtml(l.auth)}:</b> ${escapeHtml(auth)}</p>` : "") +
    (description.trim() ? `<div class="api-endpoint-description">${description}</div>` : "") +
    table +
    `</section>`
  );
}

export default defineComponents({
  id: "api-endpoint",
  apiVersion: "1.0.0",
  components: {
    ApiEndpoint: { kind: "block", render: renderEndpoint },
    // Rendered by its parent only.
    Param: { kind: "block", childOf: ["ApiEndpoint"] },
  },
});

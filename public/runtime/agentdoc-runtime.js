// Runtime stub for "@agent-doc/runtime" — the public API of AgentDoc
// extensions. The extension loader rewrites a bundle's imports to this
// file; every export reads the host's live object
// globalThis.__AGENTDOC_RUNTIME__.api (populated by
// src/extensions/runtime.ts) — same React, ops and theme helpers as the
// built-in themes. The admin-only names (UI kit, hooks) are undefined in
// the CLI.
//
// Hand-written. Keep it identical to `runtimeApi` in
// src/extensions/runtime.ts and to types/agentdoc-runtime.d.ts
// (src/extensions/runtime.test.ts checks it).

const G = globalThis.__AGENTDOC_RUNTIME__;
const R = G ? G.api : null;
if (!R) {
  throw new Error(
    "[agentdoc] @agent-doc/runtime is not available: globalThis.__AGENTDOC_RUNTIME__ is not initialised (src/extensions/runtime.ts must be imported first).",
  );
}

export const apiVersion = R.apiVersion;
export const minApiVersion = R.minApiVersion;
export const defineTheme = R.defineTheme;
export const defineComponents = R.defineComponents;
export const defineModule = R.defineModule;
export const ops = R.ops;
export const addFilter = R.addFilter;
export const removeFilter = R.removeFilter;
export const applyFilters = R.applyFilters;
export const addAction = R.addAction;
export const removeAction = R.removeAction;
export const doAction = R.doAction;
export const registerAiTool = R.registerAiTool;
export const registerMdxComponent = R.registerMdxComponent;
export const listMdxComponents = R.listMdxComponents;
export const escapeHtml = R.escapeHtml;
export const escapeAttr = R.escapeAttr;
export const isSafeUrl = R.isSafeUrl;
export const attrString = R.attrString;
export const attrBool = R.attrBool;
export const parseLiteral = R.parseLiteral;
export const renderToHtml = R.renderToHtml;
export const renderAdmonition = R.renderAdmonition;
export const renderDocCards = R.renderDocCards;
export const Head = R.Head;
export const RawHtml = R.RawHtml;
export const RedirectDocument = R.RedirectDocument;
export const TocList = R.TocList;
export const tocTree = R.tocTree;
export const htmlAttrs = R.htmlAttrs;
export const t = R.t;
export const normalizeHref = R.normalizeHref;
export const containsActive = R.containsActive;
export const isExternalHref = R.isExternalHref;
export const builtinTheme = R.builtinTheme;
export const listThemes = R.listThemes;
export const docsAppearanceCss = R.docsAppearanceCss;
export const accentColors = R.accentColors;
export const generateScale = R.generateScale;
export const contrastRatio = R.contrastRatio;
export const foregroundOn = R.foregroundOn;
export const findFont = R.findFont;
export const googleFontsHref = R.googleFontsHref;
// Admin only
export const useOps = R.useOps;
export const useCan = R.useCan;
export const useDocsData = R.useDocsData;
export const useSiteConfig = R.useSiteConfig;
export const useModuleConfig = R.useModuleConfig;
export const useAppearance = R.useAppearance;
export const runOp = R.runOp;
export const Button = R.Button;
export const IconButton = R.IconButton;
export const Input = R.Input;
export const Textarea = R.Textarea;
export const Select = R.Select;
export const Label = R.Label;
export const FormField = R.FormField;
export const FieldRow = R.FieldRow;
export const SectionCard = R.SectionCard;
export const Note = R.Note;
export const Checkbox = R.Checkbox;
export const Switch = R.Switch;
export const Modal = R.Modal;
export const Card = R.Card;
export const Badge = R.Badge;
export const Spinner = R.Spinner;
export const EmptyState = R.EmptyState;
export const PageHeader = R.PageHeader;
export const Markdown = R.Markdown;
export const confirmDialog = R.confirmDialog;
export const toast = R.toast;
export const cn = R.cn;
export const i18n = R.i18n;
export const addBundles = R.addBundles;
export const activeLocale = R.activeLocale;

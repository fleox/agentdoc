// The admin half of `@agent-doc/runtime`: UI kit and React hooks for the
// admin pages of extension modules (settings pages, routes). Installed by
// the customize feature before any bundle is imported. Browser only — the
// CLI never imports this file (those names stay undefined there).

import { useMemo } from "react";
import i18n, { activeLocale, registerI18nNamespace, type NamespaceBundles } from "../i18n";
import { runOp, useCan, useDocsData, useOps, useOpsQuery, useSiteConfig } from "../app/DocsDataContext";
import {
  Badge,
  Button,
  Card,
  Checkbox,
  confirmDialog,
  EmptyState,
  FieldRow,
  FormField,
  IconButton,
  Input,
  Label,
  Markdown,
  Modal,
  Note,
  PageHeader,
  SectionCard,
  Select,
  Spinner,
  Switch,
  Textarea,
} from "../components/ui";
import { toast } from "../shared/lib/toast";
import { cn } from "../shared/lib/utils";
import { getAppearance } from "../ops/appearance";
import { getModuleConfig } from "../ops/modules";
import { extendRuntime } from "./runtime";

function useModuleConfig<T = unknown>(id: string): T | undefined {
  const q = useOpsQuery((ctx) => getModuleConfig<T>(ctx, id), [id]);
  return q.data;
}

function useAppearance() {
  const q = useOpsQuery((ctx) => getAppearance(ctx).appearance);
  return useMemo(() => q.data, [q.data]);
}

function addBundles(namespace: string, bundles: NamespaceBundles): void {
  registerI18nNamespace(namespace, bundles);
}

let installed = false;

export function installAdminRuntime(): void {
  if (installed) return;
  installed = true;
  extendRuntime({
    useOps,
    useCan,
    useDocsData,
    useSiteConfig,
    useModuleConfig,
    useAppearance,
    runOp,
    Button,
    IconButton,
    Input,
    Textarea,
    Select,
    Label,
    FormField,
    FieldRow,
    SectionCard,
    Note,
    Checkbox,
    Switch,
    Modal,
    Card,
    Badge,
    Spinner,
    EmptyState,
    PageHeader,
    Markdown,
    confirmDialog,
    toast,
    cn,
    i18n,
    addBundles,
    activeLocale,
  });
}

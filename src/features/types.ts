// The feature contract (mirror of AgentCRM src/features/types.ts). Each
// folder under src/features/ exports ONE `Feature` from its index.ts;
// src/features/index.ts lists them and the shell (src/app/) aggregates
// routes, nav items, i18n namespaces and slots. A feature never edits
// another feature's folder: cross-feature UI goes through slots, paths
// (src/app/paths.ts) and shell events (src/app/shellEvents.ts).

import type { ComponentType, ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import type { UserRole } from "../core/types";
import type { NamespaceBundles } from "../i18n";
import type { OpsAction } from "../ops/context";

export interface FeatureRoute {
  // Path under the HashRouter, e.g. "/docs", "/docs/edit".
  path: string;
  element: ReactNode;
  // Roles allowed (default: everyone signed in).
  roles?: UserRole[];
}

export type NavSection = "content" | "structure" | "quality" | "bottom";

export interface NavItem {
  id: string;
  // i18n key, namespaced ("docs:nav") or core ("nav.docs").
  label: string;
  icon: LucideIcon;
  to: string;
  section?: NavSection;
  order?: number;
  roles?: UserRole[];
  // Small counter shown on the right (e.g. lint errors).
  useBadge?: () => number | null;
}

// A section of the Settings page contributed by a feature.
export interface SettingsSection {
  id: string;
  label: string; // i18n key
  icon?: LucideIcon;
  order?: number;
  // Hidden unless the user can do this (ops permission).
  requires?: OpsAction;
  component: ComponentType;
}

// An entry of the Cmd+K palette ("Actions" group).
export interface PaletteCommand {
  id: string;
  label: string; // i18n key
  icon?: LucideIcon;
  keywords?: string;
  order?: number;
  requires?: OpsAction;
  run(): void;
}

export interface FeatureSlots {
  // Small components in the top bar, left of the theme toggle.
  topBar?: ComponentType[];
  // Always mounted inside the signed-in shell (palette, assistant…).
  globalOverlays?: ComponentType[];
  settingsSections?: SettingsSection[];
  paletteCommands?: PaletteCommand[];
  // Shown when store.identity() is null (git token, folder access…).
  loginScreen?: ComponentType<{ onSignedIn(): void }>;
}

export interface Feature {
  id: string;
  routes: FeatureRoute[];
  // Routes rendered when the admin is NOT configured (setup wizard).
  unconfiguredRoutes?: FeatureRoute[];
  navItems?: NavItem[];
  // Registered as namespace `id` → t(`${id}:key`).
  i18n: NamespaceBundles;
  slots?: FeatureSlots;
}

export type SlotName = keyof FeatureSlots;

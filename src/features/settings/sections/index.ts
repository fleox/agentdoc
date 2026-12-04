import { Code2, FileCog, Palette, Search, ShieldAlert, SlidersHorizontal, Users } from "lucide-react";
import type { SettingsSection } from "../../types";
import { AppearanceSection, DocsSection, GeneralSection, SearchSection, StyleGuideSection } from "./SiteSections";
import { DangerSection, UsersSection } from "./OtherSections";

export const BUILTIN_SECTIONS: SettingsSection[] = [
  { id: "general", label: "settings:sections.general", icon: SlidersHorizontal, order: 10, component: GeneralSection },
  { id: "docs", label: "settings:sections.docs", icon: FileCog, order: 20, component: DocsSection },
  { id: "appearance", label: "settings:sections.appearance", icon: Palette, order: 30, component: AppearanceSection },
  { id: "search", label: "settings:sections.search", icon: Search, order: 40, component: SearchSection },
  { id: "style", label: "settings:sections.style", icon: Code2, order: 50, component: StyleGuideSection },
  { id: "users", label: "settings:sections.users", icon: Users, order: 70, component: UsersSection },
  { id: "danger", label: "settings:sections.danger", icon: ShieldAlert, order: 100, requires: "settings.write", component: DangerSection },
];

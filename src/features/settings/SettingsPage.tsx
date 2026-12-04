// Settings: built-in site config sections + sections contributed by other
// features (slot settingsSections: hosting, data, assistant…).
import { NavLink, Navigate, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Settings } from "lucide-react";
import { PageHeader } from "../../components/ui";
import { useDocsData } from "../../app/DocsDataContext";
import { useSlot } from "../../app/featureRegistry";
import { paths } from "../../app/paths";
import { can } from "../../ops/context";
import { cn } from "../../shared/lib/utils";
import { BUILTIN_SECTIONS } from "./sections";

export function SettingsPage() {
  const { t } = useTranslation();
  const { section } = useParams();
  const { user } = useDocsData();
  const contributed = useSlot("settingsSections");
  const sections = [...BUILTIN_SECTIONS, ...contributed].filter((s) => !s.requires || can(user, s.requires)).sort((a, b) => (a.order ?? 100) - (b.order ?? 100));
  const current = sections.find((s) => s.id === section);
  if (!current) return <Navigate to={paths.settings(sections[0]?.id)} replace />;
  const Component = current.component;
  return (
    <div className="flex h-full flex-col">
      <PageHeader icon={<Settings />} title={t("nav.settings")} />
      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        <nav
          className="flex shrink-0 gap-1 overflow-x-auto border-b border-surface-200 p-2 dark:border-surface-800 md:block md:w-52 md:space-y-px md:overflow-y-auto md:border-b-0 md:border-r"
          aria-label={t("nav.settings")}
        >
          {sections.map((s) => {
            const Icon = s.icon;
            return (
              <NavLink
                key={s.id}
                to={paths.settings(s.id)}
                className={({ isActive }) =>
                  cn("flex h-8 shrink-0 items-center gap-2 whitespace-nowrap rounded-md px-2 text-[13px]", isActive ? "bg-surface-100 font-medium text-surface-900 dark:bg-surface-800 dark:text-white" : "text-surface-600 hover:bg-surface-50 dark:text-surface-400 dark:hover:bg-surface-900")
                }
              >
                {Icon && <Icon className="h-4 w-4" />}
                {t(s.label)}
              </NavLink>
            );
          })}
        </nav>
        <div className="min-w-0 flex-1 overflow-y-auto">
          <div className="mx-auto max-w-3xl p-4 sm:p-6">
            <Component />
          </div>
        </div>
      </div>
    </div>
  );
}

// Admin shell — placeholder until the admin features land (see PLAN.md).
import { useTranslation } from "react-i18next";

export function App() {
  const { t } = useTranslation();
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-2 bg-surface-50 p-6 text-center dark:bg-surface-950">
      <h1 className="text-xl font-semibold text-surface-900 dark:text-surface-50">{t("app.placeholder")}</h1>
      <p className="max-w-md text-sm text-surface-500">{t("app.tagline")}</p>
    </main>
  );
}

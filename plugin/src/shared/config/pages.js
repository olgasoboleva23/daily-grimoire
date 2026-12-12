// Page names, labels and note links used to open the app tab.
import { FINANCE_PAGE, SUPPLIES } from "./paths.js";
import { t } from "../i18n/index.js";

export const UI_VIEW = "ui-app";

export const pages = {
  dashboard: { title: "Dashboard", icon: "✦", main: true },
  calendar: { title: "Calendar", icon: "🗓", main: true },
  projects: { title: "Projects", icon: "📁" },
  finance: { title: "Finance", icon: "💰", widget: "finance", card: true, note: FINANCE_PAGE },
  shop: { title: "Shop", icon: "🛍" },
  supplies: { title: "Supplies", icon: "📦", note: `${SUPPLIES}.md` },
  meds: { title: "Medication", icon: "💊" },
  food: { title: t("food.title"), icon: "🍽" },
};

// Existing links to the old page notes still select their Vue page.
export function pageOf(path) {
  return Object.entries(pages).find(([, p]) => "note" in p &&
    p.note.replace(/\.md$/, "") === path.replace(/\.md$/, ""))?.[0] ?? null;
}

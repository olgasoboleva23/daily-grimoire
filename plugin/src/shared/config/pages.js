// Page names and labels used to open the app tab.
import { t } from "../i18n/index.js";

export const UI_VIEW = "ui-app";

export const pages = {
  dashboard: { title: "Dashboard", icon: "✦", main: true },
  calendar: { title: "Calendar", icon: "🗓", main: true },
  projects: { title: "Projects", icon: "📁" },
  finance: { title: "Finance", icon: "💰", widget: "finance", card: true },
  shop: { title: "Shop", icon: "🛍" },
  supplies: { title: "Supplies", icon: "📦" },
  meds: { title: "Medication", icon: "💊" },
  food: { title: t("food.title"), icon: "🍽" },
};

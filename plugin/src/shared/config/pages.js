// Page names and labels used to open the app tab.
import { t } from "../i18n/index.js";

export const UI_VIEW = "ui-app";

export const pages = {
  dashboard: { title: t("app.pages.dashboard"), icon: "✦", main: true },
  calendar: { title: t("app.pages.calendar"), icon: "🗓", main: true },
  projects: { title: t("app.pages.projects"), icon: "📁" },
  finance: { title: t("app.pages.finance"), icon: "💰", widget: "finance", card: true },
  shop: { title: t("app.pages.shop"), icon: "🛍" },
  supplies: { title: t("app.pages.supplies"), icon: "📦" },
  meds: { title: t("app.pages.meds"), icon: "💊" },
  food: { title: t("food.title"), icon: "🍽" },
};

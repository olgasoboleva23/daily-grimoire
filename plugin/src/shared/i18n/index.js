import { getLanguage } from "obsidian";
import { createI18n } from "vue-i18n";
import foodEn from "./locales/en/food.yaml";
import foodRu from "./locales/ru/food.yaml";
import commonEn from "./locales/en/common.yaml";
import appEn from "./locales/en/app.yaml";
import commonRu from "./locales/ru/common.yaml";
import appRu from "./locales/ru/app.yaml";
import planningEn from "./locales/en/planning.yaml";
import planningRu from "./locales/ru/planning.yaml";
import widgetsEn from "./locales/en/widgets.yaml";
import widgetsRu from "./locales/ru/widgets.yaml";

export const locale = getLanguage().split("-")[0] === "ru" ? "ru" : "en";

const i18n = createI18n({
  legacy: false,
  locale,
  fallbackLocale: "en",
  messages: {
    en: { ...foodEn, ...commonEn, ...appEn, ...planningEn, ...widgetsEn },
    ru: { ...foodRu, ...commonRu, ...appRu, ...planningRu, ...widgetsRu },
  },
});

/** @type {(key: string, values?: Record<string, unknown> | number, plural?: number) => string} */
export const t = i18n.global.t;

export const d = i18n.global.d;

export const tm = i18n.global.tm;

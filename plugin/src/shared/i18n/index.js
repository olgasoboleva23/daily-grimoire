import { getLanguage } from "obsidian";
import { createI18n } from "vue-i18n";
import en from "./locales/en.yaml";
import ru from "./locales/ru.yaml";

const i18n = createI18n({
  legacy: false,
  locale: getLanguage().split("-")[0] === "ru" ? "ru" : "en",
  fallbackLocale: "en",
  messages: { en, ru },
});

export const { t, d } = i18n.global;

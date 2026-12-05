import i18next from "i18next";
import { initReactI18next } from "react-i18next";
import en from "./en.json";
import fr from "./fr.json";

export const EN_LANG_STORAGE_KEY = "revisio_en_lang";

function getInitialEnSpaceLang(): "en" | "fr" {
  try {
    const saved = localStorage.getItem(EN_LANG_STORAGE_KEY);
    if (saved === "fr" || saved === "en") return saved;
  } catch {}
  return "en";
}

export const i18nEn = i18next.createInstance();

i18nEn.use(initReactI18next).init({
  resources: {
    en: { translation: en },
    fr: { translation: fr },
  },
  lng: getInitialEnSpaceLang(),
  fallbackLng: "en",
  interpolation: {
    escapeValue: false,
  },
});

export function setEnSpaceLanguage(lang: "en" | "fr"): void {
  try {
    localStorage.setItem(EN_LANG_STORAGE_KEY, lang);
  } catch {}
  i18nEn.changeLanguage(lang);
}

export function getEnSpaceLanguage(): "en" | "fr" {
  const current = i18nEn.language;
  return current === "fr" ? "fr" : "en";
}

export default i18nEn;

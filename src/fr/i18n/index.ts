import i18next from "i18next";
import { initReactI18next } from "react-i18next";
import fr from "./fr.json";
import en from "./en.json";

export const FR_LANG_STORAGE_KEY = "revisio_fr_lang";

function getInitialFrSpaceLang(): "fr" | "en" {
  try {
    const saved = localStorage.getItem(FR_LANG_STORAGE_KEY);
    if (saved === "en" || saved === "fr") return saved;
  } catch {}
  return "fr";
}

export const i18nFr = i18next.createInstance();

i18nFr.use(initReactI18next).init({
  resources: {
    fr: { translation: fr },
    en: { translation: en },
  },
  lng: getInitialFrSpaceLang(),
  fallbackLng: "fr",
  interpolation: {
    escapeValue: false,
  },
});

export function setFrSpaceLanguage(lang: "fr" | "en"): void {
  try {
    localStorage.setItem(FR_LANG_STORAGE_KEY, lang);
  } catch {}
  i18nFr.changeLanguage(lang);
}

export function getFrSpaceLanguage(): "fr" | "en" {
  const current = i18nFr.language;
  return current === "en" ? "en" : "fr";
}

export default i18nFr;

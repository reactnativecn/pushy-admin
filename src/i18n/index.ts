import i18n from 'i18next';
import LanguageDetector from 'i18next-browser-languagedetector';
import { initReactI18next } from 'react-i18next';
import { resources } from './resources';

i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources,
    fallbackLng: 'zh-CN',
    // An empty translation is intentional (e.g. a unit English has no word for);
    // i18next 27 would otherwise render the fallback language instead.
    returnEmptyString: true,
    interpolation: {
      escapeValue: false,
    },
  });

export default i18n;

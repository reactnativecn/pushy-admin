import i18n from 'i18next';
import LanguageDetector from 'i18next-browser-languagedetector';
import { initReactI18next } from 'react-i18next';

i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    // 语言包由 ./catalogs 按需加载后加入
    resources: {},
    // 英文包和中文包的 key 完全一致（locales.test.ts 保证），英语不需要再回退到中文
    fallbackLng: { en: [], default: ['zh-CN'] },
    // An empty translation is intentional (e.g. a unit English has no word for);
    // i18next 27 would otherwise render the fallback language instead.
    returnEmptyString: true,
    interpolation: {
      escapeValue: false,
    },
  });

export default i18n;

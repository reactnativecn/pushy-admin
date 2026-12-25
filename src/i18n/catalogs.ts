import i18n from 'i18next';

// 每种语言一个按需加载的包，首屏只下载当前语言
const catalogLoaders = {
  en: () => import('./locales/en.json'),
  'zh-CN': () => import('./locales/zh-CN.json'),
};

/** 与 i18next 的 fallbackLng 一致：英语用英文包，其余语言都用中文包。 */
export const catalogFor = (language?: string): keyof typeof catalogLoaders =>
  language?.toLowerCase().split('-')[0] === 'en' ? 'en' : 'zh-CN';

const loaded = new Set<string>();

async function loadCatalog(language?: string) {
  const name = catalogFor(language);
  if (loaded.has(name)) {
    return;
  }
  const load = catalogLoaders[name];
  // 偶发的网络错误重试一次
  const { default: catalog } = await load().catch(load);
  i18n.addResourceBundle(name, 'translation', catalog);
  loaded.add(name);
}

let latestSwitch = 0;

/**
 * 先下载语言包再切换，界面不会闪出未翻译的 key；下载失败时抛错并保持原语言。
 * 切换语言都要走这里，不要直接调用 i18n.changeLanguage。
 */
export async function switchLanguage(language: string) {
  latestSwitch += 1;
  const current = latestSwitch;
  await loadCatalog(language);
  // 等待期间又选了别的语言，以最后一次为准
  if (current === latestSwitch) {
    await i18n.changeLanguage(language);
  }
}

import { StyleProvider } from '@ant-design/cssinjs';
import { ConfigProvider, theme as antdTheme } from 'antd';
import enUS from 'antd/locale/en_US';
import zhCN from 'antd/locale/zh_CN';
import { useMemo } from 'react';
import { createRoot } from 'react-dom/client';
import { useTranslation } from 'react-i18next';
import { RouterProvider } from 'react-router-dom';

import './index.css';
import i18n from './i18n';
import { switchLanguage } from './i18n/catalogs';
import './utils/dayjs';
import { QueryClientProvider } from '@tanstack/react-query';
import { router } from './router';
import { themeConfig } from './theme';
import { queryClient } from './utils/queryClient';
import { retireLegacyPwaState } from './utils/service-worker-retirement';
import { ThemeModeProvider, useThemeMode } from './utils/theme-mode';

const antdLocaleMap: Record<string, typeof zhCN> = {
  en: enUS,
  'zh-CN': zhCN,
};

// pushy-admin does not offer a useful offline mode. Keep removing registrations
// and caches left by older releases instead of maintaining a second cache layer
// on top of fingerprinted HTTP assets.
if (typeof window !== 'undefined') {
  window.addEventListener('load', () => {
    void retireLegacyPwaState();
  });
}

function ThemedApp() {
  const { i18n } = useTranslation();
  const { isDark } = useThemeMode();
  const language = i18n.resolvedLanguage ?? i18n.language;
  const antdLocale = antdLocaleMap[language] ?? zhCN;
  const theme = useMemo(
    () => ({
      ...themeConfig,
      algorithm: isDark ? antdTheme.darkAlgorithm : antdTheme.defaultAlgorithm,
    }),
    [isDark],
  );

  return (
    // layer: antd 样式进入 @layer antd(index.css 声明的层序中低于 Tailwind
    // utilities),否则 cssinjs 的未分层样式会压掉 mb-4 等工具类
    <StyleProvider layer>
      <ConfigProvider locale={antdLocale} theme={theme}>
        <QueryClientProvider client={queryClient}>
          <RouterProvider router={router} />
        </QueryClientProvider>
      </ConfigProvider>
    </StyleProvider>
  );
}

function App() {
  return (
    <ThemeModeProvider>
      <ThemedApp />
    </ThemeModeProvider>
  );
}

const root = document.getElementById('main');
if (root) {
  // 语言包和当前页面的代码同时下载。语言包重试后仍失败也照常渲染，不能留白屏
  void switchLanguage(i18n.language)
    .catch((error) => console.error('Failed to load translations', error))
    .then(() => createRoot(root).render(<App />));
}

import { StyleProvider } from '@ant-design/cssinjs';
import { ConfigProvider } from 'antd';
import enUS from 'antd/locale/en_US';
import zhCN from 'antd/locale/zh_CN';
import { type ReactNode, useLayoutEffect, useMemo } from 'react';
import { createRoot } from 'react-dom/client';
import { useTranslation } from 'react-i18next';
import { RouterProvider } from 'react-router-dom';

import './index.css';
import i18n from './i18n';
import { switchLanguage } from './i18n/catalogs';
import './utils/dayjs';
import { QueryClientProvider } from '@tanstack/react-query';
import { router } from './router';
import { componentDefaults, getThemeConfig } from './theme';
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

function AntdProvider({
  children,
  locale,
  theme,
}: {
  children: ReactNode;
  locale: typeof zhCN;
  theme: ReturnType<typeof getThemeConfig>;
}) {
  return (
    // layer: antd 样式进入 @layer antd(index.css 声明的层序中低于 Tailwind
    // utilities),否则 cssinjs 的未分层样式会压掉 mb-4 等工具类
    <StyleProvider layer>
      <ConfigProvider locale={locale} theme={theme} {...componentDefaults}>
        {children}
      </ConfigProvider>
    </StyleProvider>
  );
}

function ThemedApp() {
  const { i18n } = useTranslation();
  const { isDark } = useThemeMode();
  const language = i18n.resolvedLanguage ?? i18n.language;
  const antdLocale = antdLocaleMap[language] ?? zhCN;
  const theme = useMemo(() => getThemeConfig(isDark), [isDark]);

  // message / Modal.confirm 等静态方法渲染在应用树之外，拿不到下面的 Provider，
  // 不单独配置就会退回 antd 默认主题（暗色模式下弹白框）
  useLayoutEffect(() => {
    ConfigProvider.config({
      holderRender: (children) => (
        <AntdProvider locale={antdLocale} theme={theme}>
          {children}
        </AntdProvider>
      ),
    });
  }, [antdLocale, theme]);

  return (
    <AntdProvider locale={antdLocale} theme={theme}>
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    </AntdProvider>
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

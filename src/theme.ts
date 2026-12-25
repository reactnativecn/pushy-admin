import type { ConfigProviderProps, ThemeConfig } from 'antd';
import { theme as antdTheme } from 'antd';

/**
 * 全站视觉规范。antd 组件走 token，Tailwind 通过 index.css 的 @theme 映射消费
 * antd 暴露的 CSS 变量（--ant-color-*），两边共用这一份取值。
 *
 * - 结构靠细线和留白，不靠阴影与色块；
 * - 蓝色只留给主操作、选中态和“已发布”状态，其余一律中性灰；
 * - 层级靠字号与灰度拉开，少用粗体。
 */

// logo 的蓝（#4483ed）配白字对比度不足 4.5，浅色下的按钮和链接用同色相加深一档
const BRAND_ON_LIGHT = '#2f6fe0';
const BRAND_ON_DARK = '#4483ed';

const FONT_FAMILY =
  "-apple-system, BlinkMacSystemFont, 'Segoe UI Variable Text', 'Segoe UI', Roboto, 'PingFang SC', 'HarmonyOS Sans SC', 'Microsoft YaHei UI', 'Noto Sans SC', sans-serif";
const FONT_FAMILY_CODE =
  "ui-monospace, 'SF Mono', 'JetBrains Mono', Menlo, Consolas, monospace";

const lightToken: ThemeConfig['token'] = {
  colorPrimary: BRAND_ON_LIGHT,
  colorInfo: BRAND_ON_LIGHT,
  colorLink: BRAND_ON_LIGHT,
  colorTextBase: '#0b0f19',
  colorBgLayout: '#f7f8fa',
  colorBorder: '#dce0e6',
  colorBorderSecondary: '#e9ebef',
};

const darkToken: ThemeConfig['token'] = {
  colorPrimary: BRAND_ON_DARK,
  colorInfo: BRAND_ON_DARK,
  colorLink: '#7aa7f5',
  colorTextBase: '#f3f5f9',
  colorBgBase: '#0c0d10',
  // darkAlgorithm 按 HSL 提亮，会把带一点蓝的底色越提越蓝，这里直接给定各层取值
  colorBgLayout: '#0c0d10',
  colorBgContainer: '#141519',
  colorBgElevated: '#1c1e23',
  colorBorder: '#33363d',
  colorBorderSecondary: '#25272d',
};

const selectedRowBg = (percent: number) =>
  `color-mix(in srgb, var(--ant-color-primary) ${percent}%, var(--ant-color-bg-container))`;

export const getThemeConfig = (isDark: boolean): ThemeConfig => ({
  // 开启 CSS 变量模式，antd 会输出 --ant-color-primary 等变量，供 Tailwind 复用。
  cssVar: {},
  algorithm: isDark ? antdTheme.darkAlgorithm : antdTheme.defaultAlgorithm,
  token: {
    ...(isDark ? darkToken : lightToken),
    fontFamily: FONT_FAMILY,
    fontFamilyCode: FONT_FAMILY_CODE,
    borderRadius: 8,
    borderRadiusLG: 12,
    borderRadiusSM: 6,
    controlHeight: 34,
    controlHeightLG: 42,
    controlHeightSM: 26,
  },
  components: {
    Button: {
      defaultShadow: 'none',
      primaryShadow: 'none',
      dangerShadow: 'none',
    },
    Card: {
      headerFontSize: 15,
      headerFontSizeSM: 15,
      headerHeightSM: 48,
      headerPaddingSM: 16,
      bodyPaddingSM: 16,
      fontWeightStrong: 500,
    },
    Menu: {
      activeBarHeight: 0,
      horizontalItemBorderRadius: 8,
      horizontalItemHoverBg: 'var(--ant-color-fill-tertiary)',
      horizontalItemSelectedBg: 'var(--ant-color-fill-secondary)',
      horizontalItemSelectedColor: 'var(--ant-color-text)',
      horizontalItemHoverColor: 'var(--ant-color-text)',
      itemColor: 'var(--ant-color-text-secondary)',
    },
    Table: {
      // 不能用透明：吸顶表头和固定列要盖住滚动内容
      headerBg: 'var(--ant-color-bg-container)',
      headerColor: 'var(--ant-color-text-tertiary)',
      headerSplitColor: 'transparent',
      fontWeightStrong: 500,
      rowHoverBg: 'var(--ant-color-fill-quaternary)',
      rowSelectedBg: selectedRowBg(8),
      rowSelectedHoverBg: selectedRowBg(12),
    },
  },
});

/** 组件级默认行为，页面和 message / Modal.confirm 等静态方法共用。 */
export const componentDefaults: Pick<ConfigProviderProps, 'button'> = {
  // 不在两个汉字的按钮文案中间插空格
  button: { autoInsertSpace: false },
};

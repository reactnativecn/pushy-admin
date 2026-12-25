import { afterAll, expect, test } from 'bun:test';
import { catalogFor, switchLanguage } from './catalogs';
import i18n from './index';
import en from './locales/en.json';
import zhCN from './locales/zh-CN.json';

afterAll(() => switchLanguage('zh-CN'));

test('English uses the English catalog, everything else the Chinese one', () => {
  expect(['en', 'en-US', 'EN-gb'].map(catalogFor)).toEqual(['en', 'en', 'en']);
  expect(['zh', 'zh-TW', 'fr', undefined].map(catalogFor)).toEqual(
    Array(4).fill('zh-CN'),
  );
});

test('switching loads the JSON catalogs without overrides', async () => {
  await switchLanguage('en-US');
  expect(i18n.resolvedLanguage).toBe('en');
  expect(i18n.t('nav.applications')).toBe(en.nav.applications);
  expect(i18n.getResourceBundle('en', 'translation')).toMatchObject(en);

  await switchLanguage('fr');
  expect(i18n.resolvedLanguage).toBe('zh-CN');
  expect(i18n.t('nav.applications')).toBe(zhCN.nav.applications);
  expect(i18n.getResourceBundle('zh-CN', 'translation')).toMatchObject(zhCN);
});

test('the last of several quick switches wins', async () => {
  await Promise.all([switchLanguage('zh-CN'), switchLanguage('en')]);
  expect(i18n.language).toBe('en');
});

import { expect, test } from 'bun:test';
import i18n from './index';

test('an empty translation renders empty, not the fallback language', () => {
  const [fallback = ''] = i18n.options.fallbackLng as string[];
  const other = fallback === 'en' ? 'zh-CN' : 'en';
  i18n.addResource(fallback, 'translation', 'test.empty', 'fallback');
  i18n.addResource(other, 'translation', 'test.empty', '');
  expect(i18n.getFixedT(other)('test.empty')).toBe('');
});

import { expect, test } from 'bun:test';
import i18n from './index';

test('an empty translation renders empty, not the fallback language', () => {
  // 日语没有自己的语言包，回退到 zh-CN
  i18n.addResource('zh-CN', 'translation', 'test.empty', 'fallback');
  i18n.addResource('ja', 'translation', 'test.empty', '');
  expect(i18n.getFixedT('ja')('test.empty')).toBe('');
});

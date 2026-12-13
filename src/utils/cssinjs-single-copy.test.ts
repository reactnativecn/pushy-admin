import { expect, test } from 'bun:test';
import { createRequire } from 'node:module';

// StyleProvider only reaches antd when both resolve to the same copy of
// cssinjs. With two copies antd's styles leave @layer antd and override the
// Tailwind utilities (icons lose their colors), so keep package.json pinned to
// the version antd depends on.
test('antd and the app share one copy of @ant-design/cssinjs', () => {
  const own = createRequire(import.meta.url);
  const antd = createRequire(own.resolve('antd/package.json'));
  expect(antd.resolve('@ant-design/cssinjs')).toBe(
    own.resolve('@ant-design/cssinjs'),
  );
});

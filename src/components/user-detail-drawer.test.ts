import { expect, test } from 'bun:test';
import { describePhone } from './user-detail-drawer';

const t = (key: string, options?: Record<string, unknown>) =>
  options?.phone ? `${key} ${options.phone}` : key;

test('tells a missing number from an exemption and an old server', () => {
  expect(
    describePhone(
      { phone: '13800138000', phoneVerifiedAt: '2026-12-24T08:00:00.000Z' },
      t,
    ),
  ).toBe('admin_users.phone_verified 13800138000');
  expect(describePhone({ phone: null, phoneExemptedAt: null }, t)).toBe(
    'user.phone_unbound',
  );
  expect(
    describePhone(
      { phone: null, phoneExemptedAt: '2026-12-24T08:00:00.000Z' },
      t,
    ),
  ).toBe('admin_users.phone_exempted');
  expect(describePhone({}, t)).toBe('-');
});

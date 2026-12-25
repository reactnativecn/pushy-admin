import { expect, test } from 'bun:test';
import type { User } from '@/types';
import { phoneDeadlineDays, shouldRemindPhone } from './phone-binding.logic';

const user = (overrides: Partial<User> = {}): User => ({
  id: 42,
  email: 'dev@example.com',
  name: 'Dev',
  tier: 'free',
  phoneVerification: {
    phone: null,
    remind: true,
    captcha: { region: 'cn', prefix: 'p', sceneId: 's' },
  },
  ...overrides,
});

test('reminds only when the server asks for it', () => {
  expect(shouldRemindPhone(user())).toBe(true);
  expect(shouldRemindPhone(null)).toBe(false);
  expect(shouldRemindPhone(user({ phoneVerification: undefined }))).toBe(false);
  expect(shouldRemindPhone(user({ deletionScheduledAt: '2027-01-01' }))).toBe(
    false,
  );
});

test('reads the deadline as Beijing days', () => {
  const days = { lastDay: '2027-02-28', suspendFrom: '2027-03-01' };
  expect(phoneDeadlineDays('2027-02-28T16:00:00.000Z')).toEqual(days);
  expect(phoneDeadlineDays('2027-03-01T00:00:00+08:00')).toEqual(days);
  // 当天中午截止时，当天已不是完整的一天
  expect(phoneDeadlineDays('2027-03-01T12:00:00+08:00')).toEqual(days);
  expect(phoneDeadlineDays(undefined)).toBeNull();
  expect(phoneDeadlineDays('soon')).toBeNull();
});

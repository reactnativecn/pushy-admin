import { expect, test } from 'bun:test';
import type { User } from '@/types';
import {
  PHONE_REMINDER_SNOOZE_MS,
  shouldRemindPhone,
} from './phone-binding.logic';

const now = 1_800_000_000_000;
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
  expect(shouldRemindPhone(user(), null, now)).toBe(true);
  expect(shouldRemindPhone(null, null, now)).toBe(false);
  expect(
    shouldRemindPhone(user({ phoneVerification: undefined }), null, now),
  ).toBe(false);
  expect(
    shouldRemindPhone(user({ deletionScheduledAt: '2027-01-01' }), null, now),
  ).toBe(false);
});

test('a dismissal lasts a week and belongs to one account', () => {
  expect(shouldRemindPhone(user(), `42:${now - 1000}`, now)).toBe(false);
  expect(
    shouldRemindPhone(user(), `42:${now - PHONE_REMINDER_SNOOZE_MS}`, now),
  ).toBe(true);
  expect(shouldRemindPhone(user(), `43:${now}`, now)).toBe(true);
  expect(shouldRemindPhone(user(), 'garbage', now)).toBe(true);
});

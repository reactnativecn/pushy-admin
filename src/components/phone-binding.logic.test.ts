import { expect, test } from 'bun:test';
import type { User } from '@/types';
import { shouldRemindPhone } from './phone-binding.logic';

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

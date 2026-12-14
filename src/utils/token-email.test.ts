import { expect, test } from 'bun:test';
import { readTokenEmail } from './token-email';

const tokenOf = (payload: unknown) =>
  `h.${Buffer.from(JSON.stringify(payload)).toString('base64url')}.s`;

test('reads the address from a mailed token', () => {
  expect(readTokenEmail(tokenOf({ uid: 1, email: 'dev@example.com' }))).toBe(
    'dev@example.com',
  );
});

test('ignores tokens without an address and malformed input', () => {
  expect(readTokenEmail(tokenOf({ uid: 1 }))).toBeUndefined();
  expect(readTokenEmail('')).toBeUndefined();
  expect(readTokenEmail('a.%%%.c')).toBeUndefined();
});

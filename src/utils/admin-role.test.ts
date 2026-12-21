import { describe, expect, test } from 'bun:test';
import { canWriteAdmin, isReadonlyAdmin } from './admin-role';

describe('admin role', () => {
  test('a read-only administrator cannot write', () => {
    const user = { admin: true, adminRole: 'readonly' as const };
    expect(isReadonlyAdmin(user)).toBe(true);
    expect(canWriteAdmin(user)).toBe(false);
  });

  test('a full administrator, or one from a server without adminRole, can write', () => {
    expect(canWriteAdmin({ admin: true, adminRole: 'full' })).toBe(true);
    expect(canWriteAdmin({ admin: true })).toBe(true);
    expect(isReadonlyAdmin({ admin: true })).toBe(false);
  });

  test('a non-administrator is neither', () => {
    for (const user of [
      undefined,
      null,
      {},
      { admin: false, adminRole: 'readonly' as const },
    ]) {
      expect(isReadonlyAdmin(user)).toBe(false);
      expect(canWriteAdmin(user)).toBe(false);
    }
  });
});

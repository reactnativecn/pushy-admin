import { describe, expect, test } from 'bun:test';
import {
  activeUsers,
  blockReasonLabel,
  emptyDomain,
  normalizeDomain,
  purgeable,
  purgeAll,
} from './admin-email-domains.logic';

describe('admin email domains', () => {
  test('normalizes a typed domain', () => {
    expect(normalizeDomain(' @Spam.Example ')).toBe('spam.example');
    expect(normalizeDomain('mail.a-b.co')).toBe('mail.a-b.co');
  });

  test('rejects anything that is not a bare domain', () => {
    for (const value of [
      '',
      'nodot',
      'a@b.example',
      'x y.com',
      '-a.com',
      'a..b',
    ]) {
      expect(normalizeDomain(value)).toBeNull();
    }
  });

  test('counts the users a block would still suspend', () => {
    expect(activeUsers({ users: 5, suspended: 2 })).toBe(3);
    expect(activeUsers(emptyDomain('a.example'))).toBe(0);
  });

  test('only offers blocked domains with suspended users for a purge', () => {
    const row = { blocked: true, protected: false, suspended: 1 };
    expect(purgeable(row)).toBe(true);
    expect(purgeable({ ...row, blocked: false })).toBe(false);
    expect(purgeable({ ...row, protected: true })).toBe(false);
    expect(purgeable({ ...row, suspended: 0 })).toBe(false);
  });

  test('repeats a purge until nothing remains or a batch deletes nothing', async () => {
    const run = async (
      batches: Array<{ deleted: number; remaining: number }>,
    ) => {
      const progress: number[] = [];
      const pending = [...batches];
      const result = await purgeAll(
        async () => pending.shift() ?? { deleted: 0, remaining: 0 },
        (deleted) => progress.push(deleted),
      );
      return { result, progress, unused: pending.length };
    };
    expect(
      await run([
        { deleted: 50, remaining: 10 },
        { deleted: 10, remaining: 0 },
        { deleted: 9, remaining: 0 },
      ]),
    ).toEqual({
      result: { deleted: 60, remaining: 0 },
      progress: [50, 60],
      unused: 1,
    });
    expect(
      await run([
        { deleted: 50, remaining: 2 },
        { deleted: 0, remaining: 2 },
        { deleted: 2, remaining: 0 },
      ]),
    ).toEqual({
      result: { deleted: 50, remaining: 2 },
      progress: [50, 50],
      unused: 1,
    });
  });

  test('labels every block reason', () => {
    const t = (key: string) => key;
    expect(blockReasonLabel('manual', t)).toBe(
      'admin_email_domains.reason_manual',
    );
    expect(blockReasonLabel('domain-threshold', t)).toBe(
      'admin_email_domains.reason_auto',
    );
    expect(blockReasonLabel(undefined, t)).toBe(
      'admin_email_domains.reason_legacy',
    );
    expect(blockReasonLabel('something-new', t)).toBe('something-new');
  });
});

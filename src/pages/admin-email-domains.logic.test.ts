import { describe, expect, test } from 'bun:test';
import {
  activeUsers,
  blockReasonLabel,
  emptyDomain,
  normalizeDomain,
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

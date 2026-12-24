import { describe, expect, test } from 'bun:test';
import type { AdminCliTrace } from '@/types';
import {
  findUserIdByEmail,
  formatAddress,
  formatCi,
  formatSystem,
  isValidSearch,
  normalizeSearch,
  parseSearch,
} from './admin-cli-traces.logic';

const UUID = '11111111-2222-4333-8444-555555555555';

describe('isValidSearch', () => {
  test('用户填 ID 或完整邮箱', () => {
    expect(isValidSearch('userId', '42')).toBe(true);
    expect(isValidSearch('userId', 'a@b.c')).toBe(true);
    for (const value of ['0', '-1', '1.5', 'a@b', '@b.c', 'a b@c.d', '']) {
      expect(isValidSearch('userId', value)).toBe(false);
    }
  });

  test('IP 支持 v4 和 v6', () => {
    for (const value of [
      '203.0.113.7',
      '2409:8a00::1',
      '::',
      '::ffff:1.2.3.4',
    ]) {
      expect(isValidSearch('ip', value)).toBe(true);
    }
    for (const value of [
      '203.0.113',
      '999.999.999.999',
      '203.0.113.256',
      'abc:def',
      '1::2::3',
      '1:2:3:4:5:6:7:8:9',
      '::ffff:1.2.3.999',
      '::1]/x[',
      'my-mac',
      UUID,
      '',
    ]) {
      expect(isValidSearch('ip', value)).toBe(false);
    }
  });

  test('设备标识和调用编号必须是 UUID', () => {
    expect(isValidSearch('deviceId', UUID)).toBe(true);
    expect(isValidSearch('invocationId', UUID.toUpperCase())).toBe(true);
    expect(isValidSearch('deviceId', UUID.slice(1))).toBe(false);
  });
});

test('normalizeSearch 去空格并转小写', () => {
  expect(normalizeSearch(' 2409:8A00::1 ')).toBe('2409:8a00::1');
  expect(normalizeSearch(' Alice@Example.com ')).toBe('alice@example.com');
});

test('findUserIdByEmail 只认完全一致的邮箱', () => {
  const users = [
    { id: 1, email: 'xa@b.c' },
    { id: 2, email: 'A@b.c' },
  ];
  expect(findUserIdByEmail(users, 'a@b.c')).toBe(2);
  expect(findUserIdByEmail(users, '@b.c')).toBeNull();
});

describe('parseSearch', () => {
  const parse = (query: string) => parseSearch(new URLSearchParams(query));

  test('没有值就是没有条件', () => {
    expect(parse('')).toBeUndefined();
    expect(parse('field=ip&value=')).toBeUndefined();
  });

  test('有效条件会归一化', () => {
    expect(parse('field=ip&value=2409:8A00::1')).toEqual({
      field: 'ip',
      value: '2409:8a00::1',
      valid: true,
    });
  });

  test('看不懂的条件标成无效，不会当成没有条件', () => {
    expect(parse('field=userId&value=abc')?.valid).toBe(false);
    expect(parse('field=hostname&value=x')?.valid).toBe(false);
    expect(parse('value=42')?.valid).toBe(false);
  });
});

describe('展示', () => {
  const trace = (patch: Partial<AdminCliTrace>) =>
    ({ environment: {}, identity: null, ...patch }) as AdminCliTrace;

  test('缺失的字段显示为 -', () => {
    expect(formatAddress('', '')).toBe('-');
    expect(formatSystem({})).toBe('-');
    expect(formatCi(trace({}))).toBe('-');
  });

  test('拼接已有的字段', () => {
    expect(formatAddress('203.0.113.7', '')).toBe('203.0.113.7');
    expect(formatAddress('203.0.113.7', 'CN')).toBe('203.0.113.7 (CN)');
    expect(formatSystem({ os: 'darwin', osRelease: '27.3.0' })).toBe(
      'darwin 27.3.0',
    );
    expect(
      formatCi(
        trace({
          environment: { ci: { provider: 'github', jobId: '9' } },
          identity: { ciActor: 'octocat' },
        }),
      ),
    ).toBe('github · 9 · octocat');
  });
});

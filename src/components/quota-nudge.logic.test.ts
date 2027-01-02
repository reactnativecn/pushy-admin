import { describe, expect, test } from 'bun:test';
import { quotas } from '@/constants/quotas';
import type { OrderQuotes } from '@/pages/user/billing';
import type { User } from '@/types';
import {
  evaluateQuotaUsage,
  getQuotaOptions,
  isQuotaNudgeSnoozed,
  mayNeedQuotaNudge,
  sumDailyUsage,
} from './quota-nudge.logic';

const NOW = Date.parse('2027-01-02T04:00:00.000Z');
const DAY = 86_400_000;
const inDays = (days: number) => new Date(NOW + days * DAY).toISOString();
const limit = quotas.premium.pv;

const user = (extra: Partial<User> = {}): User => ({
  id: 1,
  email: 'owner@example.com',
  name: 'owner',
  tier: 'premium',
  tierExpiresAt: inDays(100),
  // 剩余额度，今天在前
  last7dCounts: [90_000, 10_000, 15_000, 19_999, 80_000, 80_000, 80_000],
  ...extra,
});

describe('mayNeedQuotaNudge', () => {
  test('needs the last three full days above 80%, ignoring today', () => {
    expect(mayNeedQuotaNudge(user(), limit, NOW)).toBe(true);
    // 正好 80% 不算超过
    expect(
      mayNeedQuotaNudge(
        user({ last7dCounts: [0, 10_000, 15_000, 20_000] }),
        limit,
        NOW,
      ),
    ).toBe(false);
    expect(
      mayNeedQuotaNudge(
        user({ last7dCounts: [0, 50_000, 0, 0, 0] }),
        limit,
        NOW,
      ),
    ).toBe(false);
  });

  test('stays quiet without enough data', () => {
    for (const last7dCounts of [undefined, [], [0, 0, 0]]) {
      expect(mayNeedQuotaNudge(user({ last7dCounts }), limit, NOW)).toBe(false);
    }
    expect(mayNeedQuotaNudge(user(), undefined, NOW)).toBe(false);
    expect(mayNeedQuotaNudge(user(), 0, NOW)).toBe(false);
  });

  test('skips accounts being deleted, suspended, or on a trial', () => {
    const spent = [0, 0, 0, 0, 0, 0, 0];
    const check = (extra: Partial<User>) =>
      mayNeedQuotaNudge(
        user({ last7dCounts: spent, ...extra }),
        quotas.pro.pv,
        NOW,
      );
    expect(check({ deletionScheduledAt: inDays(5) })).toBe(false);
    expect(
      check({
        phoneVerification: {
          phone: null,
          remind: true,
          suspended: true,
          captcha: { region: '', prefix: '', sceneId: '' },
        },
      }),
    ).toBe(false);
    expect(check({ tier: 'pro', tierExpiresAt: inDays(14) })).toBe(false);
    expect(check({ tier: 'pro', tierExpiresAt: inDays(15) })).toBe(true);
    expect(check({ tier: 'pro', tierExpiresAt: undefined })).toBe(true);
  });
});

describe('sumDailyUsage', () => {
  const day = (date: string, requests: number, requestsStatus?: string) => ({
    date,
    requests,
    requestsStatus,
  });

  test('adds up every app by day', () => {
    expect(
      sumDailyUsage([
        [day('2027-01-02', 1), day('2027-01-01', 2)],
        [day('2027-01-02', 10), day('2027-01-01', 20, 'observed')],
      ]),
    ).toEqual([
      { date: '2027-01-02', used: 11 },
      { date: '2027-01-01', used: 22 },
    ]);
  });

  test('gives no total when any app or day is missing', () => {
    const full = [day('2027-01-02', 1), day('2027-01-01', 2)];
    expect(sumDailyUsage([])).toBeUndefined();
    expect(sumDailyUsage([undefined, full])).toBeUndefined();
    expect(sumDailyUsage([full, undefined])).toBeUndefined();
    expect(sumDailyUsage([full, full.slice(0, 1)])).toBeUndefined();
    expect(
      sumDailyUsage([full, [day('2027-01-01', 1), day('2026-12-31', 1)]]),
    ).toBeUndefined();
  });

  test('counts an idle app as zero', () => {
    expect(
      sumDailyUsage([
        [day('2027-01-02', 1), day('2027-01-01', 2)],
        [
          day('2027-01-02', 0, 'unavailable'),
          day('2027-01-01', 0, 'unavailable'),
        ],
      ]),
    ).toEqual([
      { date: '2027-01-02', used: 1 },
      { date: '2027-01-01', used: 2 },
    ]);
  });
});

describe('evaluateQuotaUsage', () => {
  const daily = (...used: number[]) =>
    used.map((value, index) => ({ date: String(index), used: value }));

  test('counts the streak from yesterday and takes the peak from every day', () => {
    expect(evaluateQuotaUsage(daily(1, 85, 90, 81, 50, 120, 90), 100)).toEqual({
      peak: 120,
      streak: 3,
    });
    expect(evaluateQuotaUsage(daily(130, 85, 90, 81, 90, 90, 90), 100)).toEqual(
      { peak: 130, streak: 6 },
    );
  });

  test('rejects a shorter streak, including one that only today extends', () => {
    expect(evaluateQuotaUsage(daily(99, 85, 90, 80, 99), 100)).toBeUndefined();
    expect(evaluateQuotaUsage(undefined, 100)).toBeUndefined();
  });

  test('does not mistake the days before an upgrade for high usage', () => {
    // 免费版每天用 900 次，昨晚升级到标准版：按剩余额度反推是 9,900 次
    const upgraded = user({
      tier: 'standard',
      last7dCounts: [9_100, 100, 100, 100, 100, 100, 100],
    });
    expect(mayNeedQuotaNudge(upgraded, quotas.standard.pv, NOW)).toBe(true);
    expect(
      evaluateQuotaUsage(
        daily(900, 900, 900, 900, 900, 900, 900),
        quotas.standard.pv,
      ),
    ).toBeUndefined();
  });
});

describe('getQuotaOptions', () => {
  const proration = { amount: 0, dailyAmount: 1, days: 100, mode: 'year' };
  const upgrade = (tier: string, amount: number, extra: object = {}) => ({
    key: tier,
    tier,
    quote: { amount, tier, type: 'upgrade', proration, ...extra },
  });
  const addons = Array.from({ length: 10 }, (_, index) => ({
    checkUpdateAddonUnits: index + 1,
    key: String(index + 1),
    quote: {
      amount: (index + 1) * 300,
      tier: 'custom',
      type: 'upgrade',
      proration,
    },
  }));
  const quotes = (upgrades: object[], checkUpdateAddons: object[] = []) =>
    ({
      checkUpdateAddons,
      current: { checkUpdateAddonMonthlyPrice: 0, checkUpdateAddonUnits: 0 },
      renewals: [],
      upgrades,
    }) as OrderQuotes;
  const addon = { monthlyUnitPrice: 100, quota: 100_000 };

  test('does not claim nothing fits while the add-on price is missing', () => {
    const input = { limit, peak: 170_000, tier: 'custom' as const };
    expect(
      getQuotaOptions({ ...input, quotes: quotes([], addons) }),
    ).toBeUndefined();
    expect(getQuotaOptions({ ...input, quotes: quotes([]) })).toEqual([]);
  });

  test('offers the smallest add-on and plan that fit, cheaper first', () => {
    const options = getQuotaOptions({
      addon,
      limit,
      peak: 170_000,
      quotes: quotes([upgrade('vip1', 9_000), upgrade('pro', 1_300)], addons),
      tier: 'premium',
    });
    // 20 万能装下 17 万，但一买就又超过 80%，所以要 2 份
    expect(options).toEqual([
      {
        kind: 'addon',
        addedQuota: 200_000,
        newLimit: 300_000,
        amount: 600,
        monthlyPrice: 200,
      },
      {
        kind: 'plan',
        tier: 'pro',
        newLimit: quotas.pro.pv,
        amount: 1_300,
        monthlyPrice: undefined,
      },
    ]);
    expect(
      getQuotaOptions({
        addon,
        limit,
        peak: 450_000,
        quotes: quotes([upgrade('pro', 1_300)], addons),
        tier: 'premium',
      })?.map(({ kind }) => kind),
    ).toEqual(['plan', 'addon']);
  });

  test('skips tiers the recent peak would not fit', () => {
    const billing = { monthlyPrice: 300 };
    const free = quotes([
      upgrade('standard', 960, { proration: undefined, billing }),
      upgrade('premium', 2_400, { proration: undefined, billing }),
    ]);
    const pick = (peak: number) =>
      getQuotaOptions({
        addon,
        limit: quotas.free.pv,
        peak,
        quotes: free,
        tier: 'free',
      })?.map((option) => option.kind === 'plan' && option.tier);
    expect(pick(900)).toEqual(['standard']);
    expect(pick(8_001)).toEqual(['premium']);
    expect(pick(90_000)).toEqual([]);
  });

  test('offers custom plans only add-ons and paid plans only payable quotes', () => {
    expect(
      getQuotaOptions({
        addon,
        limit: 200_000,
        peak: 190_000,
        quotes: quotes([upgrade('pro', 1)], addons),
        tier: 'custom',
      })?.map(({ kind, newLimit }) => [kind, newLimit]),
    ).toEqual([['addon', 300_000]]);
    expect(
      getQuotaOptions({
        limit,
        peak: 90_000,
        quotes: quotes([upgrade('pro', 1, { proration: undefined })]),
        tier: 'premium',
      }),
    ).toEqual([]);
  });

  test('finds nothing for the top tier when add-ons on offer are too small', () => {
    expect(
      getQuotaOptions({
        addon,
        limit: quotas.vip3.pv,
        peak: 90_000_000,
        quotes: quotes([], addons),
        tier: 'vip3',
      }),
    ).toEqual([]);
  });
});

test('isQuotaNudgeSnoozed lasts 14 days', () => {
  expect(isQuotaNudgeSnoozed(null, NOW)).toBe(false);
  expect(isQuotaNudgeSnoozed('broken', NOW)).toBe(false);
  expect(isQuotaNudgeSnoozed(String(NOW - 13 * DAY), NOW)).toBe(true);
  expect(isQuotaNudgeSnoozed(String(NOW - 14 * DAY), NOW)).toBe(false);
});

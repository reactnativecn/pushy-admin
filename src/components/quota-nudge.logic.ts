import { quotas } from '@/constants/quotas';
import {
  isPurchasableTier,
  type OrderQuotes,
  type PurchasableTier,
} from '@/pages/user/billing';
import type { User } from '@/types';

/** 用量超过上限的这个比例才算接近上限；推荐的额度也要让近期峰值回到这条线以内 */
export const QUOTA_NUDGE_RATIO = 0.8;
/** 至少连续这么多个完整自然日 */
export const QUOTA_NUDGE_MIN_DAYS = 3;
/** 趋势窗口，含今天 */
export const QUOTA_NUDGE_WINDOW_DAYS = 7;
export const QUOTA_NUDGE_SNOOZE_DAYS = 14;

const DAY_MS = 86_400_000;
// 激活赠送的专业版试用为 7 天，首次发布热更后可再延长 7 天
const MAX_TRIAL_DAYS = 14;

export interface DailyUsage {
  date: string;
  used: number;
}

export function isQuotaNudgeSnoozed(storedAt: string | null, now: number) {
  const elapsed = now - Number(storedAt ?? 0);
  return elapsed >= 0 && elapsed < QUOTA_NUDGE_SNOOZE_DAYS * DAY_MS;
}

/**
 * 接口没有试用标记，只能从套餐和剩余时间推断：专业版且剩余不超过 14 天。
 * 付费专业版的最后两周也会算进来，那时该做的是续费而不是升级。
 */
export function isTrialOrExpiringPro(
  { tier, tierExpiresAt }: Pick<User, 'tier' | 'tierExpiresAt'>,
  now: number,
) {
  return (
    tier === 'pro' &&
    !!tierExpiresAt &&
    Date.parse(tierExpiresAt) - now <= MAX_TRIAL_DAYS * DAY_MS
  );
}

const isNearLimit = (used: number, limit: number) =>
  used > limit * QUOTA_NUDGE_RATIO;

/**
 * 用账户信息自带的数据初筛，绝大多数账户到此为止，不必再发请求。
 * last7dCounts 是每天的剩余额度（今天在前），按当天的上限计算，换过套餐后
 * 用当前上限反推会失真，所以通过初筛后还要用实际请求数复核。
 */
export function mayNeedQuotaNudge(
  user: User,
  limit: number | undefined,
  now: number,
): limit is number {
  if (
    !limit ||
    !(limit > 0) ||
    user.deletionScheduledAt ||
    user.phoneVerification?.suspended ||
    isTrialOrExpiringPro(user, now)
  ) {
    return false;
  }
  const fullDays = (user.last7dCounts ?? []).slice(1, 1 + QUOTA_NUDGE_MIN_DAYS);
  return (
    fullDays.length === QUOTA_NUDGE_MIN_DAYS &&
    fullDays.every((remaining) => isNearLimit(limit - remaining, limit))
  );
}

interface TrafficDay {
  date: string;
  requests: number;
}

/**
 * 把各应用的每日请求数按日期加总，今天在前。任何一个应用没读到或日期对不上，
 * 都返回 undefined。某天零请求时接口会标 unavailable，按 0 计入：闲置应用很常见，
 * 而漏计只会让合计偏小，不会误报。
 */
export function sumDailyUsage(
  apps: ReadonlyArray<readonly TrafficDay[] | undefined>,
): DailyUsage[] | undefined {
  const [first, ...rest] = apps;
  if (!first || rest.some((days) => days?.length !== first.length)) {
    return undefined;
  }
  const totals: DailyUsage[] = [];
  for (const [index, { date }] of first.entries()) {
    let used = 0;
    for (const days of apps) {
      const day = days?.[index];
      if (day?.date !== date || !Number.isFinite(day.requests)) {
        return undefined;
      }
      used += day.requests;
    }
    totals.push({ date, used });
  }
  return totals;
}

/** 从昨天往前数连续接近上限的天数，不足 3 天返回 undefined。今天还没过完，只计入峰值。 */
export function evaluateQuotaUsage(
  daily: readonly DailyUsage[] | undefined,
  limit: number,
) {
  if (!daily) {
    return undefined;
  }
  const fullDays = daily.slice(1);
  const firstNormal = fullDays.findIndex(
    ({ used }) => !isNearLimit(used, limit),
  );
  const streak = firstNormal === -1 ? fullDays.length : firstNormal;
  if (streak < QUOTA_NUDGE_MIN_DAYS) {
    return undefined;
  }
  return { peak: Math.max(...daily.map(({ used }) => used)), streak };
}

export type QuotaOption =
  | {
      kind: 'plan';
      tier: PurchasableTier;
      newLimit: number;
      amount: number;
      /** 免费版首次购买时才有；已付费账户是按剩余有效期补差价 */
      monthlyPrice?: number;
    }
  | {
      kind: 'addon';
      addedQuota: number;
      newLimit: number;
      amount: number;
      monthlyPrice: number;
    };

/**
 * 能容纳近期峰值的最小套餐和最小加购量，本次应付较低的在前；没有合适的返回空数组。
 * 能不能买、多少钱都以服务端报价为准。加购单价没取到时返回 undefined：
 * 这时不能断定没有合适的选择。
 */
export function getQuotaOptions({
  addon,
  limit,
  peak,
  quotes,
  tier,
}: {
  addon?: { monthlyUnitPrice: number; quota: number };
  limit: number;
  peak: number;
  quotes: OrderQuotes;
  tier: User['tier'];
}): QuotaOption[] | undefined {
  const fits = (newLimit: number) =>
    newLimit > limit && !isNearLimit(peak, newLimit);
  const options: QuotaOption[] = [];

  // 账户页不给定制版提供换套餐的入口，这里也不推荐
  const plans =
    tier === 'custom'
      ? []
      : quotes.upgrades.flatMap(({ quote, tier: target }) =>
          isPurchasableTier(target) && (tier === 'free' || quote.proration)
            ? [{ newLimit: quotas[target].pv, quote, tier: target }]
            : [],
        );
  const plan = plans
    .filter(({ newLimit }) => fits(newLimit))
    .sort((a, b) => a.newLimit - b.newLimit)[0];
  if (plan) {
    options.push({
      kind: 'plan',
      tier: plan.tier,
      newLimit: plan.newLimit,
      amount: plan.quote.amount,
      monthlyPrice: plan.quote.billing?.monthlyPrice,
    });
  }

  if (addon) {
    const extra = quotes.checkUpdateAddons
      .map(({ checkUpdateAddonUnits: units = 0, quote }) => ({ quote, units }))
      .filter(({ units }) => fits(limit + units * addon.quota))
      .sort((a, b) => a.units - b.units)[0];
    if (extra) {
      const addedQuota = extra.units * addon.quota;
      options.push({
        kind: 'addon',
        addedQuota,
        newLimit: limit + addedQuota,
        amount: extra.quote.amount,
        monthlyPrice: extra.units * addon.monthlyUnitPrice,
      });
    }
  }
  if (!addon && options.length === 0 && quotes.checkUpdateAddons.length > 0) {
    return undefined;
  }
  return options.sort((a, b) => a.amount - b.amount);
}

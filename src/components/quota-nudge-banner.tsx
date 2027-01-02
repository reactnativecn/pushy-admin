import { useQueries } from '@tanstack/react-query';
import { Alert, Button } from 'antd';
import type { TFunction } from 'i18next';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate } from 'react-router-dom';
import { quotas } from '@/constants/quotas';
import {
  formatMoney,
  getPurchasableTierLabel,
  useOrderBillingConfig,
  useOrderQuotes,
} from '@/pages/user/billing';
import { rootRouterPath } from '@/router';
import { api } from '@/services/api';
import { getWorkspaceAccountId } from '@/services/workspace';
import type { User } from '@/types';
import { useAppList, useUserInfo } from '@/utils/hooks';
import { metricsKeys } from '@/utils/query-keys';
import { safeStorage } from '@/utils/storage';
import {
  type DailyUsage,
  evaluateQuotaUsage,
  getQuotaOptions,
  isQuotaNudgeSnoozed,
  mayNeedQuotaNudge,
  QUOTA_NUDGE_RATIO,
  QUOTA_NUDGE_SNOOZE_DAYS,
  QUOTA_NUDGE_WINDOW_DAYS,
  type QuotaOption,
  sumDailyUsage,
} from './quota-nudge.logic';

// 同一浏览器可能登录多个账户，各自记录
const dismissedKey = (userId: number) => `quota-nudge-dismissed-${userId}`;

/**
 * 连续多日接近每日检查上限时，给出够用的套餐或加购额度。
 * 用量、上限和报价都只属于本人账户，所以在他人的工作空间里不显示；
 * 当天的剩余额度由顶栏和账户页提示，这里只看趋势。
 */
export function QuotaNudgeBanner() {
  const { user } = useUserInfo();
  const [dismissedBy, setDismissedBy] = useState<number>();
  if (!user || getWorkspaceAccountId() || dismissedBy === user.id) {
    return null;
  }
  const limit = (user.quota ?? quotas[user.tier as keyof typeof quotas])?.pv;
  const now = Date.now();
  if (
    isQuotaNudgeSnoozed(safeStorage.get(dismissedKey(user.id)), now) ||
    !mayNeedQuotaNudge(
      user,
      limit,
      user.serverTime ? Date.parse(user.serverTime) : now,
    )
  ) {
    return null;
  }
  const snooze = () => {
    safeStorage.set(dismissedKey(user.id), String(Date.now()));
    setDismissedBy(user.id);
  };
  return <UsageCheck user={user} limit={limit} onSnooze={snooze} />;
}

type NudgeProps = { user: User; limit: number; onSnooze: () => void };

/** 用各应用的实际请求数复核，确认后才去取报价。 */
function UsageCheck(props: NudgeProps) {
  const { apps } = useAppList();
  const daily = useQueries({
    queries: (apps ?? []).flatMap(({ appKey }) =>
      appKey
        ? [
            {
              queryKey: metricsKeys.appTraffic(appKey, QUOTA_NUDGE_WINDOW_DAYS),
              queryFn: () =>
                api.getAppTraffic({
                  appKey,
                  days: QUOTA_NUDGE_WINDOW_DAYS,
                }),
              retry: false,
              staleTime: 60 * 60_000,
              refetchOnWindowFocus: false,
            },
          ]
        : [],
    ),
    combine: (results) => sumDailyUsage(results.map(({ data }) => data?.days)),
  });
  const usage = evaluateQuotaUsage(daily, props.limit);
  return daily && usage ? <Nudge {...props} {...usage} daily={daily} /> : null;
}

function Nudge({
  user,
  limit,
  onSnooze,
  daily,
  peak,
  streak,
}: NudgeProps & { daily: DailyUsage[]; peak: number; streak: number }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const quotesQuery = useOrderQuotes(user);
  const billingConfig = useOrderBillingConfig();

  // 等报价有结果再显示，避免内容跳动
  if (quotesQuery.isLoading || billingConfig.isLoading) {
    return null;
  }
  const options =
    quotesQuery.data &&
    getQuotaOptions({
      addon: billingConfig.checkUpdateAddon,
      limit,
      peak,
      quotes: quotesQuery.data,
      tier: user.tier,
    });

  return (
    <Alert
      banner
      className="mb-4"
      type="info"
      title={t('quota_nudge.title', {
        days: streak,
        percent: QUOTA_NUDGE_RATIO * 100,
      })}
      description={
        <div className="flex flex-wrap items-end gap-x-8 gap-y-3">
          <div className="min-w-0 flex-1 basis-80">
            <div>
              {t('quota_nudge.usage', {
                limit: limit.toLocaleString(),
                peak: peak.toLocaleString(),
                window: QUOTA_NUDGE_WINDOW_DAYS,
              })}
            </div>
            <div>{t('quota_nudge.consequence')}</div>
            <div className="mt-1">{getSuggestion(options, t)}</div>
            {/* 不用 Alert 的 action：窄屏上它会把正文挤成一列 */}
            <div className="mt-2 flex flex-wrap gap-2">
              {pathname !== rootRouterPath.user && (
                <Button
                  size="small"
                  onClick={() => navigate(rootRouterPath.user)}
                >
                  {t('quota_nudge.action')}
                </Button>
              )}
              <Button size="small" type="text" onClick={onSnooze}>
                {t('quota_nudge.snooze', { days: QUOTA_NUDGE_SNOOZE_DAYS })}
              </Button>
            </div>
          </div>
          <UsageTrend daily={daily} limit={limit} peak={peak} />
        </div>
      }
    />
  );
}

function getSuggestion(options: QuotaOption[] | undefined, t: TFunction) {
  // 报价或加购单价没取到时不能说没有合适的档位
  if (!options) {
    return t('quota_nudge.see_account');
  }
  const [first, second] = options.map((option) => describeOption(option, t));
  if (!first) {
    return t('quota_nudge.contact');
  }
  return second
    ? t('quota_nudge.suggest_either', { first, second })
    : t('quota_nudge.suggest', { first });
}

function describeOption(option: QuotaOption, t: TFunction) {
  const limit = option.newLimit.toLocaleString();
  const amount = formatMoney(option.amount);
  if (option.kind === 'addon') {
    return t('quota_nudge.option_addon', {
      quota: option.addedQuota.toLocaleString(),
      limit,
      monthly: formatMoney(option.monthlyPrice),
      amount,
    });
  }
  const tier = getPurchasableTierLabel(option.tier, t);
  return option.monthlyPrice === undefined
    ? t('quota_nudge.option_upgrade', { tier, limit, amount })
    : t('quota_nudge.option_buy', {
        tier,
        limit,
        monthly: formatMoney(option.monthlyPrice),
        amount,
      });
}

/** 每日用量小柱图，横线是当前上限；最右一根是今天，还在累计，用浅色。 */
function UsageTrend({
  daily,
  limit,
  peak,
}: {
  daily: DailyUsage[];
  limit: number;
  peak: number;
}) {
  const { t } = useTranslation();
  const max = Math.max(limit, peak);
  const bars = [...daily].reverse().map(({ date, used }, index) => {
    const isToday = index === daily.length - 1;
    const values = { date: date.slice(5), used: used.toLocaleString() };
    return {
      date,
      isToday,
      height: `${(used / max) * 100}%`,
      label: isToday
        ? t('quota_nudge.today_usage', values)
        : t('quota_nudge.day_usage', values),
    };
  });
  return (
    <div
      role="img"
      aria-label={bars.map(({ label }) => label).join(t('quota_nudge.comma'))}
      className="relative flex h-12 w-40 shrink-0 items-end gap-1"
    >
      {bars.map(({ date, height, isToday, label }) => (
        <div key={date} title={label} className="flex h-full flex-1 items-end">
          <div
            className={`w-full rounded-sm bg-primary ${isToday ? 'opacity-40' : ''}`}
            style={{ height }}
          />
        </div>
      ))}
      <div
        className="pointer-events-none absolute inset-x-0 border-text-tertiary border-t border-dashed"
        style={{ bottom: `${(limit / max) * 100}%` }}
      />
    </div>
  );
}

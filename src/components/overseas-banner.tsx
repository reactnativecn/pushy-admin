import { useQuery } from '@tanstack/react-query';
import { Alert, Button } from 'antd';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CRESC_URL } from '@/constants/links';
import { api } from '@/services/api';
import { useUserInfo } from '@/utils/hooks';
import { userKeys } from '@/utils/query-keys';
import { safeStorage } from '@/utils/storage';

const SNOOZE_DAYS = 30;
const SNOOZE_MS = SNOOZE_DAYS * 86_400_000;

// 同一浏览器可能登录多个账户，各自记录
const dismissedKey = (userId: number) => `overseas-notice-dismissed-${userId}`;

const isSnoozed = (userId: number) =>
  Date.now() - Number(safeStorage.get(dismissedKey(userId)) ?? 0) < SNOOZE_MS;

/**
 * 用户主要在中国大陆以外的账户，推荐改用 Cresc。是否推荐由服务端判断，
 * 只看本人名下的应用，不随工作空间变化；关闭后 30 天内不再出现。
 */
export function OverseasBanner() {
  const { t } = useTranslation();
  const { user } = useUserInfo();
  const [dismissedBy, setDismissedBy] = useState<number>();
  // 正在注销的账户已经有一条横幅，也没有必要再推荐
  const hidden =
    !user ||
    !!user.deletionScheduledAt ||
    dismissedBy === user.id ||
    isSnoozed(user.id);
  const { data } = useQuery({
    queryKey: userKeys.overseas(user?.id),
    queryFn: api.overseasShare,
    enabled: !hidden,
    // 按完整自然日统计，打开期间不必再查
    staleTime: Number.POSITIVE_INFINITY,
  });

  if (hidden || !data?.suggestCresc) {
    return null;
  }
  const snooze = () => {
    safeStorage.set(dismissedKey(user.id), String(Date.now()));
    setDismissedBy(user.id);
  };
  return (
    <Alert
      banner
      className="mb-4"
      type="info"
      title={t('user.overseas_notice', {
        days: data.days,
        percent: data.percent,
      })}
      action={
        <div className="flex flex-wrap justify-end gap-2">
          <Button size="small" type="text" onClick={snooze}>
            {t('user.overseas_notice_snooze', { days: SNOOZE_DAYS })}
          </Button>
          <Button
            size="small"
            type="primary"
            href={CRESC_URL}
            target="_blank"
            rel="noopener noreferrer"
          >
            {t('user.overseas_notice_action')}
          </Button>
        </div>
      }
    />
  );
}

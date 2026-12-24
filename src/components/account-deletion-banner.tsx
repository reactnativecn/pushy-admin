import { WarningFilled } from '@ant-design/icons';
import { useMutation } from '@tanstack/react-query';
import { Button, message } from 'antd';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '@/services/api';
import dayjs from '@/utils/dayjs';
import { useActiveWorkspace, useUserInfo } from '@/utils/hooks';
import { notifyError } from '@/utils/notify-error';
import { userKeys } from '@/utils/query-keys';
import { queryClient } from '@/utils/queryClient';

/**
 * 注销冷静期内固定在每个页面顶部，滚动时不消失，也不能关闭。本人看到撤回入口；
 * 在该账号工作空间里的成员看到同样的提醒，但只能联系所有者撤回。
 * 到期后数据无法恢复，所以用实心红底，不与普通提示混淆。
 */
export function AccountDeletionBanner() {
  const { user } = useUserInfo();
  const workspace = useActiveWorkspace();
  const { t } = useTranslation();
  const { mutate, isPending } = useMutation({
    mutationFn: api.cancelAccountDeletion,
    onSuccess: () => message.success(t('user.delete_account_cancelled')),
    onError: (error) => notifyError(error),
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: userKeys.info() }),
  });
  const workspaceDeletion = workspace?.deletionScheduledAt;

  if (!user?.deletionScheduledAt && !workspaceDeletion) {
    return null;
  }
  return (
    <div className="sticky top-0 z-20 mb-4 flex flex-col gap-px">
      {workspaceDeletion && (
        <DeletionNotice
          email={workspace.account.email}
          scheduledAt={workspaceDeletion}
          serverTime={user?.serverTime}
          hintKey="user.delete_account_member_hint"
        />
      )}
      {user?.deletionScheduledAt && (
        <DeletionNotice
          email={user.email}
          scheduledAt={user.deletionScheduledAt}
          serverTime={user.serverTime}
          hintKey="user.delete_account_pending_hint"
          action={
            <Button size="large" loading={isPending} onClick={() => mutate()}>
              {t('user.delete_account_withdraw')}
            </Button>
          }
        />
      )}
    </div>
  );
}

function DeletionNotice({
  email,
  scheduledAt,
  serverTime,
  hintKey,
  action,
}: {
  email: string;
  scheduledAt: string;
  serverTime?: string;
  hintKey: string;
  action?: ReactNode;
}) {
  const { t } = useTranslation();
  const now = serverTime ? dayjs(serverTime) : dayjs();
  const hoursLeft = dayjs(scheduledAt).diff(now, 'hour', true);
  // 到期后服务端不再接受撤回，只等每日任务删除
  const isDue = hoursLeft <= 0;
  const remaining =
    hoursLeft > 24
      ? t('user.delete_account_days_left', { days: Math.ceil(hoursLeft / 24) })
      : t('user.delete_account_hours_left', { hours: Math.ceil(hoursLeft) });
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 text-white md:px-6"
      style={{ background: '#cf1322' }}
    >
      <WarningFilled style={{ fontSize: 28 }} />
      <div className="min-w-0 flex-1 basis-60">
        <div className="text-base font-semibold">
          {isDue
            ? t('user.delete_account_due')
            : t('user.delete_account_pending', { email, remaining })}
        </div>
        {!isDue && (
          <div className="text-sm">
            {t(hintKey, {
              date: dayjs(scheduledAt).format('YYYY-MM-DD HH:mm'),
            })}
          </div>
        )}
      </div>
      {!isDue && action}
    </div>
  );
}

import { useMutation } from '@tanstack/react-query';
import { Alert, Button, message } from 'antd';
import { useTranslation } from 'react-i18next';
import { api } from '@/services/api';
import dayjs from '@/utils/dayjs';
import { useUserInfo } from '@/utils/hooks';
import { notifyError } from '@/utils/notify-error';
import { userKeys } from '@/utils/query-keys';
import { queryClient } from '@/utils/queryClient';

/** 注销冷静期内在每个页面顶部提示，并提供撤回入口。 */
export function AccountDeletionBanner() {
  const { t } = useTranslation();
  const { user } = useUserInfo();
  const { mutate, isPending } = useMutation({
    mutationFn: api.cancelAccountDeletion,
    onSuccess: () => message.success(t('user.delete_account_cancelled')),
    onError: (error) => notifyError(error),
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: userKeys.info() }),
  });

  if (!user?.deletionScheduledAt) {
    return null;
  }
  const now = user.serverTime ? dayjs(user.serverTime) : dayjs();
  // 到期后服务端不再接受撤回，只等每日任务删除
  const isDue = !now.isBefore(user.deletionScheduledAt);
  return (
    <Alert
      banner
      type="error"
      title={
        isDue
          ? t('user.delete_account_due')
          : t('user.delete_account_pending', {
              date: dayjs(user.deletionScheduledAt).format('YYYY-MM-DD HH:mm'),
            })
      }
      action={
        isDue ? undefined : (
          <Button
            danger
            size="small"
            loading={isPending}
            onClick={() => mutate()}
          >
            {t('user.delete_account_withdraw')}
          </Button>
        )
      }
    />
  );
}

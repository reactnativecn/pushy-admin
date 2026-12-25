import { Alert, Button } from 'antd';
import { lazy, Suspense, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { PhoneVerification } from '@/types';
import dayjs from '@/utils/dayjs';
import { useUserInfo } from '@/utils/hooks';
import { lazyModal } from './lazy-modal';
import { phoneDeadlineDays, shouldRemindPhone } from './phone-binding.logic';

// 点开才用得到，不进首屏包
const PhoneNoticeModal = lazy(() => import('./phone-notice-modal'));
const BindPhoneModal = lazyModal(() =>
  import('./bind-phone-modal').then((m) => m.BindPhoneModal),
);

/** 账户设置里的手机号一栏。绑定后暂不支持更改。 */
export function PhoneSetting({ status }: { status: PhoneVerification }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <div className="flex flex-wrap items-center gap-3">
      <span>{status.phone ?? t('user.phone_unbound')}</span>
      {!status.phone && (
        <Button
          type="link"
          className="h-auto p-0"
          onClick={() => setOpen(true)}
        >
          {t('user.bind_phone')}
        </Button>
      )}
      <BindPhoneModal
        status={status}
        open={open}
        onClose={() => setOpen(false)}
      />
    </div>
  );
}

/** 服务端要求提醒的账户在每个页面顶部看到，绑定之前不能关闭。 */
export function PhoneReminderBanner() {
  const { t } = useTranslation();
  const { user } = useUserInfo();
  const [open, setOpen] = useState(false);
  const [noticeOpen, setNoticeOpen] = useState(false);
  // 打开时的状态：之后刷新读不到或不再提醒，填到一半的表单也不能消失
  const [opened, setOpened] = useState<PhoneVerification | null>(null);
  const status = user?.phoneVerification ?? opened;

  if (!user || !status) {
    return null;
  }
  const days = phoneDeadlineDays(status.deadline);
  const bind = () => {
    setNoticeOpen(false);
    setOpened(status);
    setOpen(true);
  };
  const reminder = () => {
    if (status.suspended) {
      return t('user.phone_reminder_suspended');
    }
    return days
      ? t('user.phone_reminder_deadline', {
          date: dayjs(days.lastDay).format(t('user.phone_notice_short_date')),
        })
      : t('user.phone_reminder');
  };
  return (
    <>
      {shouldRemindPhone(user) && (
        <Alert
          banner
          className="mb-4"
          type={status.suspended ? 'error' : 'warning'}
          title={
            <>
              {reminder()}
              {days && (
                <Button
                  type="link"
                  className="ml-1 h-auto p-0"
                  onClick={() => setNoticeOpen(true)}
                >
                  {t('user.phone_notice_view')}
                </Button>
              )}
            </>
          }
          action={
            <Button size="small" type="primary" onClick={bind}>
              {t('user.bind_phone')}
            </Button>
          }
        />
      )}
      {days && noticeOpen && (
        <Suspense fallback={null}>
          <PhoneNoticeModal
            {...days}
            onClose={() => setNoticeOpen(false)}
            onBind={bind}
          />
        </Suspense>
      )}
      <BindPhoneModal
        status={status}
        open={open}
        onClose={() => setOpen(false)}
      />
    </>
  );
}

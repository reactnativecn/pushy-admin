import { useMutation } from '@tanstack/react-query';
import { Alert, Button, Form, Input, message, Modal } from 'antd';
import { lazy, Suspense, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { bindPhoneSmsCooldownStorageKey } from '@/constants/local-storage';
import { useCaptcha } from '@/pages/auth/use-captcha';
import {
  normalizeCode,
  normalizePhone,
  shouldCooldownAfterError,
} from '@/pages/register.logic';
import { api } from '@/services/api';
import type { PhoneVerification } from '@/types';
import dayjs from '@/utils/dayjs';
import { useLocalStorageCooldown, useUserInfo } from '@/utils/hooks';
import { userKeys } from '@/utils/query-keys';
import { queryClient } from '@/utils/queryClient';
import { phoneDeadlineDays, shouldRemindPhone } from './phone-binding.logic';

// 点开才用得到，不进首屏包
const PhoneNoticeModal = lazy(() => import('./phone-notice-modal'));

interface BindPhoneValues {
  phone: string;
  smsCode: string;
}

/** 绑定手机号的表单。请求失败的提示由请求层弹出服务端文案。 */
export function BindPhoneForm({
  status,
  onBound,
}: {
  status: PhoneVerification;
  onBound: () => void;
}) {
  const { t } = useTranslation();
  const [form] = Form.useForm<BindPhoneValues>();
  const { isCoolingDown, remainingSeconds, startCooldown } =
    useLocalStorageCooldown({
      storageKey: bindPhoneSmsCooldownStorageKey,
      durationMs: 60_000,
    });
  const { passCaptcha, preparing, elements } = useCaptcha({
    config: status.captcha,
    preload: false,
    id: 'bind-phone-captcha',
  });
  const send = useMutation({
    mutationFn: api.sendBindPhoneSmsCode,
    onSuccess: () => {
      startCooldown();
      message.success(t('register.sms_code_sent'));
    },
    onError: (error) => {
      if (shouldCooldownAfterError(error)) {
        startCooldown();
      }
    },
  });
  const bind = useMutation({
    mutationFn: (values: BindPhoneValues) =>
      api.bindPhone({
        phone: normalizePhone(values.phone) ?? '',
        smsCode: values.smsCode,
      }),
    onSuccess: () => {
      message.success(t('user.phone_bound'));
      onBound();
      if (status.suspended) {
        // 暂停期间其他数据都被拒绝了，恢复后全部重新读取
        queryClient.invalidateQueries();
      }
    },
    // 失败时也刷新：可能已在别的标签页绑过，或绑定成功但响应丢了
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: userKeys.info() }),
  });

  // 弹窗打开前的连点靠它挡住；弹窗打开后放开，万一弹窗没出来还能再点
  const opening = useRef(false);
  const sendCode = async () => {
    if (opening.current) {
      return;
    }
    opening.current = true;
    let phone: string;
    let passed: Promise<string | null>;
    try {
      const values = await form.validateFields(['phone']);
      phone = normalizePhone(values.phone) ?? '';
      passed = passCaptcha();
    } catch {
      return;
    } finally {
      opening.current = false;
    }
    const captchaVerifyParam = await passed;
    if (captchaVerifyParam !== null) {
      send.mutate({ phone, captchaVerifyParam });
    }
  };

  return (
    <Form
      form={form}
      layout="vertical"
      onFinish={(values) => bind.mutate(values)}
    >
      <p className="mb-4 text-gray-500 text-sm">{t('user.phone_hint')}</p>
      <Form.Item
        label={t('register.phone_placeholder')}
        name="phone"
        required
        validateTrigger="onBlur"
        rules={[
          {
            validator: (_, value) =>
              normalizePhone(value)
                ? Promise.resolve()
                : Promise.reject(Error(t('register.phone_invalid'))),
          },
        ]}
      >
        <Input
          prefix={<span className="mr-1 text-text-secondary">+86</span>}
          type="tel"
          autoComplete="tel"
        />
      </Form.Item>
      <Form.Item label={t('register.sms_code_placeholder')} required>
        <div className="flex gap-2">
          <Form.Item
            name="smsCode"
            className="min-w-0 flex-1"
            noStyle
            normalize={normalizeCode}
            validateTrigger="onBlur"
            rules={[
              {
                required: true,
                pattern: /^\d{6}$/,
                message: t('register.code_invalid'),
              },
            ]}
          >
            <Input inputMode="numeric" autoComplete="one-time-code" />
          </Form.Item>
          <Button
            className="min-w-32"
            onClick={sendCode}
            loading={preparing || send.isPending}
            disabled={isCoolingDown}
          >
            {isCoolingDown
              ? t('register.code_countdown', { seconds: remainingSeconds })
              : t('register.code_button')}
          </Button>
        </div>
      </Form.Item>
      <Button type="primary" htmlType="submit" loading={bind.isPending} block>
        {t('user.bind_phone')}
      </Button>
      {elements}
    </Form>
  );
}

function BindPhoneModal({
  status,
  open,
  onClose,
}: {
  status: PhoneVerification;
  open: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Modal
      title={t('user.bind_phone')}
      open={open}
      onCancel={onClose}
      footer={null}
      destroyOnHidden
    >
      <BindPhoneForm status={status} onBound={onClose} />
    </Modal>
  );
}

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

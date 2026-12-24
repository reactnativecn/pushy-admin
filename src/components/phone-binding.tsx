import { useMutation } from '@tanstack/react-query';
import { Alert, Button, Form, Input, message, Modal } from 'antd';
import { md5 } from 'hash-wasm';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { bindPhoneSmsCooldownStorageKey } from '@/constants/local-storage';
import { useCaptcha } from '@/pages/auth/use-captcha';
import {
  normalizePhone,
  normalizeSmsCode,
  shouldCooldownAfterError,
} from '@/pages/register.logic';
import { api } from '@/services/api';
import type { PhoneVerification } from '@/types';
import { useLocalStorageCooldown, useUserInfo } from '@/utils/hooks';
import { userKeys } from '@/utils/query-keys';
import { queryClient } from '@/utils/queryClient';
import { useStoredPreference } from '@/utils/stored-preference';
import {
  dismissPhoneReminder,
  phoneReminderDismissal,
  shouldRemindPhone,
} from './phone-binding.logic';

interface BindPhoneValues {
  phone: string;
  smsCode: string;
  currentPassword?: string;
}

/** 绑定或更换手机号的表单。请求失败的提示由请求层弹出服务端文案。 */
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
    mutationFn: async (values: BindPhoneValues) =>
      api.bindPhone({
        phone: normalizePhone(values.phone) ?? '',
        smsCode: values.smsCode,
        ...(values.currentPassword
          ? { pwd: await md5(values.currentPassword) }
          : {}),
      }),
    onSuccess: () => {
      message.success(t('user.phone_bound'));
      onBound();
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
            normalize={normalizeSmsCode}
            validateTrigger="onBlur"
            rules={[
              {
                required: true,
                pattern: /^\d{6}$/,
                message: t('register.sms_code_invalid'),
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
              ? t('register.sms_code_countdown', { seconds: remainingSeconds })
              : t('register.sms_code_button')}
          </Button>
        </div>
      </Form.Item>
      {status.phone && (
        <Form.Item
          label={t('user.current_password')}
          name="currentPassword"
          rules={[
            { required: true, message: t('user.current_password_required') },
          ]}
        >
          <Input.Password autoComplete="current-password" />
        </Form.Item>
      )}
      <Button type="primary" htmlType="submit" loading={bind.isPending} block>
        {t(status.phone ? 'user.change_phone' : 'user.bind_phone')}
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
      title={t(status.phone ? 'user.change_phone' : 'user.bind_phone')}
      open={open}
      onCancel={onClose}
      footer={null}
      destroyOnHidden
    >
      <BindPhoneForm status={status} onBound={onClose} />
    </Modal>
  );
}

/** 账户设置里的手机号一栏。 */
export function PhoneSetting({ status }: { status: PhoneVerification }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <div className="flex flex-wrap items-center gap-3">
      <span>{status.phone ?? t('user.phone_unbound')}</span>
      <Button type="link" className="h-auto p-0" onClick={() => setOpen(true)}>
        {t(status.phone ? 'user.change_phone' : 'user.bind_phone')}
      </Button>
      <BindPhoneModal
        status={status}
        open={open}
        onClose={() => setOpen(false)}
      />
    </div>
  );
}

/** 服务端要求提醒的账户在每个页面顶部看到，关掉后过几天再出现。 */
export function PhoneReminderBanner() {
  const { t } = useTranslation();
  const { user } = useUserInfo();
  const dismissal = useStoredPreference(phoneReminderDismissal);
  const [open, setOpen] = useState(false);
  // 打开时的状态：之后刷新读不到或不再提醒，填到一半的表单也不能消失
  const [opened, setOpened] = useState<PhoneVerification | null>(null);
  const status = user?.phoneVerification ?? opened;

  if (!user || !status) {
    return null;
  }
  return (
    <>
      {shouldRemindPhone(user, dismissal) && (
        <Alert
          banner
          type="info"
          title={t('user.phone_reminder')}
          action={
            <Button
              size="small"
              type="primary"
              onClick={() => {
                setOpened(status);
                setOpen(true);
              }}
            >
              {t('user.bind_phone')}
            </Button>
          }
          closable={{ onClose: () => dismissPhoneReminder(user.id) }}
        />
      )}
      <BindPhoneModal
        status={status}
        open={open}
        onClose={() => setOpen(false)}
      />
    </>
  );
}

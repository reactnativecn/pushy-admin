import { useMutation } from '@tanstack/react-query';
import { Button, Form, Input, message, Modal } from 'antd';
import { useRef } from 'react';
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
import { useLocalStorageCooldown } from '@/utils/hooks';
import { userKeys } from '@/utils/query-keys';
import { queryClient } from '@/utils/queryClient';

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

export function BindPhoneModal({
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

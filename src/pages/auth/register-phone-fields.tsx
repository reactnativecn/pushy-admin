import { useMutation } from '@tanstack/react-query';
import { Button, Form, Input, message } from 'antd';
import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { registerSmsCooldownStorageKey } from '@/constants/local-storage';
import {
  normalizePhone,
  normalizeSmsCode,
  type RegisterFormValues,
  shouldCooldownAfterError,
} from '@/pages/register.logic';
import { api } from '@/services/api';
import { useLocalStorageCooldown } from '@/utils/hooks';

/** 注册表单里的手机号与短信验证码，只在服务端要求验证手机号时渲染。 */
export function RegisterPhoneFields() {
  const { t } = useTranslation();
  const form = Form.useFormInstance<RegisterFormValues>();
  // 只存发送时间，不存手机号
  const { isCoolingDown, remainingSeconds, startCooldown } =
    useLocalStorageCooldown({
      storageKey: registerSmsCooldownStorageKey,
      durationMs: 60_000,
    });
  // 失败提示由请求层弹出服务端文案，这里不再重复
  const { mutateAsync, isPending } = useMutation({
    mutationFn: api.sendRegisterSmsCode,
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

  // 校验是异步的，按钮进入 loading 之前的连点靠它挡住
  const sending = useRef(false);
  const sendCode = async () => {
    if (sending.current) {
      return;
    }
    sending.current = true;
    try {
      const { email, phone } = await form.validateFields(['email', 'phone']);
      await mutateAsync({ email, phone: normalizePhone(phone) ?? '' });
    } catch {
      // 校验错误显示在字段下方，请求错误已经提示过
    }
    sending.current = false;
  };

  // 失焦才校验，所以重新输入时要先去掉上次的错误
  const clearError = (name: 'phone' | 'smsCode') =>
    form.setFields([{ name, errors: [] }]);

  return (
    <>
      <Form.Item
        name="phone"
        extra={t('register.phone_hint')}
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
          placeholder={t('register.phone_placeholder')}
          size="large"
          type="tel"
          autoComplete="tel"
          onChange={() => clearError('phone')}
          required
        />
      </Form.Item>
      <div className="flex gap-2">
        <Form.Item
          name="smsCode"
          className="min-w-0 flex-1"
          normalize={normalizeSmsCode}
          validateTrigger="onBlur"
          rules={[
            { pattern: /^\d{6}$/, message: t('register.sms_code_invalid') },
          ]}
        >
          <Input
            placeholder={t('register.sms_code_placeholder')}
            size="large"
            inputMode="numeric"
            autoComplete="one-time-code"
            onChange={() => clearError('smsCode')}
            required
          />
        </Form.Item>
        <Button
          className="min-w-36"
          size="large"
          onClick={sendCode}
          loading={isPending}
          disabled={isCoolingDown}
        >
          {isCoolingDown
            ? t('register.sms_code_countdown', { seconds: remainingSeconds })
            : t('register.sms_code_button')}
        </Button>
      </div>
    </>
  );
}

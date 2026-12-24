import { useMutation } from '@tanstack/react-query';
import { Button, Form, Input, message, Modal } from 'antd';
import { useEffect, useRef, useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { AGREEMENT_URL } from '@/constants/links';
import { registerSmsCooldownStorageKey } from '@/constants/local-storage';
import {
  normalizePhone,
  normalizeSmsCode,
  type RegisterFormValues,
  shouldCooldownAfterError,
} from '@/pages/register.logic';
import {
  type CaptchaConfig,
  type CaptchaSession,
  createCaptchaSession,
} from '@/services/aliyun-captcha';
import { api } from '@/services/api';
import { useLocalStorageCooldown } from '@/utils/hooks';

const CRESC_URL = 'https://cresc.dev';
const CAPTCHA_ELEMENT_ID = 'register-captcha';
const CAPTCHA_BUTTON_ID = 'register-captcha-button';

/** 注册表单里的手机号与短信验证码，只在服务端要求验证手机号时渲染。 */
export function RegisterPhoneFields({
  captcha,
}: {
  captcha: CaptchaConfig | null;
}) {
  const { t, i18n } = useTranslation();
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

  const session = useRef<CaptchaSession | null>(null);
  const language = i18n.language?.startsWith('en') ? 'en' : 'cn';
  // 脚本一加载就会采集设备信息，所以要等用户同意协议
  const agreed = Form.useWatch('agreed', form) === true;
  useEffect(() => {
    if (!captcha || !agreed) {
      return;
    }
    const current = createCaptchaSession({
      config: captcha,
      language,
      element: `#${CAPTCHA_ELEMENT_ID}`,
      button: `#${CAPTCHA_BUTTON_ID}`,
    });
    session.current = current;
    // 同意后就准备好，点按钮时不用等；失败了点按钮时会重试
    current.prepare().catch(() => {});
    return () => {
      current.dispose();
      session.current = null;
    };
  }, [captcha, language, agreed]);

  const [preparing, setPreparing] = useState(false);
  // 弹窗打开前的连点靠它挡住；弹窗打开后放开，万一弹窗没出来还能再点
  const opening = useRef(false);
  const passCaptcha = async () => {
    const current = session.current;
    try {
      if (!current) {
        throw Error('captcha is not configured');
      }
      setPreparing(true);
      await current.prepare().finally(() => setPreparing(false));
      return await current.verify();
    } catch {
      // 等待时取消了同意或换了语言，不算加载失败
      if (session.current === current) {
        message.error(t('register.captcha_load_failed'));
      }
      return null;
    }
  };
  const sendCode = async () => {
    if (opening.current) {
      return;
    }
    opening.current = true;
    let passed: Promise<string | null>;
    let values: RegisterFormValues;
    try {
      values = await form.validateFields(['email', 'phone']);
      if (!form.getFieldValue('agreed')) {
        setAskingAgreement(true);
        return;
      }
      passed = passCaptcha();
    } catch {
      // 校验错误显示在字段下方
      return;
    } finally {
      opening.current = false;
    }
    const captchaVerifyParam = await passed;
    if (captchaVerifyParam === null) {
      return;
    }
    try {
      await mutateAsync({
        email: values.email,
        phone: normalizePhone(values.phone) ?? '',
        captchaVerifyParam,
      });
    } catch {
      // 请求错误已经提示过
    }
  };

  // 协议勾选框离按钮远，只在它下面报错容易看漏，所以弹窗问；同意后接着发
  const [askingAgreement, setAskingAgreement] = useState(false);
  const resumeSending = useRef(false);
  const acceptAgreement = () => {
    setAskingAgreement(false);
    resumeSending.current = true;
    form.setFieldValue('agreed', true);
    form.setFields([{ name: 'agreed', errors: [] }]);
  };
  const declineAgreement = () => {
    setAskingAgreement(false);
    form.validateFields(['agreed']).catch(() => {});
  };
  // 要等上面的 effect 按新的勾选状态建好验证码会话
  useEffect(() => {
    if (agreed && resumeSending.current) {
      resumeSending.current = false;
      void sendCode();
    }
  });

  // 失焦才校验，所以重新输入时要先去掉上次的错误
  const clearError = (name: 'phone' | 'smsCode') =>
    form.setFields([{ name, errors: [] }]);

  return (
    <>
      <Form.Item
        name="phone"
        className="mb-0!"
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
          prefix={<span className="mr-1 text-text-secondary">+86</span>}
          type="tel"
          autoComplete="tel"
          onChange={() => clearError('phone')}
          required
        />
      </Form.Item>
      {/* 不用 extra：手机号报错时 antd 会让它贴住下一行 */}
      <div className="mb-6 pt-2 text-xs leading-5 text-text-secondary">
        <Trans
          i18nKey="register.phone_hint"
          components={{
            cresc: (
              // biome-ignore lint/a11y/useAnchorContent: 文字由翻译填入
              <a href={CRESC_URL} target="_blank" rel="noopener noreferrer" />
            ),
          }}
        />
      </div>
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
          loading={preparing || isPending}
          disabled={isCoolingDown}
        >
          {isCoolingDown
            ? t('register.sms_code_countdown', { seconds: remainingSeconds })
            : t('register.sms_code_button')}
        </Button>
      </div>
      <Modal
        open={askingAgreement}
        title={t('register.agreement_modal_title')}
        okText={t('register.agreement_modal_ok')}
        onOk={acceptAgreement}
        onCancel={declineAgreement}
        okButtonProps={{ autoFocus: true }}
        closable={false}
        width={400}
        centered
      >
        <Trans
          i18nKey="register.agreement_modal_content"
          components={{
            agreement: (
              // biome-ignore lint/a11y/useAnchorContent: 文字由翻译填入
              <a
                href={AGREEMENT_URL}
                target="_blank"
                rel="noopener noreferrer"
              />
            ),
          }}
        />
      </Modal>
      {/* 验证码 SDK 要求页面上有这两个元素；弹窗由代码打开，按钮不给用户点 */}
      <div id={CAPTCHA_ELEMENT_ID} />
      <div id={CAPTCHA_BUTTON_ID} hidden />
    </>
  );
}

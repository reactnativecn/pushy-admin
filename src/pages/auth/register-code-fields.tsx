import { useMutation } from '@tanstack/react-query';
import { Button, Form, Input, message, Modal } from 'antd';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { AGREEMENT_URL } from '@/constants/links';
import {
  registerEmailCooldownStorageKey,
  registerSmsCooldownStorageKey,
} from '@/constants/local-storage';
import {
  normalizeCode,
  normalizePhone,
  type RegisterFormValues,
  shouldCooldownAfterError,
} from '@/pages/register.logic';
import type { CaptchaConfig } from '@/services/aliyun-captcha';
import { api } from '@/services/api';
import { useLocalStorageCooldown } from '@/utils/hooks';
import { useCaptcha } from './use-captcha';

const CRESC_URL = 'https://cresc.dev';

// 服务端给 10 分钟，这里提前一点作废，免得刚好过期时被拒
const CAPTCHA_PASS_LIFETIME_MS = 9 * 60_000;

type CodeKind = 'email' | 'sms';

/** 发送一种验证码，成功或被限流后倒计时。 */
function useCodeSender<Params>({
  storageKey,
  send,
  sentMessage,
}: {
  storageKey: string;
  send: (params: Params) => Promise<{ captchaPass?: string } | undefined>;
  sentMessage: string;
}) {
  // 只存发送时间，不存邮箱和手机号
  const { isCoolingDown, remainingSeconds, startCooldown } =
    useLocalStorageCooldown({ storageKey, durationMs: 60_000 });
  // 失败提示由请求层弹出服务端文案，这里不再重复
  const { mutate, isPending } = useMutation({
    mutationFn: send,
    onSuccess: () => {
      startCooldown();
      message.success(sentMessage);
    },
    onError: (error) => {
      if (shouldCooldownAfterError(error)) {
        startCooldown();
      }
    },
  });
  return { mutate, isPending, isCoolingDown, remainingSeconds };
}

/**
 * 注册表单里的邮箱、手机号和各自的验证码。手机号只在服务端要求时渲染；
 * 两种验证码共用一次人机验证和协议确认，重发才要再验证。
 */
export function RegisterCodeFields({
  captcha,
  phoneRequired,
}: {
  captcha: CaptchaConfig | null;
  phoneRequired: boolean;
}) {
  const { t } = useTranslation();
  const form = Form.useFormInstance<RegisterFormValues>();
  const email = useCodeSender({
    storageKey: registerEmailCooldownStorageKey,
    send: api.sendRegisterEmailCode,
    sentMessage: t('register.email_code_sent'),
  });
  const sms = useCodeSender({
    storageKey: registerSmsCooldownStorageKey,
    send: api.sendRegisterSmsCode,
    sentMessage: t('register.sms_code_sent'),
  });

  // 脚本一加载就会采集设备信息，所以要等用户同意协议
  const agreed = Form.useWatch('agreed', form) === true;
  const { passCaptcha, preparing, elements } = useCaptcha({
    config: captcha,
    enabled: agreed,
    id: 'register-captcha',
  });
  const [active, setActive] = useState<CodeKind>();
  // 过了人机验证发出一种验证码后，服务端给的凭证，用来发另一种
  const captchaPass = useRef<{
    kind: CodeKind;
    email: string;
    value: string;
    expiresAt: number;
  }>(undefined);
  const takeCaptchaPass = (kind: CodeKind, address: string) => {
    const pass = captchaPass.current;
    if (
      pass?.kind !== kind ||
      pass.email !== address ||
      pass.expiresAt <= Date.now()
    ) {
      return undefined;
    }
    captchaPass.current = undefined;
    return pass.value;
  };
  const keepCaptchaPass = (kind: CodeKind, address: string, value?: string) => {
    if (value) {
      captchaPass.current = {
        kind,
        email: address,
        value,
        expiresAt: Date.now() + CAPTCHA_PASS_LIFETIME_MS,
      };
    }
  };
  // 弹窗打开前的连点靠它挡住；弹窗打开后放开，万一弹窗没出来还能再点
  const opening = useRef(false);
  const sendCode = async (kind: CodeKind) => {
    if (opening.current) {
      return;
    }
    opening.current = true;
    setActive(kind);
    let passed: Promise<string | null | undefined>;
    let values: RegisterFormValues;
    let pass: string | undefined;
    try {
      values = await form.validateFields(
        kind === 'email' ? ['email'] : ['email', 'phone'],
      );
      if (!form.getFieldValue('agreed')) {
        setAskingAgreement(kind);
        return;
      }
      pass = takeCaptchaPass(kind, values.email);
      // 服务端没有配置人机验证时，邮箱验证码不需要它；短信必须有
      passed =
        pass || (kind === 'email' && !captcha)
          ? Promise.resolve(undefined)
          : passCaptcha();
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
    const params = {
      email: values.email,
      ...(pass ? { captchaPass: pass } : { captchaVerifyParam }),
    };
    if (kind === 'email') {
      email.mutate(params, {
        onSuccess: (result) =>
          keepCaptchaPass('sms', values.email, result?.captchaPass),
      });
    } else {
      sms.mutate(
        { ...params, phone: normalizePhone(values.phone) ?? '' },
        {
          onSuccess: (result) =>
            keepCaptchaPass('email', values.email, result?.captchaPass),
        },
      );
    }
  };

  // 协议勾选框离按钮远，只在它下面报错容易看漏，所以弹窗问；同意后接着发
  const [askingAgreement, setAskingAgreement] = useState<CodeKind>();
  const resumeSending = useRef<CodeKind>(undefined);
  const acceptAgreement = () => {
    resumeSending.current = askingAgreement;
    setAskingAgreement(undefined);
    form.setFieldValue('agreed', true);
    form.setFields([{ name: 'agreed', errors: [] }]);
  };
  const declineAgreement = () => {
    setAskingAgreement(undefined);
    form.validateFields(['agreed']).catch(() => {});
  };
  // 要等 useCaptcha 的 effect 按新的勾选状态建好验证码会话
  useEffect(() => {
    const kind = resumeSending.current;
    if (agreed && kind) {
      resumeSending.current = undefined;
      void sendCode(kind);
    }
  });

  // 失焦才校验，所以重新输入时要先去掉上次的错误
  const clearError = (name: 'email' | 'phone') =>
    form.setFields([{ name, errors: [] }]);
  const codeButton = (kind: CodeKind, sender: typeof email | typeof sms) => (
    <Button
      className="min-w-36"
      size="large"
      onClick={() => sendCode(kind)}
      loading={(preparing && active === kind) || sender.isPending}
      // 另一种还在发送时先等它的凭证，否则会多验证一次
      disabled={sender.isCoolingDown || email.isPending || sms.isPending}
    >
      {sender.isCoolingDown
        ? t('register.code_countdown', { seconds: sender.remainingSeconds })
        : t('register.code_button')}
    </Button>
  );

  return (
    <>
      <Form.Item
        name="email"
        label={t('register.email_placeholder')}
        validateTrigger="onBlur"
        rules={[
          {
            required: true,
            type: 'email',
            message: t('register.email_invalid'),
          },
        ]}
      >
        <Input
          size="large"
          type="email"
          autoComplete="email"
          onChange={() => clearError('email')}
          required
        />
      </Form.Item>
      <CodeField
        name="emailCode"
        label={t('register.email_code_placeholder')}
        button={codeButton('email', email)}
      />
      {phoneRequired && (
        <>
          <Form.Item
            name="phone"
            label={t('register.phone_placeholder')}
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
                  // 文字由翻译填入
                  <a
                    href={CRESC_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                  />
                ),
              }}
            />
          </div>
          <CodeField
            name="smsCode"
            label={t('register.sms_code_placeholder')}
            button={codeButton('sms', sms)}
          />
        </>
      )}
      <Modal
        open={askingAgreement !== undefined}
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
              // 文字由翻译填入
              <a
                href={AGREEMENT_URL}
                target="_blank"
                rel="noopener noreferrer"
              />
            ),
          }}
        />
      </Modal>
      {elements}
    </>
  );
}

function CodeField({
  name,
  label,
  button,
}: {
  name: 'emailCode' | 'smsCode';
  label: string;
  button: ReactNode;
}) {
  const { t } = useTranslation();
  const form = Form.useFormInstance<RegisterFormValues>();
  return (
    <Form.Item label={label} htmlFor={name}>
      <div className="flex gap-2">
        {/* noStyle 的错误显示在外层，按钮始终与输入框对齐 */}
        <Form.Item
          name={name}
          noStyle
          normalize={normalizeCode}
          validateTrigger="onBlur"
          rules={[{ pattern: /^\d{6}$/, message: t('register.code_invalid') }]}
        >
          <Input
            className="min-w-0 flex-1"
            size="large"
            inputMode="numeric"
            autoComplete="one-time-code"
            onChange={() => form.setFields([{ name, errors: [] }])}
            required
          />
        </Form.Item>
        {button}
      </div>
    </Form.Item>
  );
}

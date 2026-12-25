import { useQuery } from '@tanstack/react-query';
import { Button, Checkbox, Form, Input } from 'antd';
import { md5 } from 'hash-wasm';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { AGREEMENT_URL } from '@/constants/links';
import { AuthFormShell } from '@/pages/auth/auth-form-shell';
import { RegisterCodeFields } from '@/pages/auth/register-code-fields';
import {
  buildRegisterParams,
  loadRegisterOptions,
  type RegisterFormValues,
} from '@/pages/register.logic';
import { rootRouterPath } from '@/router';
import { api } from '@/services/api';
import { startRegisteredSession } from '@/services/auth';
import { notifyError } from '@/utils/notify-error';
import {
  confirmPasswordRule,
  passwordFormatRule,
} from '@/utils/password-rules';
import { registerKeys } from '@/utils/query-keys';

const Register = () => {
  const { t } = useTranslation();
  const [loading, setLoading] = useState<boolean>(false);

  // 每次进入页面读一次，填写途中不重读，免得字段中途出现或消失
  const { data: options, isPending: optionsPending } = useQuery({
    queryKey: registerKeys.options(),
    queryFn: () => loadRegisterOptions(api.registerOptions),
    networkMode: 'always',
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: 0,
  });
  const phoneRequired = options?.phoneRequired ?? false;

  async function submit(values: RegisterFormValues) {
    setLoading(true);
    try {
      const { token } = await api.register(
        buildRegisterParams(values, await md5(values.pwd), phoneRequired),
      );
      startRegisteredSession(token);
    } catch (error) {
      notifyError(error);
    }
    setLoading(false);
  }

  return (
    <AuthFormShell
      title={t('register.create_button')}
      slogan={t('register.slogan')}
    >
      <Form<RegisterFormValues>
        layout="vertical"
        requiredMark={false}
        onFinish={(values) => submit(values)}
      >
        <Form.Item name="name" label={t('register.username_placeholder')}>
          <Input size="large" autoComplete="nickname" required />
        </Form.Item>
        <RegisterCodeFields
          captcha={options?.captcha ?? null}
          phoneRequired={phoneRequired}
        />
        <Form.Item
          hasFeedback
          name="pwd"
          label={t('register.password_placeholder')}
          validateTrigger="onBlur"
          rules={[passwordFormatRule(t('register.password_rules'))]}
        >
          <Input
            type="password"
            size="large"
            autoComplete="new-password"
            required
          />
        </Form.Item>
        <Form.Item
          hasFeedback
          name="pwd2"
          label={t('register.confirm_password_placeholder')}
          dependencies={['pwd']}
          validateTrigger="onBlur"
          rules={[
            confirmPasswordRule({
              field: 'pwd',
              message: t('register.password_mismatch'),
              allowEmpty: true,
            }),
          ]}
        >
          <Input
            type="password"
            size="large"
            autoComplete="new-password"
            required
          />
        </Form.Item>
        {/* 获取验证码前就要同意协议，所以放在按钮上方 */}
        <Form.Item
          name="agreed"
          valuePropName="checked"
          rules={[
            {
              validator: (_, value) =>
                value
                  ? Promise.resolve()
                  : Promise.reject(Error(t('register.agreement_required'))),
            },
          ]}
        >
          <Checkbox>
            {t('register.agreement_prefix')}{' '}
            <a target="_blank" href={AGREEMENT_URL} rel="noopener noreferrer">
              {t('register.agreement_link')}
            </a>
          </Checkbox>
        </Form.Item>
        <Form.Item className="mb-5!">
          <Button
            type="primary"
            htmlType="submit"
            size="large"
            loading={loading}
            disabled={optionsPending}
            block
          >
            {t('register.create_button')}
          </Button>
        </Form.Item>
        <div className="pb-6 text-center text-sm text-text-secondary">
          {t('register.has_account')}{' '}
          <Link to={rootRouterPath.login}>{t('login.login_button')}</Link>
        </div>
      </Form>
    </AuthFormShell>
  );
};

export const Component = Register;

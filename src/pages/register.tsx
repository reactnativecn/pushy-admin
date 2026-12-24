import { useQuery } from '@tanstack/react-query';
import { Button, Checkbox, Form, Input } from 'antd';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { AGREEMENT_URL } from '@/constants/links';
import { AuthFormShell } from '@/pages/auth/auth-form-shell';
import { RegisterPhoneFields } from '@/pages/auth/register-phone-fields';
import {
  buildRegisterParams,
  loadRegisterOptions,
  type RegisterFormValues,
} from '@/pages/register.logic';
import { rootRouterPath, router } from '@/router';
import { api } from '@/services/api';
import { setUserEmail } from '@/services/auth';
import { notifyError } from '@/utils/notify-error';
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
      await api.register(buildRegisterParams(values, phoneRequired));
      setUserEmail(values.email ?? '');
      router.navigate(rootRouterPath.welcome);
    } catch (error) {
      notifyError(error, t('register.email_exists'));
    }
    setLoading(false);
  }

  return (
    <AuthFormShell slogan={t('register.slogan')}>
      <Form<RegisterFormValues> onFinish={(values) => submit(values)}>
        <Form.Item name="name">
          <Input
            placeholder={t('register.username_placeholder')}
            size="large"
            required
          />
        </Form.Item>
        <Form.Item
          name="email"
          validateTrigger="onBlur"
          rules={
            phoneRequired
              ? [
                  {
                    required: true,
                    type: 'email',
                    message: t('register.email_invalid'),
                  },
                ]
              : undefined
          }
        >
          <Input
            placeholder={t('register.email_placeholder')}
            size="large"
            type="email"
            required
          />
        </Form.Item>
        {phoneRequired && (
          <RegisterPhoneFields captcha={options?.captcha ?? null} />
        )}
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

import { useQuery } from '@tanstack/react-query';
import { Button, Checkbox, Form, Input, Row } from 'antd';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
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
        <Form.Item name="name" hasFeedback>
          <Input
            placeholder={t('register.username_placeholder')}
            size="large"
            required
          />
        </Form.Item>
        <Form.Item
          name="email"
          hasFeedback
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
        <Form.Item>
          <Button
            type="primary"
            htmlType="submit"
            size="large"
            loading={loading}
            disabled={optionsPending}
          >
            {t('register.create_button')}
          </Button>
        </Form.Item>
        <Form.Item>
          <Row justify="space-between">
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
              hasFeedback
              noStyle
            >
              <Checkbox>
                <span>
                  {t('register.agreement_prefix')}{' '}
                  <a
                    target="_blank"
                    href="https://pushy.reactnative.cn/agreement/"
                    rel="noopener noreferrer"
                  >
                    {t('register.agreement_link')}
                  </a>
                </span>
              </Checkbox>
            </Form.Item>
            <span />
            <Link to={rootRouterPath.login}>{t('register.has_account')}</Link>
          </Row>
        </Form.Item>
      </Form>
    </AuthFormShell>
  );
};

export const Component = Register;

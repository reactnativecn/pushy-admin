import { useMutation } from '@tanstack/react-query';
import { Button, Form, Input, message, Result } from 'antd';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '@/services/api';
import { notifyError } from '@/utils/notify-error';

export default function SendEmail() {
  const { t } = useTranslation();
  const [sent, setSent] = useState<boolean>(false);
  const { mutateAsync: sendEmail, isPending } = useMutation({
    mutationFn: (email: string) => api.resetpwdSendMail({ email }),
    onSuccess: () => {
      message.info(t('reset_password.send_success'));
    },
    // 自己给出固定文案，不走全局兜底提示
    meta: { silentError: true },
    onError: (error) => {
      notifyError(error, t('reset_password.send_failed'));
    },
  });

  if (sent) {
    return (
      <Result
        status="success"
        title={t('reset_password.verification_sent')}
        subTitle={t('reset_password.verification_valid')}
      />
    );
  }
  return (
    <Form
      className="max-w-[360px]"
      layout="vertical"
      requiredMark={false}
      onFinish={async (values: { email: string }) => {
        const email = values?.email;
        await sendEmail(email);
        setSent(true);
      }}
    >
      <Form.Item
        name="email"
        label={t('reset_password.email_placeholder')}
        rules={[{ type: 'email', message: t('reset_password.email_invalid') }]}
      >
        <Input type="email" size="large" autoComplete="email" required />
      </Form.Item>
      <Form.Item>
        <Button
          type="primary"
          htmlType="submit"
          size="large"
          loading={isPending}
          block
        >
          {t('reset_password.send_button')}
        </Button>
      </Form.Item>
    </Form>
  );
}

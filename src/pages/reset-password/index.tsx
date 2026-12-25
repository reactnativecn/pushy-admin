import { Steps } from 'antd';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import SendEmail from './components/send-email';
import SetPassword from './components/set-password';
import Success from './components/success';

const body = {
  '0': <SendEmail />,
  '1': <SetPassword />,
  '3': <Success />,
};

const ResetPassword = () => {
  const { t } = useTranslation();
  const { step = '0' } = useParams() as { step?: keyof typeof body };
  return (
    <div className="mx-auto w-full max-w-[560px] py-6 md:py-14">
      <h1 className="m-0 mb-8 font-semibold text-2xl">
        {t('reset_password.title')}
      </h1>
      <Steps
        className="mb-10"
        size="small"
        current={step === '3' ? 2 : Number(step)}
        items={[
          { title: t('reset_password.step_email') },
          { title: t('reset_password.step_password') },
          { title: t('reset_password.step_success') },
        ]}
      />
      {body[step]}
    </div>
  );
};

export const Component = ResetPassword;

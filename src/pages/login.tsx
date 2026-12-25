import { Button, Input } from 'antd';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { AuthFormShell } from '@/pages/auth/auth-form-shell';
import { rootRouterPath } from '@/router';
import { login } from '@/services/auth';

const Login = () => {
  const { t } = useTranslation();
  const [loading, setLoading] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  return (
    <AuthFormShell
      title={t('login.title')}
      alternative={
        <>
          {t('login.no_account')}{' '}
          <Link to={rootRouterPath.register}>{t('login.register')}</Link>
        </>
      }
    >
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setLoading(true);
          await login(email, password);
          setLoading(false);
        }}
      >
        <label className="mb-1.5 block text-sm" htmlFor="login-email">
          {t('login.email_placeholder')}
        </label>
        <Input
          id="login-email"
          size="large"
          type="email"
          autoComplete=""
          value={email}
          onChange={({ target }) => setEmail(target.value)}
          required
        />
        <div className="mt-5 mb-1.5 flex items-baseline justify-between text-sm">
          <label htmlFor="login-password">
            {t('login.password_placeholder')}
          </label>
          <Link
            className="text-text-secondary hover:text-primary"
            to="/reset-password/0"
          >
            {t('login.forgot_password')}
          </Link>
        </div>
        <Input
          id="login-password"
          type="password"
          size="large"
          autoComplete=""
          value={password}
          onChange={({ target }) => setPassword(target.value)}
          required
        />
        <Button
          className="mt-7"
          type="primary"
          htmlType="submit"
          size="large"
          loading={loading}
          block
        >
          {t('login.login_button')}
        </Button>
      </form>
    </AuthFormShell>
  );
};

export const Component = Login;

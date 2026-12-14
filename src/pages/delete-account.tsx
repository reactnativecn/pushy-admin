import { Button, Result } from 'antd';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router-dom';
import { rootRouterPath } from '@/router';
import { api } from '@/services/api';
import dayjs from '@/utils/dayjs';
import { notifyError } from '@/utils/notify-error';
import { userKeys } from '@/utils/query-keys';
import { queryClient } from '@/utils/queryClient';
import { readTokenEmail } from '@/utils/token-email';

// 不在打开页面时自动提交：邮件安全网关会预先访问链接，注销必须由人点击确认。
const DeleteAccount = () => {
  const { t } = useTranslation();
  const { search } = useLocation();
  const token = new URLSearchParams(search).get('code') ?? '';
  const email = readTokenEmail(token);
  const [submitting, setSubmitting] = useState(false);
  const [scheduledAt, setScheduledAt] = useState<string>();

  if (!token) {
    return (
      <Result status="error" title={t('user.delete_account_link_invalid')} />
    );
  }
  if (scheduledAt) {
    return (
      <Result
        status="success"
        title={t('user.delete_account_scheduled')}
        subTitle={t('user.delete_account_scheduled_hint', {
          date: dayjs(scheduledAt).format('YYYY-MM-DD HH:mm'),
        })}
        extra={
          <Link to={rootRouterPath.user} replace>
            <Button>{t('user.go_account')}</Button>
          </Link>
        }
      />
    );
  }

  const confirm = async () => {
    setSubmitting(true);
    try {
      const result = await api.confirmAccountDeletion({ token });
      setScheduledAt(result.deletionScheduledAt);
      queryClient.invalidateQueries({ queryKey: userKeys.info() });
    } catch (error) {
      notifyError(
        error instanceof Error ? error : t('user.delete_account_failed'),
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Result
      status="warning"
      title={t('user.delete_account_confirm_title')}
      subTitle={
        <>
          {email && (
            <p className="font-semibold">
              {t('user.delete_account_target', { email })}
            </p>
          )}
          {t('user.delete_account_warning')}
        </>
      }
      extra={[
        <Link key="cancel" to={rootRouterPath.user} replace>
          <Button disabled={submitting}>
            {t('user.delete_account_cancel')}
          </Button>
        </Link>,
        <Button
          key="confirm"
          type="primary"
          danger
          loading={submitting}
          onClick={confirm}
        >
          {t('user.delete_account_confirm')}
        </Button>,
      ]}
    />
  );
};

export const Component = DeleteAccount;

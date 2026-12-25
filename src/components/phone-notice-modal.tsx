import { Button, Modal } from 'antd';
import { Trans, useTranslation } from 'react-i18next';
import dayjs from '@/utils/dayjs';

/** 绑定手机号的公告正文，日期来自服务端配置的截止时间。 */
export default function PhoneNoticeModal({
  lastDay,
  suspendFrom,
  onClose,
  onBind,
}: {
  lastDay: string;
  suspendFrom: string;
  onClose: () => void;
  onBind: () => void;
}) {
  const { t } = useTranslation();
  const format = (day: string) =>
    dayjs(day).format(t('user.phone_notice_date'));
  return (
    <Modal
      title={
        // 手机上标题会折行，给右上角的关闭按钮留出位置
        <div className="pr-6">
          {t('user.phone_notice_title', { date: format(lastDay) })}
        </div>
      }
      open
      onCancel={onClose}
      footer={
        <Button type="primary" onClick={onBind}>
          {t('user.bind_phone')}
        </Button>
      }
    >
      <div className="flex flex-col gap-3 py-2 leading-relaxed">
        <p className="m-0">
          <Trans
            i18nKey="user.phone_notice_intro"
            values={{ date: format(lastDay) }}
            components={{ b: <strong /> }}
          />
        </p>
        <div>
          <strong>
            {t('user.phone_notice_suspend', { date: format(suspendFrom) })}
          </strong>
          <ul className="m-0 mt-1 list-disc pl-5">
            <li>{t('user.phone_notice_suspend_updates')}</li>
            <li>{t('user.phone_notice_suspend_manage')}</li>
            <li>{t('user.phone_notice_suspend_plan')}</li>
          </ul>
        </div>
        <p className="m-0">{t('user.phone_notice_restore')}</p>
        <div>
          <strong>{t('user.phone_notice_limits')}</strong>
          <ul className="m-0 mt-1 list-disc pl-5">
            <li>{t('user.phone_notice_limit_number')}</li>
            <li>
              <Trans
                i18nKey="user.phone_notice_limit_contact"
                components={{ mail: <a href="mailto:hi@charmlot.com" /> }}
              />
            </li>
          </ul>
        </div>
      </div>
    </Modal>
  );
}

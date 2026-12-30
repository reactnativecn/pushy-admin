import { Tag, Tooltip } from 'antd';
import { useTranslation } from 'react-i18next';

/** 应用名旁的状态标签：平台停用优先于用户自己的暂停，正常时不显示 */
export const AppStatusTag = ({
  app,
  pausedLabel,
}: {
  app?: { status?: string | null; blocked?: boolean };
  pausedLabel: string;
}) => {
  const { t } = useTranslation();
  if (app?.blocked) {
    return (
      <Tooltip title={t('app_status.blocked_hint')}>
        <Tag color="error" className="m-0 shrink-0">
          {t('app_status.blocked')}
        </Tag>
      </Tooltip>
    );
  }
  return app?.status === 'paused' ? (
    <Tag className="m-0 shrink-0">{pausedLabel}</Tag>
  ) : null;
};

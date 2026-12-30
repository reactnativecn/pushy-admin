import { SettingOutlined } from '@ant-design/icons';
import { Button } from 'antd';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { AppStatusTag } from '@/components/app-status-tag';
import { FEATURES } from '@/utils/features';
import { cn } from '@/utils/helper';
import PlatformIcon from './platform-icon';

export interface AppDetailHeaderApp {
  name?: string;
  platform?: 'android' | 'ios' | 'harmony';
  status?: string | null;
}

export function AppDetailHeader({
  activeView,
  app,
  appNameFallback,
  healthDisabled,
  managementDisabled,
  metricsDisabled,
  onHealthClick,
  onManagementClick,
  onMetricsClick,
  onSettingsClick,
  settingsDisabled,
}: {
  activeView: 'management' | 'metrics' | 'health';
  app?: AppDetailHeaderApp;
  appNameFallback?: ReactNode;
  healthDisabled?: boolean;
  managementDisabled?: boolean;
  metricsDisabled?: boolean;
  onHealthClick?: () => void;
  onManagementClick?: () => void;
  onMetricsClick?: () => void;
  onSettingsClick?: () => void;
  settingsDisabled?: boolean;
}) {
  const { t } = useTranslation();
  const fallbackName = appNameFallback ?? t('app_detail_header.select_app');

  return (
    <div className="mb-4">
      <div className="flex min-h-9 items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <PlatformIcon
            platform={app?.platform}
            className="shrink-0 text-xl!"
          />
          <h1 className="m-0 truncate font-semibold text-text text-xl">
            {app?.name || fallbackName}
          </h1>
          <AppStatusTag app={app} pausedLabel={t('app_detail_header.paused')} />
        </div>
        {onSettingsClick && (
          <Button
            className="shrink-0"
            icon={<SettingOutlined />}
            disabled={settingsDisabled}
            onClick={onSettingsClick}
          >
            {t('app_detail_header.app_settings')}
          </Button>
        )}
      </div>

      <div
        className="mt-3 flex gap-6 border-border-secondary border-b"
        role="tablist"
      >
        <AppDetailTab
          active={activeView === 'management'}
          disabled={managementDisabled}
          label={t('app_detail_header.tab_releases')}
          onClick={onManagementClick}
        />
        <AppDetailTab
          active={activeView === 'metrics'}
          disabled={metricsDisabled}
          label={t('app_detail_header.tab_metrics')}
          onClick={onMetricsClick}
        />
        {FEATURES.versionHealth && (
          <AppDetailTab
            active={activeView === 'health'}
            disabled={healthDisabled}
            label={t('app_detail_header.tab_health')}
            onClick={onHealthClick}
          />
        )}
      </div>
    </div>
  );
}

function AppDetailTab({
  active,
  disabled,
  label,
  onClick,
}: {
  active: boolean;
  disabled?: boolean;
  label: string;
  onClick?: () => void;
}) {
  return (
    <button
      aria-selected={active}
      className={cn(
        '-mb-px h-10 min-w-0 truncate border-0 border-b-2 bg-transparent px-0.5 text-sm transition-colors',
        active ? 'border-primary font-medium' : 'border-transparent',
        disabled
          ? 'cursor-not-allowed text-slate-300'
          : cn(
              'cursor-pointer hover:text-text',
              active ? 'text-text' : 'text-text-secondary',
            ),
      )}
      disabled={disabled}
      onClick={onClick}
      role="tab"
      type="button"
    >
      {label}
    </button>
  );
}

import { useQuery } from '@tanstack/react-query';
import { Card, DatePicker, Spin } from 'antd';
import type { Dayjs } from 'dayjs';
import dayjs from 'dayjs';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AppDetailHeader } from '@/components/app-detail-header';
import { AppDrawerLayout } from '@/components/app-drawer';
import { AsyncLine } from '@/components/lazy-chart';
import { useAppSettingsModal } from '@/components/use-app-settings-modal';
import { RANGE_PRESET_LABEL_KEY } from '@/constants/i18n-keys';
import { appViewPath, rootRouterPath, router } from '@/router';
import { api } from '@/services/api';
import { rememberRecentApp } from '@/utils/app-preferences';
import { buildTimeSeriesLineConfig, getRangePresets } from '@/utils/charts';
import { useWorkspacePermissions } from '@/utils/hooks';
import { metricsKeys } from '@/utils/query-keys';
import { useSelectedAppFromUrl } from '@/utils/selected-app';
import { useThemeMode } from '@/utils/theme-mode';
import { VersionHealthErrors } from './version-health-errors';
import { VersionHealthTable } from './version-health-table';
import { buildVersionHealth, type EventType } from './version-health.logic';

const { RangePicker } = DatePicker;

export const Component = () => {
  const { t } = useTranslation();
  const { isDark } = useThemeMode();
  const [dateRange, setDateRange] = useState<[Dayjs, Dayjs]>(() => [
    dayjs().subtract(7, 'day'),
    dayjs(),
  ]);
  const { contextHolder, openAppSettings } = useAppSettingsModal();
  const { canManageApp } = useWorkspacePermissions();

  const {
    selectableApps,
    isLoadingApps,
    selectedAppKey,
    selectedApp,
    selectApp,
  } = useSelectedAppFromUrl();

  const { data, isLoading } = useQuery({
    queryKey: metricsKeys.appEvents(
      selectedAppKey,
      dateRange[0].toISOString(),
      dateRange[1].toISOString(),
    ),
    queryFn: () =>
      api.getAppEventsMetrics({
        appKey: selectedAppKey!,
        start: dateRange[0].toISOString(),
        end: dateRange[1].toISOString(),
      }),
    enabled: !!selectedAppKey,
  });

  const eventTypeLabels = useMemo<Record<EventType, string>>(
    () => ({
      download_success: t('version_health.download_success'),
      download_fail: t('version_health.download_fail'),
      patch_fail: t('version_health.patch_fail'),
      rollback: t('version_health.rollback'),
      mark_success: t('version_health.mark_success'),
    }),
    [t],
  );

  const { rows, trendData } = useMemo(
    () => buildVersionHealth(data, eventTypeLabels),
    [data, eventTypeLabels],
  );

  // 事件类型只有五条线，tooltip 不合并、图例不做默认筛选
  const lineConfig = buildTimeSeriesLineConfig({
    data: trendData,
    isDark,
    height: 360,
    sharedTooltip: false,
  });

  return (
    <AppDrawerLayout
      apps={selectableApps}
      currentAppKey={selectedAppKey}
      isLoading={isLoadingApps}
      onSelect={selectApp}
      onSettings={canManageApp ? openAppSettings : undefined}
    >
      {contextHolder}
      <AppDetailHeader
        activeView="health"
        app={selectedApp}
        appNameFallback={selectedAppKey || t('version_health.select_app')}
        managementDisabled={!selectedApp}
        onManagementClick={() => {
          if (!selectedApp) {
            return;
          }
          rememberRecentApp(selectedApp.id);
          router.navigate(rootRouterPath.versions(String(selectedApp.id)));
        }}
        onMetricsClick={() => {
          router.navigate(
            appViewPath(rootRouterPath.realtimeMetrics, selectedAppKey),
          );
        }}
        onSettingsClick={
          selectedApp && canManageApp
            ? () => openAppSettings(selectedApp)
            : undefined
        }
      />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="w-full xl:w-auto xl:min-w-[22rem]">
          <RangePicker
            showTime
            value={dateRange}
            onChange={(dates) => {
              if (dates?.[0] && dates[1]) {
                setDateRange([dates[0], dates[1]]);
              }
            }}
            style={{ width: '100%' }}
            presets={getRangePresets(t, RANGE_PRESET_LABEL_KEY.version_health)}
          />
        </div>
        <div className="text-text-tertiary text-xs">
          {t('version_health.window_hint')} ·{' '}
          {t('version_health.sdk_requirement_title')}
        </div>
      </div>

      <Spin spinning={isLoading}>
        {!selectedAppKey ? (
          <div className="h-40 flex items-center justify-center text-gray-400">
            {t('version_health.please_select_app')}
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            <VersionHealthTable
              key={selectedAppKey}
              appKey={selectedAppKey}
              appId={selectedApp?.id}
              start={dateRange[0].toISOString()}
              end={dateRange[1].toISOString()}
              rows={rows}
              eventTypeLabels={eventTypeLabels}
            />
            <Card title={t('version_health.trend_title')} size="small">
              {trendData.length > 0 ? (
                <AsyncLine {...lineConfig} />
              ) : (
                <div className="h-60 flex items-center justify-center text-gray-400">
                  {t('version_health.no_data')}
                </div>
              )}
            </Card>
            <VersionHealthErrors
              key={`${selectedApp?.id}:${dateRange[0].valueOf()}:${dateRange[1].valueOf()}`}
              appId={selectedApp?.id}
              start={dateRange[0].toISOString()}
              end={dateRange[1].toISOString()}
            />
          </div>
        )}
      </Spin>
    </AppDrawerLayout>
  );
};

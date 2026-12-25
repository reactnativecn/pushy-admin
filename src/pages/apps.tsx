import { PlusOutlined, RightOutlined, SearchOutlined } from '@ant-design/icons';
import { Button, Empty, Input, Spin, Tag } from 'antd';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { AppDrawerLayout } from '@/components/app-drawer';
import { openCreateAppModal } from '@/components/open-create-app-modal';
import { PageHeader } from '@/components/page-container';
import PlatformIcon, { PLATFORM_LABELS } from '@/components/platform-icon';
import { Stat, StatGroup } from '@/components/stat-group';
import { useAppSettingsModal } from '@/components/use-app-settings-modal';
import { rootRouterPath } from '@/router';
import { rememberRecentApp } from '@/utils/app-preferences';
import { type AppDrawerItem, useAppWorkspaceList } from '@/utils/app-workspace';
import { filterAppsByQuery } from '@/utils/helper';
import { useWorkspacePermissions } from '@/utils/hooks';
import { openManageApp } from '@/utils/open-manage-app';

type AppItem = AppDrawerItem;

const formatAppKey = (
  appKey: string | null | undefined,
  t: (key: string) => string,
) => {
  if (!appKey) {
    return t('apps.key_pending');
  }
  if (appKey.length <= 16) {
    return appKey;
  }
  return `${appKey.slice(0, 8)}...${appKey.slice(-6)}`;
};

export const Component = () => {
  const { t } = useTranslation();
  const { apps, isLoading } = useAppWorkspaceList();
  const { contextHolder, openAppSettings } = useAppSettingsModal();
  const { canManageApp } = useWorkspacePermissions();
  const [query, setQuery] = useState('');
  const filteredApps = filterAppsByQuery(apps, query);

  const pausedCount = apps.filter((app) => app.status === 'paused').length;
  const totalChecks = apps.reduce((sum, app) => {
    return sum + (app.checkCount ?? 0);
  }, 0);

  const createApp = () => {
    void openCreateAppModal({
      onCreated: openManageApp,
    });
  };

  const content = (
    <div className="min-w-0">
      <PageHeader
        title={t('apps.title')}
        description={t('apps.description')}
        extra={
          <>
            <Input
              allowClear
              className="w-full sm:w-64"
              prefix={<SearchOutlined />}
              placeholder={t('apps.search_placeholder')}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
            {canManageApp && (
              <Button
                type="primary"
                icon={<PlusOutlined />}
                onClick={createApp}
              >
                {t('apps.create_app')}
              </Button>
            )}
          </>
        }
      />

      <StatGroup className="mb-4 grid-cols-2 max-sm:[&>:last-child]:col-span-2 sm:grid-cols-3">
        <Stat
          label={t('apps.total_apps')}
          value={apps.length.toLocaleString()}
        />
        <Stat
          label={t('apps.paused_apps')}
          value={pausedCount.toLocaleString()}
        />
        <Stat
          label={t('apps.total_checks')}
          value={totalChecks.toLocaleString()}
        />
      </StatGroup>

      <Spin spinning={isLoading}>
        <div className="overflow-hidden rounded-xl border border-border-secondary bg-container">
          {filteredApps.length > 0 ? (
            <div className="divide-y divide-border-secondary">
              {filteredApps.map((app) => (
                <AppRow app={app} key={app.id} />
              ))}
            </div>
          ) : (
            <Empty
              className="m-0! py-16"
              description={
                query ? t('apps.no_search_results') : t('apps.no_apps')
              }
            >
              {!query && canManageApp && (
                <Button
                  type="primary"
                  icon={<PlusOutlined />}
                  onClick={createApp}
                >
                  {t('apps.create_first')}
                </Button>
              )}
            </Empty>
          )}
        </div>
      </Spin>
    </div>
  );

  return (
    <AppDrawerLayout
      apps={apps}
      isLoading={isLoading}
      onSelect={(app) => openManageApp(app.id)}
      onSettings={canManageApp ? openAppSettings : undefined}
    >
      {contextHolder}
      {content}
    </AppDrawerLayout>
  );
};

function AppRow({ app }: { app: AppItem }) {
  const { t } = useTranslation();
  const isPaused = app.status === 'paused';

  return (
    <Link
      className="flex items-center gap-4 px-4 py-3 text-text no-underline transition-colors hover:bg-slate-50 hover:text-text"
      to={rootRouterPath.versions(String(app.id))}
      onClick={() => rememberRecentApp(app.id)}
    >
      <PlatformIcon platform={app.platform} className="shrink-0 text-xl!" />
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-center gap-2">
          <span className="truncate font-medium">{app.name}</span>
          {isPaused && <Tag className="m-0 shrink-0">{t('apps.paused')}</Tag>}
        </div>
        <div className="mt-0.5 text-text-tertiary text-xs">
          {PLATFORM_LABELS[app.platform]}
        </div>
      </div>
      <div className="hidden w-52 shrink-0 lg:block">
        <div className="text-text-tertiary text-xs">App Key</div>
        <div
          className="mt-0.5 truncate font-mono text-text-secondary text-xs"
          title={app.appKey || undefined}
        >
          {formatAppKey(app.appKey, t)}
        </div>
      </div>
      <div className="w-24 shrink-0 text-right">
        <div className="text-text-tertiary text-xs">{t('apps.checks')}</div>
        <div className="mt-0.5 tabular-nums">
          {(app.checkCount ?? 0).toLocaleString()}
        </div>
      </div>
      <RightOutlined className="shrink-0 text-text-tertiary text-xs!" />
    </Link>
  );
}

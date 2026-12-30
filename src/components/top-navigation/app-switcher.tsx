import {
  AppstoreOutlined,
  DownOutlined,
  EyeInvisibleOutlined,
  EyeOutlined,
  PlusOutlined,
  PushpinFilled,
  PushpinOutlined,
  SearchOutlined,
  SettingOutlined,
} from '@ant-design/icons';
import { Button, Drawer, Empty, Input, Popover, Tag } from 'antd';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router-dom';
import { AppStatusTag } from '@/components/app-status-tag';
import { rootRouterPath, router } from '@/router';
import {
  getRecentAppIds,
  rememberRecentApp,
  togglePinnedApp,
  usePinnedAppIds,
} from '@/utils/app-preferences';
import { type AppDrawerItem, useAppWorkspaceList } from '@/utils/app-workspace';
import { cn } from '@/utils/helper';
import { useWorkspacePermissions } from '@/utils/hooks';
import { openCreateAppModal } from '../open-create-app-modal';
import PlatformIcon, { PLATFORM_LABELS } from '../platform-icon';
import { useAppSettingsModal } from '../use-app-settings-modal';
import { useManageAppDrawerPlacement } from './use-app-drawer-placement';

type AppItem = AppDrawerItem;

export function AppSwitcher({ compact }: { compact: boolean }) {
  const { t } = useTranslation();
  const { apps } = useAppWorkspaceList();
  const { contextHolder, openAppSettings } = useAppSettingsModal();
  const { canManageApp } = useWorkspacePermissions();
  const { pathname, search } = useLocation();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [recentAppIds, setRecentAppIds] = useState(() => getRecentAppIds());
  const [appDrawerPlacement, setAppDrawerPlacementState] =
    useManageAppDrawerPlacement();
  const currentAppId = getCurrentAppId(pathname);
  const currentAppKey = getCurrentAppKey(pathname, search);
  const appMap = new Map<number, AppItem>();
  const appKeyMap = new Map<string, AppItem>();
  for (const app of apps) {
    if (app.id) {
      appMap.set(app.id, app);
    }
    if (app.appKey) {
      appKeyMap.set(app.appKey, app);
    }
  }

  let currentApp: AppItem | undefined;
  if (currentAppId) {
    currentApp = appMap.get(currentAppId);
  } else if (currentAppKey) {
    currentApp = appKeyMap.get(currentAppKey);
  }
  const activeAppId = currentApp?.id ?? currentAppId;
  const recentApps = recentAppIds
    .map((appId) => appMap.get(appId))
    .filter((app): app is AppItem => !!app);
  const normalizedQuery = query.trim().toLowerCase();
  const filteredApps = apps.filter((app) => {
    if (!normalizedQuery) {
      return true;
    }
    return [app.name, app.appKey, app.platform]
      .filter(Boolean)
      .some((value) => value?.toLowerCase().includes(normalizedQuery));
  });

  useEffect(() => {
    if (activeAppId) {
      setRecentAppIds(rememberRecentApp(activeAppId));
    }
  }, [activeAppId]);

  useEffect(() => {
    if (!open) {
      setQuery('');
    }
  }, [open]);

  const navigateToApp = (appId: number) => {
    setRecentAppIds(rememberRecentApp(appId));
    setOpen(false);
    router.navigate(rootRouterPath.versions(String(appId)));
  };

  const openSettings = (app: AppItem) => {
    setOpen(false);
    openAppSettings(app);
  };

  const createApp = () => {
    setOpen(false);
    void openCreateAppModal({
      onCreated: (id) => {
        setRecentAppIds(rememberRecentApp(id));
        return router.navigate(rootRouterPath.versions(String(id)));
      },
    });
  };

  const isAppDrawerVisible = appDrawerPlacement !== 'hidden';
  const canOpenAppList = compact || !isAppDrawerVisible;
  const toggleAppDrawer = () => {
    const nextPlacement = isAppDrawerVisible ? 'hidden' : 'left';
    setAppDrawerPlacementState(nextPlacement);
  };

  useEffect(() => {
    if (!canOpenAppList && open) {
      setOpen(false);
    }
  }, [canOpenAppList, open]);

  const triggerLabel = currentApp?.name ?? t('nav.select_app');
  const content = (
    <AppSwitcherContent
      currentAppId={activeAppId}
      filteredApps={filteredApps}
      isAppDrawerVisible={isAppDrawerVisible}
      isSheet={compact}
      onCreateApp={canManageApp ? createApp : undefined}
      onNavigateToApp={navigateToApp}
      onSettings={canManageApp ? openSettings : undefined}
      onToggleAppDrawer={toggleAppDrawer}
      query={query}
      recentApps={recentApps}
      setQuery={setQuery}
      totalAppCount={apps.length}
    />
  );
  const trigger = (
    <button
      className={cn(
        'flex h-9 min-w-0 cursor-pointer items-center rounded-lg border border-border-secondary bg-transparent px-3 text-left transition-colors hover:bg-slate-50',
        compact ? 'max-w-[150px] flex-1 px-2' : 'w-56',
      )}
      onClick={compact ? () => setOpen(true) : undefined}
      aria-expanded={canOpenAppList ? open : undefined}
      type="button"
    >
      <span className="flex min-w-0 flex-1 items-center gap-2">
        {currentApp ? (
          <PlatformIcon platform={currentApp.platform} className="shrink-0" />
        ) : (
          <AppstoreOutlined className="shrink-0" />
        )}
        <span className="flex min-w-0 flex-1 items-center gap-2 text-left">
          <span className="truncate">{triggerLabel}</span>
          <AppStatusTag app={currentApp} pausedLabel={t('nav.paused')} />
        </span>
        {canOpenAppList && (
          <DownOutlined className="ml-auto shrink-0 text-xs" />
        )}
      </span>
    </button>
  );

  if (compact) {
    return (
      <>
        {contextHolder}
        {trigger}
        <Drawer
          height="72vh"
          onClose={() => setOpen(false)}
          open={open}
          placement="bottom"
          title={t('nav.select_app')}
          styles={{ body: { padding: 0 } }}
        >
          {content}
        </Drawer>
      </>
    );
  }

  if (!canOpenAppList) {
    return null;
  }

  return (
    <>
      {contextHolder}
      <Popover
        arrow={false}
        content={content}
        mouseEnterDelay={0.08}
        mouseLeaveDelay={0.18}
        open={open}
        onOpenChange={setOpen}
        placement="bottomLeft"
        trigger={['hover', 'click']}
      >
        {trigger}
      </Popover>
    </>
  );
}

interface AppSwitcherContentProps {
  currentAppId: number | null;
  filteredApps: AppItem[];
  isAppDrawerVisible: boolean;
  isSheet?: boolean;
  onCreateApp?: () => void;
  onNavigateToApp: (appId: number) => void;
  onSettings?: (app: AppItem) => void;
  onToggleAppDrawer: () => void;
  query: string;
  recentApps: AppItem[];
  setQuery: (query: string) => void;
  totalAppCount: number;
}

function AppSwitcherContent({
  currentAppId,
  filteredApps,
  isAppDrawerVisible,
  isSheet = false,
  onCreateApp,
  onNavigateToApp,
  onSettings,
  onToggleAppDrawer,
  query,
  recentApps,
  setQuery,
  totalAppCount,
}: AppSwitcherContentProps) {
  const { t } = useTranslation();
  const hasSearch = query.trim().length > 0;
  const pinnedAppIds = usePinnedAppIds();

  return (
    <div className={isSheet ? 'w-full' : 'w-[min(460px,calc(100vw-32px))]'}>
      <div className="border-gray-100 border-b p-3">
        <Input
          allowClear
          autoFocus
          prefix={<SearchOutlined />}
          placeholder={t('nav.search_apps')}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        {recentApps.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-[11px] text-gray-500">
              {t('nav.recent_access')}
            </span>
            {recentApps.map((app) => (
              <button
                className={cn(
                  'inline-flex max-w-[180px] cursor-pointer items-center gap-1.5 rounded-full border border-gray-200 bg-gray-50 px-2 py-1 text-gray-600 text-xs transition-colors hover:border-blue-300 hover:bg-blue-50 hover:text-primary',
                  app.id === currentAppId
                    ? 'border-blue-200 bg-blue-50 text-primary'
                    : undefined,
                )}
                key={app.id}
                onClick={() => onNavigateToApp(app.id)}
                type="button"
              >
                <PlatformIcon platform={app.platform} className="text-xs!" />
                <span className="truncate">{app.name}</span>
                {(app.blocked || app.status === 'paused') && (
                  <span className="shrink-0 text-[10px] text-gray-400">
                    {t(app.blocked ? 'app_status.blocked' : 'nav.paused')}
                  </span>
                )}
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="px-2 py-2">
        <div className="px-2 pb-1 font-medium text-gray-500 text-xs">
          {hasSearch
            ? t('nav.search_results', {
                filtered: filteredApps.length,
                total: totalAppCount,
              })
            : t('nav.all_apps', { total: totalAppCount })}
        </div>
        <div
          className={cn(
            'overflow-y-auto',
            isSheet ? 'max-h-[calc(72vh-230px)]' : 'max-h-[360px]',
          )}
        >
          {filteredApps.length > 0 ? (
            filteredApps.map((app) => (
              <AppRow
                app={app}
                isActive={app.id === currentAppId}
                isPinned={pinnedAppIds.includes(app.id)}
                key={app.id}
                onSelect={onNavigateToApp}
                onSettings={onSettings}
              />
            ))
          ) : (
            <Empty
              className="my-8"
              description={
                hasSearch ? t('nav.no_matching_apps') : t('nav.no_apps')
              }
              image={Empty.PRESENTED_IMAGE_SIMPLE}
            />
          )}
        </div>
      </div>
      <div className="flex items-center justify-between gap-2 border-gray-100 border-t p-2">
        {isSheet ? (
          <span />
        ) : (
          <Button
            icon={
              isAppDrawerVisible ? <EyeInvisibleOutlined /> : <EyeOutlined />
            }
            onClick={onToggleAppDrawer}
          >
            {isAppDrawerVisible ? t('nav.hide_sidebar') : t('nav.show_sidebar')}
          </Button>
        )}
        {onCreateApp && (
          <Button type="primary" icon={<PlusOutlined />} onClick={onCreateApp}>
            {t('nav.add_app')}
          </Button>
        )}
      </div>
    </div>
  );
}

function AppRow({
  app,
  isActive,
  isPinned,
  onSelect,
  onSettings,
}: {
  app: AppItem;
  isActive: boolean;
  isPinned: boolean;
  onSelect: (appId: number) => void;
  onSettings?: (app: AppItem) => void;
}) {
  const { t } = useTranslation();
  const appKeyLabel = formatAppKey(app.appKey);

  return (
    <div
      className={cn(
        'group flex w-full cursor-pointer items-center rounded-lg transition-colors hover:bg-gray-50',
        isActive ? 'bg-blue-50' : undefined,
      )}
    >
      <button
        className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 border-0 bg-transparent px-3 py-3 text-left"
        onClick={() => onSelect(app.id)}
        type="button"
      >
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gray-100">
          <PlatformIcon platform={app.platform} className="text-lg!" />
        </span>
        <span className="flex min-w-0 flex-1 items-center gap-3">
          <span className="min-w-0 flex-1">
            <span className="flex min-w-0 items-center gap-2">
              <span className="truncate font-medium">{app.name}</span>
              <AppStatusTag app={app} pausedLabel={t('nav.paused')} />
            </span>
            <span className="mt-0.5 flex min-w-0 items-center gap-2 text-gray-500 text-xs">
              <span>{PLATFORM_LABELS[app.platform]}</span>
              {appKeyLabel && (
                <span
                  className="truncate font-mono"
                  title={app.appKey || undefined}
                >
                  AppKey: {appKeyLabel}
                </span>
              )}
            </span>
          </span>
          <span className="w-20 shrink-0 text-right">
            <span className="block font-semibold text-slate-800 text-sm tabular-nums">
              {(app.checkCount ?? 0).toLocaleString()}
            </span>
            <span className="block text-[10px] text-gray-500">
              {t('nav.checks')}
            </span>
          </span>
        </span>
        <span className="flex w-12 shrink-0 justify-end">
          {isActive && (
            <Tag color="blue" className="m-0 shrink-0">
              {t('nav.current')}
            </Tag>
          )}
        </span>
      </button>
      <button
        aria-label={t(isPinned ? 'nav.unpin_app' : 'nav.pin_app')}
        aria-pressed={isPinned}
        className={cn(
          'flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-md border-0 bg-transparent p-0 transition-colors last:mr-2 hover:bg-container hover:text-primary',
          isPinned ? 'text-primary' : 'text-slate-400',
        )}
        onClick={() => togglePinnedApp(app.id)}
        title={t(isPinned ? 'nav.unpin_app' : 'nav.pin_app')}
        type="button"
      >
        {isPinned ? (
          <PushpinFilled className="text-base" />
        ) : (
          <PushpinOutlined className="text-base" />
        )}
      </button>
      {onSettings && (
        <button
          aria-label={t('nav.open_app_settings', { name: app.name })}
          className="mr-2 flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-md border-0 bg-transparent text-slate-400 transition-colors hover:bg-container hover:text-primary"
          onClick={() => onSettings(app)}
          title={t('nav.app_settings')}
          type="button"
        >
          <SettingOutlined className="text-base" />
        </button>
      )}
    </div>
  );
}

function formatAppKey(appKey?: string | null) {
  if (!appKey) {
    return null;
  }
  if (appKey.length <= 14) {
    return appKey;
  }
  return `${appKey.slice(0, 6)}...${appKey.slice(-4)}`;
}

function getCurrentAppId(pathname: string) {
  const match = pathname.match(/^\/apps\/(\d+)/);
  return match ? Number(match[1]) : null;
}

function getCurrentAppKey(pathname: string, search: string) {
  if (pathname !== rootRouterPath.realtimeMetrics) {
    return null;
  }
  return new URLSearchParams(search).get('appKey');
}

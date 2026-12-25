import {
  EllipsisOutlined,
  LeftOutlined,
  PushpinFilled,
  PushpinOutlined,
  RightOutlined,
  SearchOutlined,
  SettingOutlined,
} from '@ant-design/icons';
import { Button, Dropdown, Empty, Input, type MenuProps, Tag } from 'antd';
import type { ReactNode } from 'react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  manageAppDrawerCollapsedPreference,
  type ManageAppDrawerPlacement,
  manageAppDrawerPlacementPreference,
  movePinnedApp,
  togglePinnedApp,
  usePinnedAppIds,
} from '@/utils/app-preferences';
import type { AppDrawerItem } from '@/utils/app-workspace';
import { cn, filterAppsByQuery } from '@/utils/helper';
import { useIsMobile } from '@/utils/responsive';
import { useStoredPreference } from '@/utils/stored-preference';
import PlatformIcon from './platform-icon';

function AppDrawer({
  apps,
  collapsed,
  currentAppId,
  currentAppKey,
  isLoading,
  onCollapsedChange,
  onPlacementChange,
  onSelect,
  onSettings,
  placement,
}: {
  apps: AppDrawerItem[];
  collapsed: boolean;
  currentAppId?: number;
  currentAppKey?: string;
  isLoading?: boolean;
  onCollapsedChange: (collapsed: boolean) => void;
  onPlacementChange: (placement: ManageAppDrawerPlacement) => void;
  onSelect: (app: AppDrawerItem) => void;
  onSettings?: (app: AppDrawerItem) => void;
  placement: Exclude<ManageAppDrawerPlacement, 'hidden'>;
}) {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const filteredApps = filterAppsByQuery(apps, query);
  const pinnedAppIds = usePinnedAppIds();
  const [draggingAppId, setDraggingAppId] = useState<number | null>(null);

  const ToggleIcon = collapsed
    ? placement === 'right'
      ? LeftOutlined
      : RightOutlined
    : placement === 'right'
      ? RightOutlined
      : LeftOutlined;

  const isActive = (app: AppDrawerItem) => {
    if (currentAppKey && app.appKey) {
      return app.appKey === currentAppKey;
    }
    return app.id === currentAppId;
  };

  const placementItems: MenuProps['items'] = [
    { key: 'left', label: t('app_drawer.placement_left') },
    { key: 'right', label: t('app_drawer.placement_right') },
    { key: 'hidden', label: t('app_drawer.placement_hide') },
  ];
  const toggleLabel = collapsed
    ? t('app_drawer.expand')
    : t('app_drawer.collapse');
  const toggleButton = (
    <Button
      aria-label={toggleLabel}
      icon={<ToggleIcon />}
      onClick={() => onCollapsedChange(!collapsed)}
      size="small"
      title={toggleLabel}
      type="text"
    />
  );

  return (
    <div
      className={cn(
        // sticky 从滚动容器的内边距内侧算起，那 24px 已经是间距，不用再加 top
        'sticky top-0 h-[calc(100dvh-105px)]',
        collapsed ? 'w-11' : 'w-[240px]',
      )}
    >
      <div className="flex h-full flex-col">
        {collapsed ? (
          <div className="mb-2 flex h-9 items-center justify-center">
            {toggleButton}
          </div>
        ) : (
          <>
            <div className="flex h-9 items-center gap-1 pl-3">
              <span className="font-medium text-sm">
                {t('app_drawer.app_list')}
              </span>
              <span
                className="flex-1 pl-1 text-text-tertiary text-xs tabular-nums"
                title={t('app_drawer.apps_count', { count: apps.length })}
              >
                {apps.length}
              </span>
              <Dropdown
                menu={{
                  items: placementItems,
                  selectable: true,
                  selectedKeys: [placement],
                  onClick: ({ key }) =>
                    onPlacementChange(key as ManageAppDrawerPlacement),
                }}
                trigger={['click']}
              >
                <Button
                  aria-label={t('app_drawer.placement')}
                  icon={<EllipsisOutlined />}
                  size="small"
                  title={t('app_drawer.placement')}
                  type="text"
                />
              </Dropdown>
              {toggleButton}
            </div>
            <div className="py-3">
              <Input
                allowClear
                prefix={<SearchOutlined className="text-text-tertiary" />}
                placeholder={t('app_drawer.search_apps')}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
            </div>
          </>
        )}

        <div className="min-h-0 flex-1 overflow-y-auto">
          {collapsed ? (
            <div className="space-y-1">
              {apps.map((app) => (
                <AppIconButton
                  app={app}
                  isActive={isActive(app)}
                  key={app.id}
                  onSelect={onSelect}
                />
              ))}
            </div>
          ) : filteredApps.length > 0 ? (
            <ul
              className="m-0 list-none space-y-0.5 p-0"
              // 行之间的空隙也要接受放置，否则松手时会有回弹动画
              onDragOver={(event) => {
                if (draggingAppId !== null) {
                  event.preventDefault();
                }
              }}
              onDrop={(event) => event.preventDefault()}
            >
              {filteredApps.map((app) => (
                <AppDrawerRow
                  app={app}
                  isActive={isActive(app)}
                  isDragging={draggingAppId === app.id}
                  isPinned={pinnedAppIds.includes(app.id)}
                  key={app.id}
                  onDragEnd={() => setDraggingAppId(null)}
                  onDragEnter={() => {
                    if (draggingAppId !== null) {
                      movePinnedApp(draggingAppId, app.id);
                    }
                  }}
                  onDragStart={() => setDraggingAppId(app.id)}
                  onSelect={onSelect}
                  onSettings={onSettings}
                />
              ))}
            </ul>
          ) : (
            !isLoading && (
              <Empty
                className="my-8"
                description={t('app_drawer.no_matching_apps')}
                image={Empty.PRESENTED_IMAGE_SIMPLE}
              />
            )
          )}
        </div>
      </div>
    </div>
  );
}

export function AppDrawerLayout({
  apps,
  children,
  className,
  contentClassName = 'min-w-0 flex-1',
  currentAppId,
  currentAppKey,
  isLoading,
  onSelect,
  onSettings,
}: {
  apps: AppDrawerItem[];
  children: ReactNode;
  className?: string;
  contentClassName?: string;
  currentAppId?: number;
  currentAppKey?: string;
  isLoading?: boolean;
  onSelect: (app: AppDrawerItem) => void;
  onSettings?: (app: AppDrawerItem) => void;
}) {
  const isMobile = useIsMobile();
  const appDrawerPlacement = useStoredPreference(
    manageAppDrawerPlacementPreference,
  );
  const isAppDrawerCollapsed = useStoredPreference(
    manageAppDrawerCollapsedPreference,
  );

  const content = <div className={contentClassName}>{children}</div>;

  if (isMobile || appDrawerPlacement === 'hidden') {
    return className ? <div className={className}>{content}</div> : content;
  }

  const appDrawer = (
    <AppDrawer
      apps={apps}
      collapsed={isAppDrawerCollapsed}
      currentAppId={currentAppId}
      currentAppKey={currentAppKey}
      isLoading={isLoading}
      onCollapsedChange={manageAppDrawerCollapsedPreference.set}
      onPlacementChange={manageAppDrawerPlacementPreference.set}
      onSelect={onSelect}
      onSettings={onSettings}
      placement={appDrawerPlacement}
    />
  );

  const appDrawerWidth = isAppDrawerCollapsed ? '44px' : '240px';

  const grid = (
    <div
      className="grid items-start gap-6"
      style={{
        gridTemplateColumns:
          appDrawerPlacement === 'left'
            ? `${appDrawerWidth} minmax(0, 1fr)`
            : `minmax(0, 1fr) ${appDrawerWidth}`,
      }}
    >
      {appDrawerPlacement === 'left' && appDrawer}
      {content}
      {appDrawerPlacement === 'right' && appDrawer}
    </div>
  );

  return className ? <div className={className}>{grid}</div> : grid;
}

function AppIconButton({
  app,
  isActive,
  onSelect,
}: {
  app: AppDrawerItem;
  isActive: boolean;
  onSelect: (app: AppDrawerItem) => void;
}) {
  const { t } = useTranslation();
  return (
    <button
      className={cn(
        'flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-lg border transition-colors',
        isActive
          ? 'border-border-secondary bg-container'
          : 'border-transparent bg-transparent hover:bg-slate-100',
      )}
      onClick={() => onSelect(app)}
      title={`${app.name} · ${formatCheckCount(app, t)}`}
      type="button"
    >
      <PlatformIcon platform={app.platform} />
    </button>
  );
}

function AppDrawerRow({
  app,
  isActive,
  isDragging,
  isPinned,
  onDragEnd,
  onDragEnter,
  onDragStart,
  onSelect,
  onSettings,
}: {
  app: AppDrawerItem;
  isActive: boolean;
  isDragging: boolean;
  isPinned: boolean;
  onDragEnd: () => void;
  onDragEnter: () => void;
  onDragStart: () => void;
  onSelect: (app: AppDrawerItem) => void;
  onSettings?: (app: AppDrawerItem) => void;
}) {
  const { t } = useTranslation();
  return (
    <li
      aria-current={isActive ? 'page' : undefined}
      className={cn(
        'group relative flex w-full cursor-pointer items-center rounded-lg border text-left transition-colors',
        isActive
          ? 'border-border-secondary bg-container'
          : 'border-transparent bg-transparent hover:bg-slate-100',
        isDragging ? 'opacity-50' : undefined,
      )}
      draggable={isPinned}
      onDragEnd={onDragEnd}
      onDragEnter={onDragEnter}
      onDragStart={(event) => {
        event.dataTransfer.effectAllowed = 'move';
        // Firefox 不设置数据就不会开始拖拽
        event.dataTransfer.setData('text/plain', app.name);
        onDragStart();
      }}
      title={isPinned ? t('app_drawer.drag_to_sort') : undefined}
    >
      <button
        className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 border-0 bg-transparent py-2 pr-2 pl-3 text-left text-inherit"
        onClick={() => onSelect(app)}
        type="button"
      >
        <PlatformIcon platform={app.platform} className="shrink-0 text-base!" />
        <span className="min-w-0 flex-1">
          <span className="flex min-w-0 items-center gap-1.5">
            <span
              className={cn(
                'truncate text-sm',
                isActive ? 'font-medium text-text' : 'text-text-secondary',
              )}
            >
              {app.name}
            </span>
            {app.status === 'paused' && (
              <Tag className="m-0 shrink-0">{t('app_drawer.paused')}</Tag>
            )}
          </span>
          <span className="block truncate text-text-tertiary text-xs tabular-nums">
            {formatCheckCount(app, t)}
          </span>
        </span>
      </button>
      {/* 未置顶时宽度为 0，不挤占应用名称，悬停或键盘聚焦时才展开 */}
      <button
        aria-label={t(isPinned ? 'app_drawer.unpin_app' : 'app_drawer.pin_app')}
        aria-pressed={isPinned}
        className={cn(
          'flex h-8 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-md border-0 bg-transparent p-0 transition-all last:mr-2 hover:bg-container/80 hover:text-primary focus-visible:w-7 focus-visible:opacity-100',
          isPinned
            ? 'w-7 text-primary'
            : 'w-0 text-slate-400 opacity-0 group-hover:w-7 group-hover:opacity-100',
        )}
        onClick={() => togglePinnedApp(app.id)}
        title={t(isPinned ? 'app_drawer.unpin_app' : 'app_drawer.pin_app')}
        type="button"
      >
        {isPinned ? <PushpinFilled /> : <PushpinOutlined />}
      </button>
      {onSettings && (
        <button
          aria-label={t('app_drawer.open_app_settings', { name: app.name })}
          className={cn(
            'flex h-8 w-0 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-md border-0 bg-transparent p-0 text-slate-400 opacity-0 transition-all hover:bg-container/80 hover:text-primary focus-visible:mr-2 focus-visible:w-8 focus-visible:opacity-100 group-hover:mr-2 group-hover:w-8 group-hover:opacity-100',
            isActive ? 'hover:bg-slate-100' : undefined,
          )}
          onClick={() => onSettings(app)}
          title={t('app_drawer.app_settings')}
          type="button"
        >
          <SettingOutlined />
        </button>
      )}
    </li>
  );
}

function formatCheckCount(
  app: AppDrawerItem,
  t: (key: string, options?: Record<string, unknown>) => string,
) {
  return t('app_drawer.check_count', { count: app.checkCount ?? 0 });
}

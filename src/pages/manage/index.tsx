import { DownOutlined, SearchOutlined } from '@ant-design/icons';
import {
  Checkbox,
  Dropdown,
  Input,
  type MenuProps,
  Segmented,
  Tabs,
} from 'antd';
import { type Dispatch, type SetStateAction, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import './manage.css';

import { AppDetailHeader } from '@/components/app-detail-header';
import { AppDrawerLayout } from '@/components/app-drawer';
import { useAppSettingsModal } from '@/components/use-app-settings-modal';
import { appViewPath, rootRouterPath, router } from '@/router';
import type { Package } from '@/types';
import { useAppWorkspaceList } from '@/utils/app-workspace';
import { useApp, useWorkspacePermissions } from '@/utils/hooks';
import { openManageApp } from '@/utils/open-manage-app';
import { useIsMobile } from '@/utils/responsive';
import PackageList from './components/package-list';
import VersionTable from './components/version-table';
import { ManageProvider, useManageContext } from './hooks/useManageContext';

type PackageFilter = 'all' | 'unused';

function toggleAllVisiblePackages(
  checked: boolean,
  packageIds: number[],
  setSelectedPackageIds: Dispatch<SetStateAction<number[]>>,
) {
  setSelectedPackageIds((prev) => {
    if (checked) {
      return [...new Set([...prev, ...packageIds])];
    }
    return prev.filter((id) => !packageIds.includes(id));
  });
}

const PackageFilterControl = ({
  filter,
  setFilter,
  dataSource,
  selectedPackageIds,
  setSelectedPackageIds,
}: {
  filter: PackageFilter;
  setFilter: (filter: PackageFilter) => void;
  dataSource: Package[];
  selectedPackageIds: number[];
  setSelectedPackageIds: Dispatch<SetStateAction<number[]>>;
}) => {
  const { t } = useTranslation();
  const filterLabel =
    filter === 'all' ? t('manage.filter_all') : t('manage.filter_unused');
  const items: MenuProps['items'] = [
    {
      key: 'all',
      label: t('manage.filter_all'),
      onClick: () => setFilter('all'),
    },
    {
      key: 'unused',
      label: t('manage.filter_unused'),
      onClick: () => setFilter('unused'),
    },
  ];
  const packageIds = dataSource.map((item) => item.id);
  const selectedPackageIdSet = new Set(selectedPackageIds);
  const selectedVisibleCount = packageIds.filter((id) =>
    selectedPackageIdSet.has(id),
  ).length;
  const allVisibleSelected =
    packageIds.length > 0 && selectedVisibleCount === packageIds.length;

  return (
    <span className="inline-flex items-center gap-1.5">
      <Checkbox
        aria-label={t('manage.select_visible_packages', {
          filter: filterLabel,
        })}
        checked={allVisibleSelected}
        disabled={packageIds.length === 0}
        indeterminate={selectedVisibleCount > 0 && !allVisibleSelected}
        onChange={({ target }) => {
          toggleAllVisiblePackages(
            target.checked,
            packageIds,
            setSelectedPackageIds,
          );
        }}
      />
      <Dropdown menu={{ items }} trigger={['hover']}>
        <button
          className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-md border-0 bg-transparent px-1.5 text-text-secondary text-xs transition-colors hover:bg-slate-100 hover:text-text"
          type="button"
        >
          <span>{filterLabel}</span>
          <DownOutlined className="text-[10px]" />
        </button>
      </Dropdown>
    </span>
  );
};

const ManageDashBoard = () => {
  const { t } = useTranslation();
  const isMobile = useIsMobile();
  const { packages, unusedPackages, packagesLoading, bindingsLoading } =
    useManageContext();
  const [packageFilter, setPackageFilter] = useState<PackageFilter>('all');
  const [packageSearch, setPackageSearch] = useState('');
  const [mobileTab, setMobileTab] = useState('versions');
  const [selectedAllPackageIds, setSelectedAllPackageIds] = useState<number[]>(
    [],
  );
  const [selectedUnusedPackageIds, setSelectedUnusedPackageIds] = useState<
    number[]
  >([]);
  const changePackageFilter = (nextFilter: PackageFilter) => {
    setPackageFilter(nextFilter);
    if (nextFilter === 'unused') {
      setSelectedUnusedPackageIds([]);
    } else {
      setSelectedAllPackageIds([]);
    }
  };
  const isUnusedPackageFilter = packageFilter === 'unused';
  const allPackageDataSource = isUnusedPackageFilter
    ? unusedPackages
    : packages;
  const normalizedPackageSearch = packageSearch.trim().toLowerCase();
  const packageDataSource = useMemo(
    () =>
      normalizedPackageSearch
        ? allPackageDataSource.filter(
            (item) =>
              item.name.toLowerCase().includes(normalizedPackageSearch) ||
              item.note?.toLowerCase().includes(normalizedPackageSearch),
          )
        : allPackageDataSource,
    [allPackageDataSource, normalizedPackageSearch],
  );
  const selectedPackageIds = isUnusedPackageFilter
    ? selectedUnusedPackageIds
    : selectedAllPackageIds;
  const setSelectedPackageIds = isUnusedPackageFilter
    ? setSelectedUnusedPackageIds
    : setSelectedAllPackageIds;
  const packageList = (
    <>
      <div className="flex items-center px-4 pt-3 pb-1">
        <PackageFilterControl
          filter={packageFilter}
          setFilter={changePackageFilter}
          dataSource={packageDataSource}
          selectedPackageIds={selectedPackageIds}
          setSelectedPackageIds={setSelectedPackageIds}
        />
      </div>
      <PackageList
        key={packageFilter}
        dataSource={packageDataSource}
        loading={packagesLoading || (isUnusedPackageFilter && bindingsLoading)}
        selectedPackageIds={selectedPackageIds}
        setSelectedPackageIds={setSelectedPackageIds}
      />
    </>
  );

  const packageSearchInput = (
    <Input
      allowClear
      prefix={<SearchOutlined className="text-text-tertiary" />}
      placeholder={t('common.search')}
      value={packageSearch}
      onChange={({ target }) => setPackageSearch(target.value)}
      className="min-w-0 flex-1"
    />
  );

  if (isMobile) {
    return (
      <Tabs
        activeKey={mobileTab}
        // 上方的应用级标签已经是下划线样式，这里换成分段控件，避免两排标签叠在一起
        renderTabBar={() => (
          <Segmented
            block
            className="mb-3"
            onChange={setMobileTab}
            options={[
              { value: 'versions', label: t('manage.tab_versions') },
              { value: 'packages', label: t('manage.tab_packages') },
            ]}
            value={mobileTab}
          />
        )}
        items={[
          {
            key: 'versions',
            label: t('manage.tab_versions'),
            children: (
              <div className="overflow-hidden rounded-xl border border-border-secondary bg-container">
                <VersionTable />
              </div>
            ),
          },
          {
            key: 'packages',
            label: t('manage.tab_packages'),
            children: (
              <div className="overflow-hidden rounded-xl border border-border-secondary bg-container pb-2">
                <div className="flex border-border-secondary border-b p-3">
                  {packageSearchInput}
                </div>
                {packageList}
              </div>
            ),
          },
        ]}
      />
    );
  }

  return (
    // 原生包和热更包是同一件事的两端，放进一个面板，用细线分栏
    <div className="flex overflow-hidden rounded-xl border border-border-secondary bg-container">
      <aside className="w-[248px] shrink-0 border-border-secondary border-r pb-2">
        <div className="flex h-14 items-center gap-3 border-border-secondary border-b px-4">
          <h2 className="m-0 shrink-0 font-medium text-sm">
            {t('manage.tab_packages')}
          </h2>
          {packageSearchInput}
        </div>
        {packageList}
      </aside>
      <div className="min-w-0 flex-1">
        <VersionTable />
      </div>
    </div>
  );
};

const Manage = () => {
  const { t } = useTranslation();
  const params = useParams<{ id?: string }>();
  const id = Number(params.id!);
  const { app } = useApp(id);
  const { apps: appList, isLoading: isAppListLoading } = useAppWorkspaceList();
  const { contextHolder, openAppSettings } = useAppSettingsModal();
  const { canManageApp } = useWorkspacePermissions();
  const realtimeMetricsPath = app?.appKey
    ? appViewPath(rootRouterPath.realtimeMetrics, app.appKey)
    : undefined;
  const versionHealthPath = app?.appKey
    ? appViewPath(rootRouterPath.versionHealth, app.appKey)
    : undefined;
  const content = (
    <ManageProvider appId={id} app={app}>
      {contextHolder}
      <AppDetailHeader
        activeView="management"
        app={app}
        appNameFallback={t('manage.loading_app')}
        metricsDisabled={!realtimeMetricsPath}
        onMetricsClick={() => {
          if (realtimeMetricsPath) {
            router.navigate(realtimeMetricsPath);
          }
        }}
        healthDisabled={!versionHealthPath}
        onHealthClick={() => {
          if (versionHealthPath) {
            router.navigate(versionHealthPath);
          }
        }}
        onSettingsClick={
          app && canManageApp ? () => openAppSettings(app) : undefined
        }
      />
      <ManageDashBoard />
    </ManageProvider>
  );

  return (
    <AppDrawerLayout
      apps={appList ?? []}
      currentAppId={id}
      isLoading={isAppListLoading}
      onSelect={(selectedApp) => openManageApp(selectedApp.id)}
      onSettings={canManageApp ? openAppSettings : undefined}
    >
      {content}
    </AppDrawerLayout>
  );
};
export const Component = Manage;

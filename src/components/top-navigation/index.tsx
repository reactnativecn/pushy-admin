import {
  ApiOutlined,
  AppstoreOutlined,
  DashboardOutlined,
  FileTextOutlined,
  KeyOutlined,
  LineChartOutlined,
  MenuOutlined,
  SettingOutlined,
  TeamOutlined,
  ThunderboltOutlined,
  UserOutlined,
} from '@ant-design/icons';
import { Badge, Drawer, Menu, Tag, Tooltip } from 'antd';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router-dom';
import { rootRouterPath } from '@/router';
import { canWriteAdmin, isReadonlyAdmin } from '@/utils/admin-role';
import { useCustomBaseUrl } from '@/utils/endpoint';
import { cn } from '@/utils/helper';
import { useUserInfo } from '@/utils/hooks';
import { type ThemeMode, useThemeMode } from '@/utils/theme-mode';
import { ReactComponent as LogoH } from '../../assets/logo-h.svg';
import { DailyCheckQuotaUserTrigger } from '../daily-check-quota';
import { lazyModal } from '../lazy-modal';
import { AppSwitcher } from './app-switcher';
import {
  changeLanguage,
  getCurrentLanguage,
  getExternalItems,
  getLanguageMenuItem,
  getSelectedKeys,
  getThemeMenuItem,
  type MenuItems,
  NavControls,
} from './nav-items';
import { useManageAppDrawerPlacement } from './use-app-drawer-placement';
import { WorkspaceSwitcher } from './workspace-switcher';

const SwitchEndpointModal = lazyModal(() =>
  import('../switch-endpoint-modal').then((m) => m.SwitchEndpointModal),
);

/** 只读管理员只能看授权账号的数据，全站数据的页面不出现在菜单里。 */
const READONLY_ADMIN_MENU_KEYS = new Set([
  'admin-users',
  'admin-apps',
  'admin-endpoint',
]);

interface TopNavigationProps {
  isMobile: boolean;
  showAuthenticatedChrome: boolean;
}

export default function TopNavigation({
  isMobile,
  showAuthenticatedChrome,
}: TopNavigationProps) {
  const { t, i18n } = useTranslation();
  const { user } = useUserInfo();
  const { pathname } = useLocation();
  const { mode: themeMode, setMode: setThemeMode } = useThemeMode();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [endpointModalOpen, setEndpointModalOpen] = useState(false);
  const [appDrawerPlacement] = useManageAppDrawerPlacement();
  const customBaseUrl = useCustomBaseUrl();
  const selectedKeys = getSelectedKeys(pathname);
  const readonlyAdmin = isReadonlyAdmin(user);
  const readonlyAdminTag =
    showAuthenticatedChrome && readonlyAdmin ? (
      <Tooltip title={t('nav.readonly_admin_hint')}>
        <Tag color="orange" className="shrink-0" style={{ marginInlineEnd: 0 }}>
          {t('nav.readonly_admin')}
        </Tag>
      </Tooltip>
    ) : null;
  const shouldShowAppsTopTab =
    showAuthenticatedChrome &&
    user &&
    !isMobile &&
    appDrawerPlacement !== 'hidden';

  const currentLanguage = getCurrentLanguage(
    i18n.resolvedLanguage ?? i18n.language,
  );
  const externalItems = getExternalItems(t, currentLanguage);

  const authenticatedItems: MenuItems =
    showAuthenticatedChrome && user
      ? [
          ...(shouldShowAppsTopTab
            ? [
                {
                  key: 'apps',
                  icon: <AppstoreOutlined />,
                  label: (
                    <Link to={rootRouterPath.apps}>
                      {t('nav.applications')}
                    </Link>
                  ),
                },
              ]
            : []),
          ...(canWriteAdmin(user)
            ? [
                {
                  key: 'admin-service-status',
                  icon: <DashboardOutlined />,
                  label: (
                    <Link to={rootRouterPath.adminServiceStatus}>
                      {t('nav.service_status')}
                    </Link>
                  ),
                },
              ]
            : []),
          {
            key: 'audit-logs',
            icon: <FileTextOutlined />,
            label: (
              <Link to={rootRouterPath.auditLogs}>{t('nav.audit_logs')}</Link>
            ),
          },
          {
            key: 'realtime-metrics',
            icon: <LineChartOutlined />,
            label: (
              <Link to={rootRouterPath.realtimeMetrics}>
                {t('nav.realtime_metrics')}
              </Link>
            ),
          },
          {
            key: 'automation',
            icon: <ThunderboltOutlined />,
            label: t('nav.automation'),
            children: [
              {
                key: 'api-tokens',
                icon: <KeyOutlined />,
                label: (
                  <Link to={rootRouterPath.apiTokens}>
                    {t('nav.api_tokens')}
                  </Link>
                ),
              },
              {
                key: 'mcp-connections',
                icon: <ApiOutlined />,
                label: (
                  <Link to={rootRouterPath.mcpConnections}>
                    {t('nav.mcp_connections')}
                  </Link>
                ),
              },
            ],
          },
          ...(readonlyAdmin
            ? []
            : [
                {
                  key: 'members',
                  icon: <TeamOutlined />,
                  label: (
                    <Link to={rootRouterPath.members}>{t('nav.members')}</Link>
                  ),
                },
              ]),
          ...(user.admin
            ? [
                {
                  key: 'admin',
                  icon: <SettingOutlined />,
                  label: customBaseUrl ? (
                    <span className="inline-flex items-center gap-1.5">
                      {t('nav.admin')}
                      <Badge dot color="#108ee9" />
                    </span>
                  ) : (
                    t('nav.admin')
                  ),
                  children: [
                    {
                      key: 'admin-config',
                      label: (
                        <Link to={rootRouterPath.adminConfig}>
                          {t('nav.dynamic_config')}
                        </Link>
                      ),
                    },
                    {
                      key: 'admin-users',
                      label: (
                        <Link to={rootRouterPath.adminUsers}>
                          {t('nav.user_management')}
                        </Link>
                      ),
                    },
                    {
                      key: 'admin-email-domains',
                      label: (
                        <Link to={rootRouterPath.adminEmailDomains}>
                          {t('nav.email_domains')}
                        </Link>
                      ),
                    },
                    {
                      key: 'admin-apps',
                      label: (
                        <Link to={rootRouterPath.adminApps}>
                          {t('nav.app_management')}
                        </Link>
                      ),
                    },
                    {
                      key: 'admin-cli-traces',
                      label: (
                        <Link to={rootRouterPath.adminCliTraces}>
                          {t('nav.cli_traces')}
                        </Link>
                      ),
                    },
                    {
                      key: 'admin-deletion-records',
                      label: (
                        <Link to={rootRouterPath.adminDeletionRecords}>
                          {t('nav.deletion_records')}
                        </Link>
                      ),
                    },
                    {
                      key: 'admin-custom-orders',
                      label: (
                        <Link to={rootRouterPath.adminCustomOrders}>
                          {t('nav.custom_orders')}
                        </Link>
                      ),
                    },
                    {
                      key: 'admin-metrics',
                      label: (
                        <Link to={rootRouterPath.adminMetrics}>
                          {t('nav.global_metrics')}
                        </Link>
                      ),
                    },
                    {
                      key: 'admin-endpoint',
                      label: (
                        <span className="flex items-center justify-between gap-2">
                          <span>{t('nav.switch_endpoint')}</span>
                          {customBaseUrl && (
                            <Tag
                              color="processing"
                              className="font-mono text-xs"
                              style={{ marginInlineEnd: 0 }}
                            >
                              {customBaseUrl}
                            </Tag>
                          )}
                        </span>
                      ),
                    },
                  ].filter(
                    ({ key }) =>
                      !readonlyAdmin || READONLY_ADMIN_MENU_KEYS.has(key),
                  ),
                },
              ]
            : []),
        ]
      : [];

  // 桌面端横排只留文字，图标留给手机上的竖排菜单
  const desktopItems = [...authenticatedItems, ...externalItems].map(
    (item) => item && { ...item, icon: undefined },
  ) as MenuItems;

  const mobileItems: MenuItems = [
    getThemeMenuItem(t, themeMode),
    getLanguageMenuItem(t, currentLanguage),
    { type: 'divider' as const },
    ...authenticatedItems,
    ...(authenticatedItems.length ? [{ type: 'divider' as const }] : []),
    ...externalItems,
    ...(showAuthenticatedChrome && user
      ? [
          { type: 'divider' as const },
          {
            key: 'user',
            icon: <UserOutlined />,
            label: (
              <Link to={rootRouterPath.user}>{t('nav.account_settings')}</Link>
            ),
          },
        ]
      : []),
  ];

  return (
    <div className="flex min-h-14 w-full min-w-0 items-center gap-1.5 md:gap-3">
      <Link
        to={rootRouterPath.home}
        className="flex shrink-0 items-center no-underline"
      >
        <LogoH className="h-7 w-auto max-w-[88px] sm:max-w-[130px] md:max-w-[150px]" />
      </Link>
      {showAuthenticatedChrome && user && <AppSwitcher compact={isMobile} />}
      {showAuthenticatedChrome && user && (
        <WorkspaceSwitcher compact={isMobile} />
      )}
      {isMobile ? (
        <div className="ml-auto flex shrink-0 items-center gap-1.5">
          {readonlyAdminTag}
          {showAuthenticatedChrome && user && (
            <Link
              to={rootRouterPath.user}
              className="shrink-0 rounded-lg px-0.5 no-underline"
            >
              <DailyCheckQuotaUserTrigger compact userName={user.name} />
            </Link>
          )}
          <button
            aria-label={t('nav.open_menu')}
            className={cn(
              'flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border-0 bg-transparent text-text transition-colors hover:bg-slate-100',
              showAuthenticatedChrome && user ? undefined : 'ml-auto',
            )}
            onClick={() => setMobileMenuOpen(true)}
            type="button"
          >
            <MenuOutlined className="text-base" />
          </button>
          <MobileMenuSheet
            items={mobileItems}
            onClose={() => setMobileMenuOpen(false)}
            open={mobileMenuOpen}
            selectedKeys={[
              ...selectedKeys,
              `language:${currentLanguage}`,
              `theme:${themeMode}`,
            ]}
            onLanguageChange={(language) => {
              changeLanguage(language);
            }}
            onThemeChange={setThemeMode}
            onOpenEndpointModal={() => setEndpointModalOpen(true)}
          />
        </div>
      ) : (
        <>
          <Menu
            className="min-w-0 flex-1 border-b-0!"
            mode="horizontal"
            selectedKeys={selectedKeys}
            items={desktopItems}
            onClick={({ key }) => {
              if (key === 'admin-endpoint') {
                setEndpointModalOpen(true);
              }
            }}
            style={{ height: 34, lineHeight: '34px' }}
          />
          {readonlyAdminTag}
          <NavControls />
          {showAuthenticatedChrome && user && (
            <Link
              to={rootRouterPath.user}
              className="flex h-12 w-40 items-center rounded-lg px-2 text-slate-700 no-underline transition-colors hover:bg-slate-50"
            >
              <DailyCheckQuotaUserTrigger
                showPlanDetails
                userName={user.name}
              />
            </Link>
          )}
        </>
      )}
      <SwitchEndpointModal
        open={endpointModalOpen}
        onClose={() => setEndpointModalOpen(false)}
      />
    </div>
  );
}

function MobileMenuSheet({
  items,
  onClose,
  onLanguageChange,
  onThemeChange,
  onOpenEndpointModal,
  open,
  selectedKeys,
}: {
  items: MenuItems;
  onClose: () => void;
  onLanguageChange: (language: string) => void;
  onThemeChange: (mode: ThemeMode) => void;
  onOpenEndpointModal: () => void;
  open: boolean;
  selectedKeys: string[];
}) {
  const { t } = useTranslation();
  return (
    <Drawer
      height="68vh"
      onClose={onClose}
      open={open}
      placement="bottom"
      title={t('nav.menu')}
      styles={{ body: { padding: 8 } }}
    >
      <Menu
        className="border-e-0!"
        items={items}
        mode="inline"
        onClick={({ key }) => {
          const keyText = String(key);
          if (keyText === 'admin-endpoint') {
            onOpenEndpointModal();
          }
          if (keyText.startsWith('language:')) {
            onLanguageChange(keyText.replace('language:', ''));
          }
          if (keyText.startsWith('theme:')) {
            onThemeChange(keyText.replace('theme:', '') as ThemeMode);
          }
          onClose();
        }}
        selectedKeys={selectedKeys}
      />
    </Drawer>
  );
}

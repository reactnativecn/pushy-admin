import { createHashRouter, redirect } from 'react-router-dom';
import { AdminRoute, MembersRoute } from './components/admin-route';
import { ErrorBoundary } from './components/error-boundary';
import MainLayout from './components/main-layout';
import { hasSession } from './services/session';
import { FEATURES } from './utils/features';
import {
  getUnauthenticatedRedirect,
  resolveLoginRedirect,
} from './utils/safe-redirect';

export const rootRouterPath = {
  home: '/',
  apps: '/apps',
  user: '/user',
  versions: (id: string) => `/apps/${id}`,
  resetPassword: (step: string) => `/reset-password/${step}`,
  activate: '/activate',
  changeEmail: '/change-email',
  revertEmail: '/revert-email',
  deleteAccount: '/delete-account',
  inactivated: '/inactivated',
  login: '/login',
  register: '/register',
  auditLogs: '/audit-logs',
  realtimeMetrics: '/realtime-metrics',
  versionHealth: '/version-health',
  adminConfig: '/admin-config',
  adminUsers: '/admin-users',
  adminEmailDomains: '/admin-email-domains',
  adminApps: '/admin-apps',
  adminCliTraces: '/admin-cli-traces',
  adminDeletionRecords: '/admin-deletion-records',
  adminMetrics: '/admin-metrics',
  adminServiceStatus: '/admin-service-status',
  adminCustomOrders: '/admin-custom-orders',
  apiTokens: '/api-tokens',
  mcpConnections: '/mcp-connections',
  members: '/members',
};

// 指标/健康度页都靠 ?appKey 定位应用，跳转时统一在这里拼，别各页自己 encode。
export const appViewPath = (path: string, appKey?: string | null) =>
  appKey ? `${path}?${new URLSearchParams({ appKey })}` : path;

const needAuthLoader = ({ request }: { request: Request }) => {
  if (!hasSession()) {
    const { pathname, search } = new URL(request.url);
    const target = getUnauthenticatedRedirect(pathname, search);
    return target ? redirect(target) : null;
  }
  return null;
};

const publicOnlyLoader = ({ request }: { request: Request }) => {
  if (!hasSession()) {
    return null;
  }

  const { search } = new URL(request.url);
  const loginFrom = new URLSearchParams(search).get('loginFrom');
  return redirect(resolveLoginRedirect(loginFrom));
};

export const router = createHashRouter([
  {
    path: '/',
    element: <MainLayout />,
    errorElement: <ErrorBoundary />,
    children: [
      {
        index: true,
        loader: needAuthLoader,
        lazy: () => import('./pages/home'),
      },
      {
        path: 'apps',
        loader: needAuthLoader,
        lazy: () => import('./pages/apps'),
      },
      {
        // 改版前打开的控制台注册完仍会跳到这里
        path: 'welcome',
        loader: () => redirect(rootRouterPath.inactivated),
      },
      {
        path: 'reset-password/:step',
        lazy: () => import('./pages/reset-password'),
      },
      {
        path: 'activate',
        lazy: () => import('./pages/activate'),
      },
      {
        path: 'change-email',
        lazy: () => import('./pages/email-change'),
      },
      {
        path: 'revert-email',
        lazy: () => import('./pages/email-change'),
      },
      {
        path: 'delete-account',
        lazy: () => import('./pages/delete-account'),
      },
      {
        path: 'inactivated',
        lazy: () => import('./pages/inactivated'),
      },
      {
        path: 'register',
        lazy: () => import('./pages/register'),
      },
      {
        path: 'login',
        loader: publicOnlyLoader,
        lazy: () => import('./pages/login'),
      },
      {
        path: 'apps/:id',
        loader: needAuthLoader,
        lazy: () => import('./pages/manage'),
      },
      {
        path: 'user',
        loader: needAuthLoader,
        lazy: () => import('./pages/user'),
      },
      {
        path: 'audit-logs',
        loader: needAuthLoader,
        lazy: () => import('./pages/audit-logs'),
      },
      {
        path: 'members',
        loader: needAuthLoader,
        element: <MembersRoute />,
        children: [{ index: true, lazy: () => import('./pages/members') }],
      },
      {
        path: 'realtime-metrics',
        loader: needAuthLoader,
        lazy: () => import('./pages/realtime-metrics'),
      },
      {
        path: 'version-health',
        // 功能开关关闭时路由不可达
        loader: (args) => {
          if (!FEATURES.versionHealth) {
            return redirect(rootRouterPath.apps);
          }
          if (FEATURES.versionHealthMock) {
            return null;
          }
          return needAuthLoader(args);
        },
        lazy: () => import('./pages/version-health'),
      },
      {
        path: 'admin-config',
        loader: needAuthLoader,
        element: <AdminRoute fullOnly />,
        children: [{ index: true, lazy: () => import('./pages/admin-config') }],
      },
      {
        path: 'admin-users',
        loader: needAuthLoader,
        element: <AdminRoute />,
        children: [{ index: true, lazy: () => import('./pages/admin-users') }],
      },
      {
        path: 'admin-email-domains',
        loader: needAuthLoader,
        element: <AdminRoute fullOnly />,
        children: [
          { index: true, lazy: () => import('./pages/admin-email-domains') },
        ],
      },
      {
        path: 'admin-apps',
        loader: needAuthLoader,
        element: <AdminRoute />,
        children: [{ index: true, lazy: () => import('./pages/admin-apps') }],
      },
      {
        path: 'admin-cli-traces',
        loader: needAuthLoader,
        element: <AdminRoute fullOnly />,
        children: [
          { index: true, lazy: () => import('./pages/admin-cli-traces') },
        ],
      },
      {
        path: 'admin-deletion-records',
        loader: needAuthLoader,
        element: <AdminRoute fullOnly />,
        children: [
          { index: true, lazy: () => import('./pages/admin-deletion-records') },
        ],
      },
      {
        path: 'admin-metrics',
        loader: needAuthLoader,
        element: <AdminRoute fullOnly />,
        children: [
          { index: true, lazy: () => import('./pages/admin-metrics') },
        ],
      },
      {
        path: 'admin-service-status',
        loader: needAuthLoader,
        element: <AdminRoute fullOnly />,
        children: [
          { index: true, lazy: () => import('./pages/admin-service-status') },
        ],
      },
      {
        path: 'admin-custom-orders',
        loader: needAuthLoader,
        element: <AdminRoute fullOnly />,
        children: [
          { index: true, lazy: () => import('./pages/admin-custom-orders') },
        ],
      },
      {
        // 部署面板已并入服务状态页，兼容旧书签
        path: 'admin-deploy',
        loader: () => redirect(rootRouterPath.adminServiceStatus),
      },
      {
        path: 'api-tokens',
        loader: needAuthLoader,
        lazy: () => import('./pages/api-tokens'),
      },
      {
        path: 'mcp-connections',
        loader: needAuthLoader,
        lazy: () => import('./pages/mcp-connections'),
      },
    ],
  },
]);

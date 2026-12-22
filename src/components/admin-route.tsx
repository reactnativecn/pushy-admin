import { useQuery } from '@tanstack/react-query';
import { Button, Result, Spin } from 'antd';
import { useTranslation } from 'react-i18next';
import { Navigate, Outlet } from 'react-router-dom';
import { rootRouterPath } from '@/router';
import { api } from '@/services/api';
import { hasSession } from '@/services/session';
import { canWriteAdmin, isReadonlyAdmin } from '@/utils/admin-role';
import { useUserInfo } from '@/utils/hooks';
import { userKeys } from '@/utils/query-keys';

/**
 * 管理员路由的门控：子路由用 react-router 自带的 `lazy` 按需加载，
 * 这里只负责等待用户信息、处理读取失败并拦截非管理员。
 * `fullOnly` 的页面是全站数据，对只读管理员也不开放；他们只能看授权账号的用户和应用。
 */
export function AdminRoute({ fullOnly = false }: { fullOnly?: boolean }) {
  const { t } = useTranslation();
  const sessionAvailable = hasSession();
  const {
    data: user,
    error,
    isError,
    isFetching,
    isLoading,
    refetch,
  } = useQuery({
    queryKey: userKeys.info(),
    queryFn: api.me,
    enabled: sessionAvailable,
  });

  if (!sessionAvailable) {
    return <Navigate replace to={rootRouterPath.login} />;
  }

  if (isLoading || (!isError && user === undefined)) {
    return (
      <div className="page-section flex min-h-64 items-center justify-center">
        <Spin />
      </div>
    );
  }

  if (isError) {
    return (
      <div className="page-section">
        <Result
          status="error"
          title={t('error_boundary.title')}
          subTitle={
            error instanceof Error && error.message
              ? error.message
              : t('error_boundary.unknown_error')
          }
          extra={
            <Button
              loading={isFetching}
              type="primary"
              onClick={() => void refetch()}
            >
              {t('error_boundary.retry')}
            </Button>
          }
        />
      </div>
    );
  }

  if (!(fullOnly ? canWriteAdmin(user) : user?.admin)) {
    return <Navigate replace to={rootRouterPath.apps} />;
  }

  return <Outlet />;
}

/** 团队页对只读管理员不开放；普通用户和完整管理员照常进入。 */
export function MembersRoute() {
  const { isLoading, user } = useUserInfo();
  if (isLoading) {
    return (
      <div className="page-section flex min-h-64 items-center justify-center">
        <Spin />
      </div>
    );
  }
  if (isReadonlyAdmin(user)) {
    return <Navigate replace to={rootRouterPath.apps} />;
  }
  return <Outlet />;
}

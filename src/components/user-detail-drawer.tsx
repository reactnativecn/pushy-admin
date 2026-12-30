import {
  AuditOutlined,
  DeleteOutlined,
  LineChartOutlined,
} from '@ant-design/icons';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  Badge,
  Button,
  Collapse,
  Descriptions,
  Drawer,
  message,
  Popconfirm,
  Space,
  Spin,
  Table,
  Typography,
} from 'antd';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { statusMeta } from '@/pages/admin-users.logic';
import { rootRouterPath } from '@/router';
import { adminApi } from '@/services/admin-api';
import { formatDateTime } from '@/utils/format';
import { useAdminWriteAccess } from '@/utils/hooks';
import { adminKeys } from '@/utils/query-keys';
import { queryClient } from '@/utils/queryClient';

// Collapse 面板默认首次展开才挂载子内容，借此实现按需拉取包列表
const AppPackagesTable = ({ appId }: { appId: number }) => {
  const { t } = useTranslation();
  const { data, isLoading } = useQuery({
    queryKey: adminKeys.appPackages(appId),
    queryFn: () => adminApi.getAppPackages(appId),
  });

  return (
    <Table
      dataSource={data?.data ?? []}
      rowKey="id"
      loading={isLoading}
      pagination={{ pageSize: 5, size: 'small' }}
      size="small"
      columns={[
        {
          title: 'ID',
          dataIndex: 'id',
          key: 'id',
          width: 60,
        },
        {
          title: t('admin_users.pkg_name'),
          dataIndex: 'name',
          key: 'name',
        },
        {
          title: 'Hash',
          dataIndex: 'hash',
          key: 'hash',
          width: 100,
          render: (h: string) => (
            <code className="text-xs">{h.slice(0, 8)}</code>
          ),
        },
        {
          title: 'Build',
          key: 'build',
          render: (_, r) => r.buildTime || '-',
        },
        {
          title: t('admin_users.col_status'),
          dataIndex: 'status',
          key: 'status',
          width: 80,
        },
        {
          title: t('admin_users.col_note'),
          dataIndex: 'note',
          key: 'note',
        },
      ]}
    />
  );
};

export const describePhone = (
  user: {
    phone?: string | null;
    phoneVerifiedAt?: string | null;
    phoneExemptedAt?: string | null;
  },
  t: (key: string, options?: Record<string, unknown>) => string,
) => {
  if (user.phone) {
    return t('admin_users.phone_verified', {
      phone: user.phone,
      time: formatDateTime(user.phoneVerifiedAt),
    });
  }
  // 旧服务端没有这一项，不能当成未绑定
  if (user.phone === undefined) {
    return '-';
  }
  return user.phoneExemptedAt
    ? t('admin_users.phone_exempted', {
        time: formatDateTime(user.phoneExemptedAt),
      })
    : t('user.phone_unbound');
};

/** 用户不能自己更改已绑定的手机号，由管理员解绑后重新绑定。 */
export const UnbindPhoneButton = ({ userId }: { userId: number }) => {
  const { t } = useTranslation();
  const unbind = useMutation({
    mutationFn: () => adminApi.unbindUserPhone(userId),
    onSuccess: () => {
      message.success(t('admin_users.phone_unbind_done'));
    },
    // 失败时也刷新：可能已被别的管理员解绑
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({
          queryKey: adminKeys.userDetail(userId),
        }),
        queryClient.invalidateQueries({ queryKey: adminKeys.users() }),
      ]),
  });
  return (
    <Popconfirm
      title={t('admin_users.phone_unbind_confirm_title')}
      description={t('admin_users.phone_unbind_confirm_desc')}
      okText={t('admin_users.phone_unbind')}
      okButtonProps={{ danger: true }}
      cancelText={t('admin_users.cancel')}
      onConfirm={() => unbind.mutate()}
    >
      <Button type="link" danger size="small" loading={unbind.isPending}>
        {t('admin_users.phone_unbind')}
      </Button>
    </Popconfirm>
  );
};

export const UserDetailDrawer = ({
  userId,
  open,
  onClose,
  isMobile,
  onDelete,
  isDeleting,
  zIndex,
}: {
  userId: number | null;
  open: boolean;
  onClose: () => void;
  isMobile: boolean;
  onDelete?: (record: { id: number; email: string }) => void;
  isDeleting?: boolean;
  zIndex?: number;
}) => {
  const { t } = useTranslation();
  const { canWrite } = useAdminWriteAccess();
  const { data, isLoading } = useQuery({
    queryKey: adminKeys.userDetail(userId),
    queryFn: () => (userId ? adminApi.getUserDetail(userId) : null),
    enabled: !!userId && open,
  });

  const translate = (key: string) => t(key);
  const renderChecks = (value: number | null | undefined) =>
    value == null ? '-' : t('admin_users.checks_value', { value });

  const detail = data;

  return (
    <Drawer
      title={translate('admin_users.detail_title')}
      width={isMobile ? '100%' : 720}
      zIndex={zIndex}
      onClose={onClose}
      open={open}
      destroyOnHidden
      extra={
        <Space>
          {/* CLI 安全审计只对完整管理员开放 */}
          {canWrite && userId && (
            <Link
              to={`${rootRouterPath.adminCliTraces}?${new URLSearchParams({
                field: 'userId',
                value: String(userId),
              })}`}
              onClick={onClose}
            >
              <Button icon={<AuditOutlined />}>
                {translate('nav.cli_traces')}
              </Button>
            </Link>
          )}
          {/* 只读管理员不传 onDelete，删除按钮整个不出现 */}
          {onDelete &&
            detail?.user &&
            (detail.user.status === 'dormant' ||
              detail.user.status === 'unverified' ||
              detail.user.status === 'suspended') && (
              <Button
                danger
                icon={<DeleteOutlined />}
                loading={isDeleting}
                onClick={() => onDelete(detail.user)}
              >
                {translate('admin_users.delete')}
              </Button>
            )}
        </Space>
      }
    >
      <Spin spinning={isLoading}>
        {detail && (
          <Space direction="vertical" size="large" className="w-full">
            <Descriptions
              title={translate('admin_users.basic_info')}
              bordered
              column={isMobile ? 1 : 2}
            >
              <Descriptions.Item label="ID">{detail.user.id}</Descriptions.Item>
              <Descriptions.Item label={translate('admin_users.col_name')}>
                {detail.user.name}
              </Descriptions.Item>
              <Descriptions.Item
                label={translate('admin_users.col_email')}
                span={2}
              >
                {detail.user.email}
              </Descriptions.Item>
              <Descriptions.Item label={translate('user.phone')} span={2}>
                {describePhone(detail.user, t)}
                {canWrite && detail.user.phone && (
                  <UnbindPhoneButton userId={detail.user.id} />
                )}
              </Descriptions.Item>
              <Descriptions.Item label={translate('admin_users.col_status')}>
                <Badge
                  status={
                    detail.user.suspended || detail.user.status === 'suspended'
                      ? 'error'
                      : detail.user.status === 'normal'
                        ? 'success'
                        : detail.user.status === 'dormant'
                          ? 'default'
                          : 'warning'
                  }
                  text={[
                    statusMeta(
                      detail.user.status,
                      translate,
                      detail.user.suspended,
                    ).label,
                    detail.user.updatesStopped &&
                      translate('admin_users.updates_stopped_label'),
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                />
              </Descriptions.Item>
              <Descriptions.Item label={translate('admin_users.col_tier')}>
                {detail.user.tier}
              </Descriptions.Item>
              <Descriptions.Item
                label={translate('admin_users.col_tier_expires')}
                span={2}
              >
                {formatDateTime(detail.user.tierExpiresAt)}
              </Descriptions.Item>
              <Descriptions.Item label={translate('admin_users.col_created')}>
                {formatDateTime(detail.user.createdAt)}
              </Descriptions.Item>
              <Descriptions.Item
                label={translate('admin_users.last_operation')}
              >
                {formatDateTime(detail.activity?.lastOperationAt)}
              </Descriptions.Item>
              <Descriptions.Item
                label={translate('admin_users.dormant_marked_at')}
                span={2}
              >
                {formatDateTime(detail.activity?.dormantMarkedAt)}
              </Descriptions.Item>
            </Descriptions>

            <Descriptions
              title={translate('admin_users.quota_usage')}
              bordered
              column={isMobile ? 1 : 2}
            >
              <Descriptions.Item label={translate('admin_users.pv_limit')}>
                {renderChecks(detail.quotaDetail.limit.pv)}
              </Descriptions.Item>
              <Descriptions.Item label={translate('admin_users.today_used')}>
                {renderChecks(detail.quotaDetail.todayUsed)}
              </Descriptions.Item>
              <Descriptions.Item
                label={translate('admin_users.today_remaining')}
              >
                {renderChecks(detail.quotaDetail.todayRemaining)}
              </Descriptions.Item>
              <Descriptions.Item label={translate('admin_users.avg_7_days')}>
                {renderChecks(detail.quotaDetail.last7Days?.avg)}
              </Descriptions.Item>
              <Descriptions.Item
                label={translate('admin_users.last_7_days_details')}
                span={2}
              >
                {detail.quotaDetail.last7Days
                  ? detail.quotaDetail.last7Days.counts
                      .slice()
                      .reverse()
                      .map((count, index) => (
                        // eslint-disable-next-line react/no-array-index-key -- fixed-length ordered day list, index is the stable identity
                        <span key={index} className="mr-3 inline-block">
                          {t('admin_users.day_label', { day: index + 1 })}:{' '}
                          <strong>{count}</strong>
                        </span>
                      ))
                  : '-'}
              </Descriptions.Item>
              <Descriptions.Item label={translate('admin_users.app_limit')}>
                {detail.apps.length} / {detail.quotaDetail.limit.app}
              </Descriptions.Item>
              <Descriptions.Item label={translate('admin_users.package_limit')}>
                {t('admin_users.packages_value', {
                  value: detail.quotaDetail.limit.package,
                })}
              </Descriptions.Item>
            </Descriptions>

            {detail.user.expiredPlan && (
              <Descriptions
                title={translate('admin_users.expired_plan')}
                bordered
                column={isMobile ? 1 : 2}
              >
                <Descriptions.Item label={translate('admin_users.col_tier')}>
                  {detail.user.expiredPlan.tier}
                </Descriptions.Item>
                <Descriptions.Item
                  label={translate('admin_users.col_tier_expires')}
                >
                  {formatDateTime(detail.user.expiredPlan.tierExpiresAt)}
                </Descriptions.Item>
                <Descriptions.Item
                  label={translate('admin_users.col_custom_quota')}
                  span={2}
                >
                  <Typography.Paragraph
                    copyable
                    className="mb-0! whitespace-pre-wrap font-mono text-xs"
                  >
                    {JSON.stringify(detail.user.expiredPlan.quota, null, 2)}
                  </Typography.Paragraph>
                </Descriptions.Item>
              </Descriptions>
            )}

            <div>
              <div
                className="ant-descriptions-title"
                style={{ marginBottom: 12 }}
              >
                {translate('admin_users.apps_and_packages')}
              </div>
              <Collapse>
                {detail.apps.map((app) => (
                  <Collapse.Panel
                    key={app.id}
                    header={
                      <div className="flex w-full justify-between pr-4 items-center">
                        <span>
                          <strong>{app.name}</strong> ({app.platform})
                        </span>
                        <Space size="middle">
                          <span>
                            PV: <strong>{app.checkCount ?? '-'}</strong>
                          </span>
                          <span>
                            {translate('admin_users.packages_count')}:{' '}
                            <strong>{app.packagesCount}</strong>
                          </span>
                          <Link
                            to={`${rootRouterPath.realtimeMetrics}?${new URLSearchParams(
                              { appKey: app.appKey },
                            ).toString()}`}
                            onClick={(event) => event.stopPropagation()}
                          >
                            <Button
                              type="link"
                              size="small"
                              icon={<LineChartOutlined />}
                              className="p-0!"
                            >
                              {translate('admin_apps.metrics')}
                            </Button>
                          </Link>
                        </Space>
                      </div>
                    }
                  >
                    <Space direction="vertical" className="w-full">
                      <div className="text-xs text-gray-500 mb-2">
                        App Key: <code>{app.appKey}</code>
                      </div>
                      <AppPackagesTable appId={app.id} />
                    </Space>
                  </Collapse.Panel>
                ))}
              </Collapse>
            </div>
          </Space>
        )}
      </Spin>
    </Drawer>
  );
};

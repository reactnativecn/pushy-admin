import {
  CheckCircleOutlined,
  SearchOutlined,
  StopOutlined,
  TeamOutlined,
} from '@ant-design/icons';
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import {
  Button,
  Card,
  Checkbox,
  Input,
  Modal,
  message,
  Space,
  Table,
  Tag,
  Tooltip,
  Typography,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { DangerousConfirmModal } from '@/components/dangerous-confirm-modal';
import { rootRouterPath } from '@/router';
import { adminApi } from '@/services/admin-api';
import type { AdminEmailDomain } from '@/types';
import { formatDateTime } from '@/utils/format';
import { useAdminWriteAccess } from '@/utils/hooks';
import { adminKeys } from '@/utils/query-keys';
import {
  getTablePagination,
  pickAllowed,
  usePageClamp,
  useUrlTableState,
} from '@/utils/table-state';
import {
  activeUsers,
  BLOCKED_VALUES,
  blockReasonLabel,
  DISPOSABLE_VALUES,
  emptyDomain,
  FILTER_KEYS,
  normalizeDomain,
  SORTABLE_COLUMNS,
} from './admin-email-domains.logic';

const { Title, Text } = Typography;

export const Component = () => {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { canWrite } = useAdminWriteAccess();
  const tableState = useUrlTableState({
    sortableColumns: SORTABLE_COLUMNS,
    filterKeys: FILTER_KEYS,
  });
  const {
    searchParams,
    isMobile,
    page,
    pageSize,
    searchQuery,
    searchInput,
    setSearchInput,
    orderBy,
    order,
    sortOrderOf,
    handleTableChange,
  } = tableState;
  const blockedFilter = pickAllowed(
    searchParams.get('blocked'),
    BLOCKED_VALUES,
  );
  const disposableFilter = pickAllowed(
    searchParams.get('disposable'),
    DISPOSABLE_VALUES,
  );
  const [inputOpen, setInputOpen] = useState(false);
  const [domainInput, setDomainInput] = useState('');
  const [blockTarget, setBlockTarget] = useState<AdminEmailDomain | null>(null);
  const [unblockTarget, setUnblockTarget] = useState<AdminEmailDomain | null>(
    null,
  );
  // 封禁时是否连带封禁用户 / 解封时是否连带恢复用户
  const [includeUsers, setIncludeUsers] = useState(true);

  const { data, isFetching, isPlaceholderData } = useQuery({
    queryKey: [
      ...adminKeys.emailDomains(),
      searchQuery,
      blockedFilter,
      disposableFilter,
      orderBy,
      order,
      page,
      pageSize,
    ],
    queryFn: () =>
      adminApi.listEmailDomains({
        search: searchQuery || undefined,
        blocked: blockedFilter,
        disposable: disposableFilter,
        orderBy,
        order,
        limit: pageSize,
        offset: (page - 1) * pageSize,
      }),
    placeholderData: keepPreviousData,
  });
  const total = data?.count ?? 0;
  usePageClamp(tableState, total, data !== undefined && !isPlaceholderData);

  // 失败时也刷新：域名可能已封禁、用户只处理了一部分，再点一次即可续上
  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: adminKeys.emailDomains() });
    queryClient.invalidateQueries({ queryKey: adminKeys.users() });
  };

  const blockMutation = useMutation({
    mutationFn: ({ domain, users }: { domain: string; users: boolean }) =>
      adminApi.blockEmailDomain(domain, users),
    onSuccess: (result) => {
      message.success(
        t('admin_email_domains.block_done', {
          domain: result.domain,
          count: result.suspended,
        }),
      );
      setBlockTarget(null);
    },
    onSettled: refresh,
  });

  const unblockMutation = useMutation({
    mutationFn: ({ domain, users }: { domain: string; users: boolean }) =>
      adminApi.unblockEmailDomain(domain, users),
    onSuccess: (result) => {
      message.success(
        t('admin_email_domains.unblock_done', {
          domain: result.domain,
          count: result.restored,
        }),
      );
      setUnblockTarget(null);
    },
    onSettled: refresh,
  });

  // 手动输入的域名先查出用户数，再进入和列表里一样的确认框
  const lookupMutation = useMutation({
    mutationFn: async (domain: string) => {
      const result = await adminApi.listEmailDomains({
        search: domain,
        limit: 1000,
        offset: 0,
      });
      return (
        result.data.find((row) => row.domain === domain) ?? emptyDomain(domain)
      );
    },
    onSuccess: (row) => {
      if (row.protected) {
        message.error(t('admin_email_domains.protected_hint'));
        return;
      }
      setInputOpen(false);
      openBlock(row);
    },
  });

  const openBlock = (row: AdminEmailDomain) => {
    setIncludeUsers(true);
    setBlockTarget(row);
  };

  const openUnblock = (row: AdminEmailDomain) => {
    setIncludeUsers(true);
    setUnblockTarget(row);
  };

  const submitInput = () => {
    const domain = normalizeDomain(domainInput);
    if (!domain) {
      message.error(t('admin_email_domains.invalid_domain'));
      return;
    }
    lookupMutation.mutate(domain);
  };

  const columns: ColumnsType<AdminEmailDomain> = [
    {
      title: t('admin_email_domains.col_domain'),
      dataIndex: 'domain',
      // 筛选按 key 写 URL，排序按 dataIndex 写
      key: 'disposable',
      sorter: true,
      sortOrder: sortOrderOf('domain'),
      filterMultiple: false,
      filters: DISPOSABLE_VALUES.map((value) => ({
        text: t('admin_email_domains.disposable'),
        value,
      })),
      filteredValue: disposableFilter ? [disposableFilter] : null,
      render: (domain: string, row) => (
        <Space size={4} wrap>
          {domain}
          {row.disposable && (
            <Tooltip title={t('admin_email_domains.disposable_hint')}>
              <Tag color="volcano">{t('admin_email_domains.disposable')}</Tag>
            </Tooltip>
          )}
        </Space>
      ),
    },
    {
      title: t('admin_email_domains.col_users'),
      dataIndex: 'users',
      key: 'users',
      width: 100,
      sorter: true,
      sortOrder: sortOrderOf('users'),
    },
    {
      title: t('admin_email_domains.col_breakdown'),
      key: 'breakdown',
      responsive: ['md'],
      render: (_value, row) => (
        <Space size={4} wrap>
          {row.normal > 0 && (
            <Tag color="green">
              {t('admin_email_domains.count_normal', { count: row.normal })}
            </Tag>
          )}
          {row.unverified > 0 && (
            <Tag color="orange">
              {t('admin_email_domains.count_unverified', {
                count: row.unverified,
              })}
            </Tag>
          )}
          {row.dormant > 0 && (
            <Tag>
              {t('admin_email_domains.count_dormant', { count: row.dormant })}
            </Tag>
          )}
          {row.suspended > 0 && (
            <Tag color="red">
              {t('admin_email_domains.count_suspended', {
                count: row.suspended,
              })}
            </Tag>
          )}
        </Space>
      ),
    },
    {
      title: t('admin_email_domains.col_paid'),
      dataIndex: 'paid',
      key: 'paid',
      width: 80,
      render: (paid: number) => paid || '-',
    },
    {
      title: t('admin_email_domains.col_last_signup'),
      dataIndex: 'lastSignupAt',
      key: 'lastSignupAt',
      responsive: ['lg'],
      width: 170,
      sorter: true,
      sortOrder: sortOrderOf('lastSignupAt'),
      render: (date: string | null) => formatDateTime(date),
    },
    {
      title: t('admin_email_domains.col_block'),
      dataIndex: 'blockedAt',
      // 筛选按 key 写 URL，排序按 dataIndex 写
      key: 'blocked',
      width: 130,
      sorter: true,
      sortOrder: sortOrderOf('blockedAt'),
      filterMultiple: false,
      filters: BLOCKED_VALUES.map((value) => ({
        text:
          value === 'true'
            ? t('admin_email_domains.blocked')
            : t('admin_email_domains.not_blocked'),
        value,
      })),
      filteredValue: blockedFilter ? [blockedFilter] : null,
      render: (_value, row) => {
        if (row.blocked) {
          return (
            <Tooltip
              title={t('admin_email_domains.blocked_meta', {
                reason: blockReasonLabel(row.blockReason, t),
                trigger: row.blockTrigger || '-',
                time: formatDateTime(row.blockedAt),
              })}
            >
              <Tag color="red">{t('admin_email_domains.blocked')}</Tag>
            </Tooltip>
          );
        }
        return row.protected ? (
          <Tooltip title={t('admin_email_domains.protected_hint')}>
            <Tag color="blue">{t('admin_email_domains.protected')}</Tag>
          </Tooltip>
        ) : (
          '-'
        );
      },
    },
    {
      title: t('admin_email_domains.col_actions'),
      key: 'action',
      width: 260,
      render: (_value, row) => (
        <Space size="small" wrap>
          {row.users > 0 && (
            <Link
              to={`${rootRouterPath.adminUsers}?${new URLSearchParams({ domain: row.domain })}`}
            >
              <Button type="link" size="small" icon={<TeamOutlined />}>
                {t('admin_email_domains.view_users')}
              </Button>
            </Link>
          )}
          {canWrite &&
            !row.protected &&
            (!row.blocked || activeUsers(row) > 0) && (
              <Button
                type="link"
                size="small"
                danger
                icon={<StopOutlined />}
                onClick={() => openBlock(row)}
              >
                {row.blocked
                  ? t('admin_email_domains.suspend_rest')
                  : t('admin_email_domains.block')}
              </Button>
            )}
          {canWrite && row.blocked && (
            <Button
              type="link"
              size="small"
              icon={<CheckCircleOutlined />}
              onClick={() => openUnblock(row)}
            >
              {t('admin_email_domains.unblock')}
            </Button>
          )}
        </Space>
      ),
    },
  ];

  const suspendable = blockTarget ? activeUsers(blockTarget) : 0;

  return (
    <div className="page-section">
      <Card>
        <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div>
            <Title level={4} className="m-0!">
              {t('admin_email_domains.title')}
            </Title>
            <div className="text-sm text-gray-500">
              {t('admin_email_domains.description')}
            </div>
          </div>
          <Space wrap>
            {canWrite && (
              <Button
                danger
                icon={<StopOutlined />}
                onClick={() => {
                  setDomainInput('');
                  setInputOpen(true);
                }}
              >
                {t('admin_email_domains.block')}
              </Button>
            )}
            <Input
              placeholder={t('admin_email_domains.search_placeholder')}
              prefix={<SearchOutlined />}
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              allowClear
              className="w-full md:w-72"
            />
          </Space>
        </div>

        <Table
          dataSource={data?.data ?? []}
          columns={columns}
          rowKey="domain"
          loading={isFetching}
          size={isMobile ? 'small' : 'middle'}
          onChange={handleTableChange}
          pagination={getTablePagination(tableState, total, (count) =>
            t('admin_email_domains.domains_count', { count }),
          )}
          scroll={{ x: 760 }}
        />
      </Card>

      <Modal
        title={t('admin_email_domains.block_input_title')}
        open={inputOpen}
        onCancel={() => setInputOpen(false)}
        onOk={submitInput}
        okText={t('admin_email_domains.next')}
        cancelText={t('admin_email_domains.cancel')}
        confirmLoading={lookupMutation.isPending}
        destroyOnHidden
      >
        <Input
          autoFocus
          value={domainInput}
          placeholder={t('admin_email_domains.block_input_placeholder')}
          onChange={(event) => setDomainInput(event.target.value)}
          onPressEnter={submitInput}
        />
      </Modal>

      <DangerousConfirmModal
        open={blockTarget !== null}
        title={t('admin_email_domains.block_title', {
          domain: blockTarget?.domain,
        })}
        description={
          <div className="flex flex-col gap-2">
            <div>{t('admin_email_domains.block_desc')}</div>
            {suspendable > 0 && (
              <>
                {blockTarget !== null && blockTarget.paid > 0 && (
                  <Text type="danger" strong>
                    {t('admin_email_domains.block_paid_warning', {
                      count: blockTarget.paid,
                    })}
                  </Text>
                )}
                <Checkbox
                  checked={includeUsers}
                  onChange={(event) => setIncludeUsers(event.target.checked)}
                >
                  {t('admin_email_domains.suspend_users', {
                    count: suspendable,
                  })}
                </Checkbox>
                <div className="text-xs text-gray-500">
                  {t('admin_email_domains.suspend_users_hint')}
                </div>
              </>
            )}
          </div>
        }
        // 会影响现有用户时要求手动输入域名确认
        expectedConfirmText={suspendable > 0 ? blockTarget?.domain : undefined}
        dangerButtonText={t('admin_email_domains.block')}
        cancelButtonText={t('admin_email_domains.cancel')}
        loading={blockMutation.isPending}
        onCancel={() => setBlockTarget(null)}
        onConfirm={() => {
          if (blockTarget) {
            blockMutation.mutate({
              domain: blockTarget.domain,
              // 弹窗没提到用户时就只封域名
              users: includeUsers && suspendable > 0,
            });
          }
        }}
      />

      <Modal
        title={t('admin_email_domains.unblock_title', {
          domain: unblockTarget?.domain,
        })}
        open={unblockTarget !== null}
        onCancel={() => setUnblockTarget(null)}
        onOk={() => {
          if (unblockTarget) {
            unblockMutation.mutate({
              domain: unblockTarget.domain,
              users: includeUsers,
            });
          }
        }}
        okText={t('admin_email_domains.unblock')}
        cancelText={t('admin_email_domains.cancel')}
        confirmLoading={unblockMutation.isPending}
      >
        <div className="flex flex-col gap-2">
          <div>{t('admin_email_domains.unblock_desc')}</div>
          <Checkbox
            checked={includeUsers}
            onChange={(event) => setIncludeUsers(event.target.checked)}
          >
            {t('admin_email_domains.restore_users')}
          </Checkbox>
          <div className="text-xs text-gray-500">
            {t('admin_email_domains.restore_users_hint')}
          </div>
        </div>
      </Modal>
    </div>
  );
};

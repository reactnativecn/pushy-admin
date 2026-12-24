import { EyeOutlined, ReloadOutlined } from '@ant-design/icons';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import {
  Alert,
  Button,
  Card,
  DatePicker,
  Descriptions,
  Drawer,
  Input,
  message,
  Select,
  Space,
  Table,
  Tag,
  Typography,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import type { Dayjs } from 'dayjs';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { UserDetailDrawer } from '@/components/user-detail-drawer';
import { rootRouterPath } from '@/router';
import { adminApi } from '@/services/admin-api';
import type { AdminCliTrace } from '@/types';
import { formatDateTime } from '@/utils/format';
import { patchSearchParams } from '@/utils/helper';
import { adminKeys } from '@/utils/query-keys';
import {
  getTablePagination,
  parsePositiveInt,
  usePageClamp,
  useUrlTableState,
} from '@/utils/table-state';
import {
  DEFAULT_PAGE_SIZE,
  DIRECT_STATUS_LABEL_KEY,
  findUserIdByEmail,
  formatAddress,
  formatCi,
  formatSystem,
  isValidSearch,
  MAX_PAGE_SIZE,
  normalizeSearch,
  OUTCOME_META,
  parseSearch,
  SEARCH_FIELDS,
  type SearchField,
} from './admin-cli-traces.logic';
import {
  getDateRangePatch,
  isAuditDateDisabled,
  parseDateRange,
} from './audit-logs.logic';

const { RangePicker } = DatePicker;
const { Text, Title } = Typography;

const OutcomeTag = ({ outcome }: { outcome: AdminCliTrace['outcome'] }) => {
  const { t } = useTranslation();
  const { color, labelKey } = OUTCOME_META[outcome] ?? OUTCOME_META[''];
  return <Tag color={color}>{t(labelKey)}</Tag>;
};

const CopyableId = ({ value }: { value: string }) => (
  <Text copyable className="font-mono text-xs">
    {value}
  </Text>
);

export const Component = () => {
  const { t } = useTranslation();
  const urlState = useUrlTableState();
  const { searchParams, setSearchParams, isMobile, page, handleTableChange } =
    urlState;
  // 不用随屏幕宽度变化的默认条数：首帧还没测出宽度，会多查一次、多写一条日志
  const pageSize = Math.min(
    parsePositiveInt(searchParams.get('pageSize'), DEFAULT_PAGE_SIZE),
    MAX_PAGE_SIZE,
  );
  const tableState = { ...urlState, pageSize };

  const search = parseSearch(searchParams);
  const invalidSearch = search?.valid === false;
  const searchKey = `${search?.field}:${search?.value}`;
  const dateRange = parseDateRange(searchParams);
  const [field, setField] = useState<SearchField>(search?.field ?? 'userId');
  // 网址里的条件变了就让下拉框跟上；没变时保留用户正在选的字段
  const [syncedKey, setSyncedKey] = useState(searchKey);
  if (syncedKey !== searchKey) {
    setSyncedKey(searchKey);
    if (search?.field) {
      setField(search.field);
    }
  }
  const [selected, setSelected] = useState<AdminCliTrace | null>(null);
  const [viewingUserId, setViewingUserId] = useState<number | null>(null);

  const email =
    search?.valid && search.field === 'userId' && search.value.includes('@')
      ? search.value
      : undefined;
  const emailLookup = useQuery({
    queryKey: [...adminKeys.users(email ?? ''), 'idByEmail'],
    queryFn: async () => {
      const users = await adminApi.searchUsers({ search: email, limit: 100 });
      return findUserIdByEmail(users.data, email ?? '');
    },
    enabled: email !== undefined,
  });
  const emailNotFound = email !== undefined && emailLookup.data === null;
  const searchValue = email ? emailLookup.data?.toString() : search?.value;
  // 条件无效或邮箱还没换成 ID 时不能查，否则会变成查全部记录
  const ready = !invalidSearch && (!search || searchValue !== undefined);

  const filter = {
    ...(search?.field && { [search.field]: searchValue }),
    startDate: dateRange?.[0]?.startOf('day').toISOString(),
    endDate: dateRange?.[1]?.endOf('day').toISOString(),
    limit: pageSize,
    offset: (page - 1) * pageSize,
  };
  // 每次请求都会在服务端写一条操作日志，所以停留在页面时只在条件变化或
  // 手动刷新时查询；离开后重新进入、缓存已过期时会再查一次
  const traces = useQuery({
    queryKey: adminKeys.cliTraces(filter),
    queryFn: () => adminApi.listCliTraces(filter),
    enabled: ready,
    placeholderData: keepPreviousData,
    staleTime: Number.POSITIVE_INFINITY,
    refetchOnReconnect: false,
    refetchOnWindowFocus: false,
  });
  const isError = ready ? traces.isError : emailLookup.isLoadingError;
  const isFetching = ready ? traces.isFetching : emailLookup.isFetching;
  // 条件无效或请求失败时不留着上一组条件的结果，免得当成这一组的
  const result = ready && !isError ? traces.data : undefined;
  const total = result?.count ?? 0;
  usePageClamp(
    tableState,
    total,
    result !== undefined && !traces.isPlaceholderData,
  );

  const submitSearch = (nextField: SearchField, input: string) => {
    const value = normalizeSearch(input);
    if (value && !isValidSearch(nextField, value)) {
      message.error(t('admin_cli_traces.invalid_search'));
      return;
    }
    setField(nextField);
    patchSearchParams(setSearchParams, {
      field: value ? nextField : undefined,
      value: value || undefined,
      page: '1',
    });
  };

  const renderUser = (userId: number) => (
    <Button
      type="link"
      size="small"
      className="px-0!"
      onClick={() => setViewingUserId(userId)}
    >
      {userId}
    </Button>
  );

  const renderApp = (appId: number | null) =>
    appId ? (
      <Link
        to={`${rootRouterPath.adminApps}?${new URLSearchParams({ search: String(appId) })}`}
      >
        {appId}
      </Link>
    ) : (
      '-'
    );

  const columns: ColumnsType<AdminCliTrace> = [
    {
      title: t('admin_cli_traces.col_time'),
      dataIndex: 'createdAt',
      width: 170,
      render: (value: string) => formatDateTime(value, { seconds: true }),
    },
    {
      title: t('admin_cli_traces.col_user'),
      dataIndex: 'userId',
      width: 110,
      render: renderUser,
    },
    {
      title: t('admin_cli_traces.col_command'),
      dataIndex: 'command',
      width: 150,
      render: (command: string) => (
        <Text className="font-mono text-xs">{command}</Text>
      ),
    },
    {
      title: t('admin_cli_traces.col_outcome'),
      dataIndex: 'outcome',
      width: 100,
      render: (outcome: AdminCliTrace['outcome']) => (
        <OutcomeTag outcome={outcome} />
      ),
    },
    {
      title: t('admin_cli_traces.col_app'),
      dataIndex: 'appId',
      width: 100,
      render: renderApp,
    },
    {
      title: t('admin_cli_traces.col_ip'),
      key: 'ip',
      width: 230,
      render: (_value, row) => (
        <div className="break-all">
          <div>{formatAddress(row.ip, row.region)}</div>
          {row.directIp && (
            <Text type="secondary" className="text-xs">
              {t('admin_cli_traces.direct_prefix', {
                address: formatAddress(row.directIp, row.directRegion),
              })}
            </Text>
          )}
        </div>
      ),
    },
    {
      title: t('admin_cli_traces.col_machine'),
      key: 'machine',
      render: (_value, row) => (
        <div className="break-all">
          <div>{row.identity?.hostname || '-'}</div>
          {row.identity?.username && (
            <Text type="secondary" className="text-xs">
              {row.identity.username}
            </Text>
          )}
        </div>
      ),
    },
    {
      title: t('admin_cli_traces.col_actions'),
      key: 'action',
      width: 90,
      render: (_value, row) => (
        <Button
          type="link"
          size="small"
          icon={<EyeOutlined />}
          onClick={() => setSelected(row)}
        >
          {t('admin_cli_traces.detail')}
        </Button>
      ),
    },
  ];

  const filterBy = (nextField: SearchField, value: string) => (
    <Button
      type="link"
      size="small"
      onClick={() => {
        setSelected(null);
        submitSearch(nextField, value);
      }}
    >
      {t('admin_cli_traces.filter_same')}
    </Button>
  );

  return (
    <div className="page-section">
      <Card>
        <div className="mb-4 flex flex-col gap-3">
          <div>
            <Title level={4} className="m-0!">
              {t('admin_cli_traces.title')}
            </Title>
            <div className="text-sm text-gray-500">
              {t('admin_cli_traces.description')}
            </div>
          </div>
          <div className="flex flex-col gap-2 md:flex-row md:flex-wrap md:items-center">
            <Select<SearchField>
              aria-label={t('admin_cli_traces.search_field')}
              className="w-full md:w-40"
              value={field}
              onChange={setField}
              options={SEARCH_FIELDS.map((value) => ({
                value,
                label: t(`admin_cli_traces.field_${value}`),
              }))}
            />
            <Input.Search
              // 地址栏里的条件变了（后退、从详情筛选）就重置输入框
              key={searchKey}
              className="w-full md:w-96"
              defaultValue={search?.value}
              placeholder={t('admin_cli_traces.search_placeholder')}
              allowClear
              enterButton
              onSearch={(value) => submitSearch(field, value)}
            />
            <RangePicker
              className="w-full md:w-auto"
              value={dateRange}
              onChange={(dates: [Dayjs | null, Dayjs | null] | null) =>
                patchSearchParams(setSearchParams, getDateRangePatch(dates))
              }
              format="YYYY-MM-DD"
              allowClear
              disabledDate={(current) =>
                isAuditDateDisabled(current, dateRange)
              }
            />
            <Button
              icon={<ReloadOutlined />}
              disabled={invalidSearch}
              loading={isFetching}
              onClick={() => void (ready ? traces : emailLookup).refetch()}
            >
              {t('admin_cli_traces.refresh')}
            </Button>
          </div>
          {(invalidSearch || emailNotFound || isError) && (
            <Alert
              type="error"
              showIcon
              title={
                invalidSearch
                  ? t('admin_cli_traces.invalid_search')
                  : emailNotFound
                    ? t('admin_cli_traces.email_not_found')
                    : t('admin_cli_traces.load_failed')
              }
            />
          )}
        </div>

        <Table
          dataSource={result?.data ?? []}
          columns={columns}
          rowKey="id"
          loading={isFetching}
          size={isMobile ? 'small' : 'middle'}
          onChange={handleTableChange}
          pagination={getTablePagination(tableState, total, (count) =>
            t('admin_cli_traces.total', { count }),
          )}
          scroll={{ x: 1100 }}
        />
      </Card>

      <Drawer
        title={t('admin_cli_traces.detail_title', { id: selected?.id })}
        size={isMobile ? '100%' : 640}
        open={selected !== null}
        onClose={() => setSelected(null)}
      >
        {selected && (
          <Space orientation="vertical" size="middle" className="w-full">
            {selected.identity === null && (
              <Alert
                type="warning"
                showIcon
                title={t('admin_cli_traces.identity_unreadable')}
              />
            )}
            <Descriptions
              bordered
              column={1}
              size="small"
              items={[
                {
                  key: 'command',
                  label: t('admin_cli_traces.col_command'),
                  children: (
                    <Space>
                      <Text className="font-mono">{selected.command}</Text>
                      <OutcomeTag outcome={selected.outcome} />
                    </Space>
                  ),
                },
                {
                  key: 'time',
                  label: t('admin_cli_traces.col_time'),
                  children: `${formatDateTime(selected.createdAt, { seconds: true })} → ${formatDateTime(selected.finishedAt, { seconds: true })}`,
                },
                {
                  key: 'user',
                  label: t('admin_cli_traces.col_user'),
                  children: (
                    <>
                      {renderUser(selected.userId)}
                      {filterBy('userId', String(selected.userId))}
                    </>
                  ),
                },
                ...(selected.actorId !== selected.userId
                  ? [
                      {
                        key: 'actor',
                        label: t('admin_cli_traces.actor'),
                        children: renderUser(selected.actorId),
                      },
                    ]
                  : []),
                {
                  key: 'token',
                  label: t('admin_cli_traces.credential'),
                  children: selected.apiTokenId
                    ? `API Key #${selected.apiTokenId}`
                    : t('admin_cli_traces.credential_session'),
                },
                {
                  key: 'app',
                  label: t('admin_cli_traces.col_app'),
                  children: renderApp(selected.appId),
                },
                {
                  key: 'ip',
                  label: t('admin_cli_traces.col_ip'),
                  children: (
                    <>
                      {formatAddress(selected.ip, selected.region)}
                      {selected.ip && filterBy('ip', selected.ip)}
                    </>
                  ),
                },
                {
                  key: 'direct',
                  label: t('admin_cli_traces.direct'),
                  children: (
                    <>
                      <div>
                        {t(DIRECT_STATUS_LABEL_KEY[selected.directStatus])}
                      </div>
                      {selected.directIp && (
                        <>
                          {formatAddress(
                            selected.directIp,
                            selected.directRegion,
                          )}
                          {filterBy('ip', selected.directIp)}
                        </>
                      )}
                    </>
                  ),
                },
              ]}
            />
            <Descriptions
              bordered
              column={1}
              size="small"
              title={t('admin_cli_traces.reported')}
              items={[
                {
                  key: 'hostname',
                  label: t('admin_cli_traces.hostname'),
                  children: selected.identity?.hostname || '-',
                },
                {
                  key: 'username',
                  label: t('admin_cli_traces.username'),
                  children: selected.identity?.username || '-',
                },
                {
                  key: 'lan',
                  label: t('admin_cli_traces.lan_ips'),
                  children: selected.identity?.lanIps?.join(', ') || '-',
                },
                {
                  key: 'system',
                  label: t('admin_cli_traces.system'),
                  children: formatSystem(selected.environment),
                },
                { key: 'ci', label: 'CI', children: formatCi(selected) },
                {
                  key: 'device',
                  label: t('admin_cli_traces.field_deviceId'),
                  children: (
                    <>
                      <CopyableId value={selected.deviceId} />
                      {filterBy('deviceId', selected.deviceId)}
                    </>
                  ),
                },
                {
                  key: 'invocation',
                  label: t('admin_cli_traces.field_invocationId'),
                  children: <CopyableId value={selected.invocationId} />,
                },
              ]}
            />
            <Text type="secondary" className="text-xs">
              {t('admin_cli_traces.reported_hint')}
            </Text>
          </Space>
        )}
      </Drawer>

      <UserDetailDrawer
        userId={viewingUserId}
        open={viewingUserId !== null}
        onClose={() => setViewingUserId(null)}
        isMobile={isMobile}
        zIndex={1050}
      />
    </div>
  );
};

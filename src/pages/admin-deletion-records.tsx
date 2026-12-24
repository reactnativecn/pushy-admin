import { useQuery } from '@tanstack/react-query';
import { Alert, Card, Input, Table, Tag, Typography } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import { adminApi } from '@/services/admin-api';
import type { DeletedAccountRecord, DeletedAppRecord } from '@/types';
import { formatDateTime } from '@/utils/format';
import { patchSearchParams } from '@/utils/helper';
import { adminKeys } from '@/utils/query-keys';

const { Text, Title } = Typography;

export const Component = () => {
  const { t } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();
  const search = searchParams.get('search')?.trim() ?? '';
  const { data, isError, isFetching } = useQuery({
    queryKey: adminKeys.deletionRecords(search),
    queryFn: () => adminApi.listDeletionRecords(search),
  });

  const reason = (value: DeletedAppRecord['reason']) =>
    t(`admin_deletion_records.reason_${value}`);
  const deletedAt = {
    title: t('admin_deletion_records.col_deleted_at'),
    dataIndex: 'deletedAt',
    width: 170,
    render: (value: string) => formatDateTime(value, { seconds: true }),
  };

  const accountColumns: ColumnsType<DeletedAccountRecord> = [
    deletedAt,
    {
      title: t('admin_deletion_records.col_user_id'),
      dataIndex: 'userId',
      width: 100,
    },
    {
      title: t('admin_deletion_records.col_account'),
      key: 'account',
      render: (_value, row) => (
        <div className="break-all">
          <Text copyable>{row.email}</Text>
          <div className="text-xs text-gray-500">{row.name}</div>
        </div>
      ),
    },
    {
      title: t('admin_deletion_records.col_tier'),
      dataIndex: 'tier',
      width: 110,
    },
    {
      title: t('admin_deletion_records.col_created_at'),
      dataIndex: 'accountCreatedAt',
      width: 170,
      render: (value: string | null) => formatDateTime(value),
    },
    {
      title: t('admin_deletion_records.col_reason'),
      key: 'reason',
      width: 200,
      render: (_value, row) => (
        <div className="break-all">
          {reason(row.reason)}
          {row.deletedBy && (
            <div className="text-xs text-gray-500">{row.deletedBy}</div>
          )}
        </div>
      ),
    },
  ];

  const appColumns: ColumnsType<DeletedAppRecord> = [
    deletedAt,
    {
      title: t('admin_deletion_records.col_app'),
      key: 'app',
      render: (_value, row) => (
        <div className="break-all">
          {row.name}
          {row.restored && (
            <Tag color="green" className="ml-2">
              {t('admin_deletion_records.restored')}
            </Tag>
          )}
          <div className="text-xs text-gray-500">
            #{row.appId} · {row.platform}
          </div>
        </div>
      ),
    },
    {
      title: 'appKey',
      dataIndex: 'appKey',
      width: 300,
      render: (value: string | null) =>
        value ? (
          <Text copyable className="font-mono text-xs">
            {value}
          </Text>
        ) : (
          '-'
        ),
    },
    {
      title: t('admin_deletion_records.col_owner'),
      key: 'owner',
      render: (_value, row) => (
        <div className="break-all">
          {row.ownerEmail ?? '-'}
          <div className="text-xs text-gray-500">#{row.userId}</div>
        </div>
      ),
    },
    {
      title: t('admin_deletion_records.col_contents'),
      key: 'contents',
      width: 150,
      render: (_value, row) =>
        t('admin_deletion_records.contents', {
          packages: row.packageCount,
          versions: row.versionCount,
        }),
    },
    {
      title: t('admin_deletion_records.col_reason'),
      dataIndex: 'reason',
      width: 140,
      render: reason,
    },
  ];

  return (
    <div className="page-section">
      <Card>
        <Title level={4} className="m-0!">
          {t('admin_deletion_records.title')}
        </Title>
        <div className="mb-4 text-sm text-gray-500">
          {t('admin_deletion_records.description')}
        </div>
        <Input.Search
          // 地址栏里的条件变了（后退）就重置输入框
          key={search}
          className="w-full md:w-120"
          defaultValue={search}
          placeholder={t('admin_deletion_records.search_placeholder')}
          allowClear
          enterButton
          onSearch={(value) =>
            patchSearchParams(setSearchParams, {
              search: value.trim() || undefined,
            })
          }
        />
        {isError && (
          <Alert
            className="mt-4"
            type="error"
            showIcon
            title={t('admin_deletion_records.load_failed')}
          />
        )}
        <Title level={5} className="mt-6!">
          {t('admin_deletion_records.apps')}
        </Title>
        <Table
          dataSource={data?.apps ?? []}
          columns={appColumns}
          rowKey="id"
          size="small"
          loading={isFetching}
          pagination={{ hideOnSinglePage: true, showSizeChanger: false }}
          scroll={{ x: 1100 }}
        />
        <Title level={5} className="mt-6!">
          {t('admin_deletion_records.accounts')}
        </Title>
        <Table
          dataSource={data?.accounts ?? []}
          columns={accountColumns}
          rowKey="id"
          size="small"
          loading={isFetching}
          pagination={{ hideOnSinglePage: true, showSizeChanger: false }}
          scroll={{ x: 1000 }}
          expandable={{
            rowExpandable: (row) => !!row.requestTrail?.length,
            expandedRowRender: (row) => <RequestTrail record={row} />,
          }}
        />
      </Card>
    </div>
  );
};

/** 申请、确认、撤回注销的操作记录，新的在前 */
const RequestTrail = ({ record }: { record: DeletedAccountRecord }) => (
  <div className="flex flex-col gap-1 text-xs">
    {record.requestTrail?.map((entry) => (
      <div key={`${entry.at}${entry.path}`} className="break-all">
        <Text className="font-mono text-xs">
          {formatDateTime(entry.at, { seconds: true })} {entry.path}{' '}
          {entry.statusCode ?? '-'} {entry.ip ?? '-'}
        </Text>
        <div className="text-gray-500">{entry.userAgent ?? '-'}</div>
      </div>
    ))}
  </div>
);

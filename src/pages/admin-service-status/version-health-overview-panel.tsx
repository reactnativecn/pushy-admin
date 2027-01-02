import { HeartOutlined } from '@ant-design/icons';
import { useQuery } from '@tanstack/react-query';
import { Space, Table, Tag, Tooltip, Typography } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { isBlockedEventType } from '@/constants/blocked-events';
import {
  CRITICAL_ROLLBACK,
  MIN_EVENT_SAMPLES,
  WARNING_ROLLBACK,
} from '@/constants/metric-thresholds';
import { HeaderHint } from '@/pages/app-insights/shared';
import { adminApi } from '@/services/admin-api';
import { formatCount, formatPercent } from '@/utils/format';
import { serviceStatusKeys } from '@/utils/query-keys';
import { StatusSection } from './status-section';

const { Text } = Typography;

function healthTag(row: VersionHealthOverviewRow, t: (key: string) => string) {
  if (row.startSamples < MIN_EVENT_SAMPLES || row.rollbackRate === null) {
    return null;
  }
  if (row.rollbackRate >= CRITICAL_ROLLBACK) {
    return <Tag color="red">{t('user_analytics.vh_critical')}</Tag>;
  }
  if (row.rollbackRate >= WARNING_ROLLBACK) {
    return <Tag color="orange">{t('user_analytics.vh_warning')}</Tag>;
  }
  return <Tag color="green">{t('user_analytics.vh_healthy')}</Tag>;
}

/** Updates kept away as incompatible, apart from the reports that feed the rates */
const BlockedTag = ({ counts }: { counts: Record<string, number> }) => {
  const { t } = useTranslation();
  const blocked = Object.entries(counts).reduce(
    (sum, [type, count]) => (isBlockedEventType(type) ? sum + count : sum),
    0,
  );
  return blocked > 0 ? (
    <Tooltip
      title={t('version_health.blocked_hint')}
      trigger={['hover', 'focus']}
    >
      <Tag tabIndex={0}>
        {t('version_health.blocked')} {formatCount(blocked)}
      </Tag>
    </Tooltip>
  ) : null;
};

export const VersionHealthOverviewPanel = () => {
  const { t } = useTranslation();
  const overviewQuery = useQuery({
    queryKey: serviceStatusKeys.versionHealthOverview(7),
    queryFn: () => adminApi.getVersionHealthOverview(7),
    refetchInterval: 5 * 60_000,
    retry: false,
  });

  const rows = overviewQuery.data?.data ?? [];

  const columns: ColumnsType<VersionHealthOverviewRow> = [
    {
      key: 'health',
      render: (_v, row) => healthTag(row, t),
      title: '',
      width: 70,
    },
    {
      dataIndex: 'appName',
      render: (name: string, row) =>
        row.appKey ? (
          <Link to={`/version-health?appKey=${encodeURIComponent(row.appKey)}`}>
            {name}
          </Link>
        ) : (
          name
        ),
      title: t('user_analytics.vh_col_app'),
    },
    {
      dataIndex: 'hash',
      render: (hash: string, row) => (
        <Space direction="vertical" size={0}>
          <Text className="font-mono text-xs">{hash.slice(0, 12)}…</Text>
          <Text type="secondary" className="text-xs">
            pkg {row.packageVersion}
          </Text>
        </Space>
      ),
      title: t('user_analytics.vh_col_version'),
      width: 150,
    },
    {
      key: 'events',
      render: (_v, row) => (
        <Space size={4} wrap>
          {Object.entries(row.counts).map(([type, count]) =>
            isBlockedEventType(type) ? null : (
              <Tag key={type}>
                {type} {formatCount(count)}
              </Tag>
            ),
          )}
          <BlockedTag counts={row.counts} />
        </Space>
      ),
      title: t('user_analytics.vh_col_events'),
    },
    {
      align: 'right',
      dataIndex: 'rollbackRate',
      render: (value: number | null) => formatPercent(value, 2),
      title: (
        <HeaderHint
          label={t('user_analytics.vh_col_rollback')}
          hint={t('version_health.rollback_hint')}
        />
      ),
      width: 100,
    },
    {
      align: 'right',
      dataIndex: 'downloadFailRate',
      render: (value: number | null) => formatPercent(value, 2),
      title: t('user_analytics.vh_col_download_fail'),
      width: 110,
    },
  ];

  return (
    <StatusSection
      empty={rows.length === 0}
      error={overviewQuery.isError}
      icon={<HeartOutlined />}
      loading={overviewQuery.isLoading}
      title={t('user_analytics.vh_title')}
    >
      <Table
        columns={columns}
        dataSource={rows}
        locale={{ emptyText: t('user_analytics.vh_empty') }}
        pagination={rows.length > 8 ? { pageSize: 8 } : false}
        rowKey={(row) => `${row.appKey}-${row.hash}-${row.packageVersion}`}
        size="small"
      />
    </StatusSection>
  );
};

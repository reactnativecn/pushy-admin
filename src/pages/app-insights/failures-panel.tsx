import { Card, Select, Spin, Table, Tag } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Stat, StatGroup } from '@/components/stat-group';
import { formatInteger } from '@/utils/format';
import {
  type DimensionRow,
  FAILURE_EVENT_TYPES,
  failureDeviceLookup,
  highestFailureDimension,
  type OSDevices,
  type ReasonRow,
  summarizeBreakdown,
} from './breakdown.logic';
import {
  BreakdownAvailability,
  ObservationNotice,
  ReportShare,
} from './observation-ui';
import {
  EmptyState,
  Footnote,
  formatShare,
  HeaderHint,
  InsightsError,
  LoadingOrEmpty,
  Question,
  useAppEventBreakdown,
  useAppFailureDevices,
  useCarrierLabel,
  useEventTypeLabel,
  useFailureReasonHint,
  useFailureReasonLabel,
  VersionLabel,
} from './shared';
import { CLIENT_EVENT_TYPES, type ClientEventType } from './types';

const ALL = '__all__';
const DimensionTable = ({
  rows,
  labelOf,
  keyTitle,
  emptyText,
  devices,
}: {
  rows: DimensionRow[];
  labelOf: (key: string) => string;
  keyTitle: string;
  emptyText: string;
  devices?: Map<string, OSDevices>;
}) => {
  const { t } = useTranslation();
  const eventLabel = useEventTypeLabel();
  const columns: ColumnsType<DimensionRow> = [
    { title: keyTitle, key: 'key', render: (_, row) => labelOf(row.key) },
    ...CLIENT_EVENT_TYPES.map((type) => ({
      title: eventLabel(type),
      key: type,
      align: 'right' as const,
      render: (_: unknown, row: DimensionRow) => (
        <span
          className={
            FAILURE_EVENT_TYPES.has(type) && row.counts[type] > 0
              ? 'text-red-500'
              : undefined
          }
        >
          {formatInteger(row.counts[type])}
        </span>
      ),
    })),
    {
      title: (
        <HeaderHint
          label={t('version_health.blocked')}
          hint={t('app_insights.blocked_breakdown_hint')}
        />
      ),
      key: 'blocked',
      align: 'right',
      render: (_, row) => formatInteger(row.blocked),
    },
    ...(devices
      ? (['failures', 'rollbacks'] as const).map((kind) => ({
          title: (
            <HeaderHint
              label={t(`app_insights.col_${kind}_devices`)}
              hint={t('app_insights.devices_hint')}
            />
          ),
          key: `${kind}Devices`,
          align: 'right' as const,
          render: (_: unknown, row: DimensionRow) =>
            formatInteger(devices.get(row.key)?.[kind]),
        }))
      : []),
    {
      title: (
        <HeaderHint
          label={t('app_insights.col_failure_rate')}
          hint={t('app_insights.failure_rate_hint')}
        />
      ),
      key: 'failureShare',
      render: (_, row) => (
        <ReportShare
          part={row.counts.download_fail + row.counts.patch_fail}
          total={row.failureSamples}
        />
      ),
    },
    {
      title: (
        <HeaderHint
          label={t('app_insights.col_rollback_rate')}
          hint={t('app_insights.rollback_only')}
        />
      ),
      key: 'rollbackShare',
      render: (_, row) => (
        <ReportShare part={row.counts.rollback} total={row.rollbackSamples} />
      ),
    },
  ];
  return (
    <Table
      size="small"
      rowKey="key"
      dataSource={rows}
      columns={columns}
      pagination={false}
      scroll={{ x: 'max-content' }}
      locale={{ emptyText }}
    />
  );
};

export const FailuresPanel = ({
  appKey,
  days,
}: {
  appKey: string | undefined;
  days: number;
}) => {
  const { t } = useTranslation();
  const reasonLabel = useFailureReasonLabel();
  const reasonHint = useFailureReasonHint();
  const carrierLabel = useCarrierLabel();
  const eventLabel = useEventTypeLabel();
  const breakdown = useAppEventBreakdown(appKey, days);
  const [versionFilter, setVersionFilter] = useState(ALL);
  const all = useMemo(
    () => summarizeBreakdown(breakdown.data?.days),
    [breakdown.data],
  );
  const summary = useMemo(
    () =>
      versionFilter === ALL
        ? all
        : summarizeBreakdown(breakdown.data?.days, versionFilter),
    [all, breakdown.data, versionFilter],
  );
  const failureDevices = useAppFailureDevices(
    appKey,
    days,
    versionFilter === ALL ? undefined : versionFilter,
  );
  const devices = useMemo(
    () => failureDeviceLookup(failureDevices.data),
    [failureDevices.data],
  );
  const hasAvailableDays = summary.availableDays > 0;
  const emptyText = t(
    hasAvailableDays
      ? 'app_insights.no_reports_in_scope'
      : 'app_insights.breakdown_unavailable',
  );
  const highest = highestFailureDimension(summary.os);
  const topReason = summary.reasons[0];
  const reasonColumns: ColumnsType<ReasonRow> = [
    {
      title: t('app_insights.col_reason'),
      key: 'reason',
      render: (_, row) => (
        <HeaderHint
          label={reasonLabel(row.reason)}
          hint={reasonHint(row.reason)}
        />
      ),
    },
    {
      title: t('app_insights.col_count'),
      dataIndex: 'count',
      align: 'right',
      render: (value: number | null) => formatInteger(value),
    },
    {
      title: (
        <HeaderHint
          label={t('app_insights.col_devices')}
          hint={t('app_insights.devices_hint')}
        />
      ),
      key: 'devices',
      align: 'right',
      render: (_, row) => formatInteger(devices.reasons.get(row.reason)),
    },
    {
      title: t('app_insights.col_share'),
      dataIndex: 'percent',
      align: 'right',
      render: formatShare,
    },
    {
      title: (
        <HeaderHint
          label={t('app_insights.col_event_type')}
          hint={t('app_insights.event_type_hint')}
        />
      ),
      key: 'types',
      render: (_, row) => (
        <span className="flex flex-wrap gap-1">
          {Object.entries(row.byType).map(([type, count]) => (
            <Tag key={type}>
              {eventLabel(type as ClientEventType)} {formatInteger(count)}
            </Tag>
          ))}
        </span>
      ),
    },
    {
      title: t('app_insights.col_versions'),
      key: 'versions',
      render: (_, row) => (
        <div className="space-y-1">
          {row.versions.slice(0, 3).map((version) => (
            <div key={version.hash}>
              <VersionLabel hash={version.hash} name={version.name} compact />{' '}
              {formatInteger(version.count)}
            </div>
          ))}
          {row.versions.length > 3 && (
            <span>
              {t('app_insights.more_versions', {
                count: row.versions.length - 3,
              })}
            </span>
          )}
        </div>
      ),
    },
  ];
  return (
    <div className="space-y-4">
      {!!breakdown.error && <InsightsError error={breakdown.error} />}
      <ObservationNotice
        window={breakdown.data?.window}
        updatedAt={breakdown.dataUpdatedAt}
        stale={!!breakdown.error && !!breakdown.data}
      />
      <BreakdownAvailability summary={summary} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Question>{t('app_insights.failures_intro')}</Question>
        <Select
          showSearch
          optionFilterProp="label"
          value={versionFilter}
          onChange={setVersionFilter}
          className="w-64"
          options={[
            { value: ALL, label: t('app_insights.filter_all_versions') },
            ...Array.from(all.versionNames, ([hash, name]) => ({
              value: hash,
              label: `${name ?? t('app_insights.version_deleted')} (${hash.slice(0, 8)})`,
            })),
          ]}
        />
      </div>
      <Spin spinning={breakdown.isLoading}>
        <StatGroup className="grid-cols-2 lg:grid-cols-4">
          <Stat
            label={t('app_insights.failure_events', { days })}
            value={formatInteger(hasAvailableDays ? summary.failures : null)}
            hint={t('app_insights.failure_events_hint')}
          />
          <Stat
            label={t('app_insights.failure_devices', { days })}
            value={formatInteger(devices.failures)}
            hint={t(
              failureDevices.data?.limited
                ? 'app_insights.failure_devices_limited'
                : 'app_insights.failure_devices_hint',
            )}
          />
          <Stat
            label={t('app_insights.top_reason')}
            value={topReason ? reasonLabel(topReason.reason) : '-'}
            hint={
              topReason
                ? t('app_insights.top_reason_hint', {
                    percent: formatShare(topReason.percent),
                  })
                : emptyText
            }
          />
          <Stat
            label={t('app_insights.worst_os')}
            value={highest?.key ?? '-'}
            hint={
              highest ? (
                <ReportShare
                  part={
                    highest.counts.download_fail + highest.counts.patch_fail
                  }
                  total={highest.failureSamples}
                />
              ) : hasAvailableDays ? (
                t('app_insights.no_ranked_os')
              ) : (
                emptyText
              )
            }
          />
        </StatGroup>
      </Spin>
      <Card size="small" title={t('app_insights.reasons_title')}>
        <LoadingOrEmpty
          loading={breakdown.isLoading}
          empty={summary.reasons.length === 0}
          emptyText={emptyText}
        >
          <Table
            size="small"
            rowKey="reason"
            dataSource={summary.reasons}
            columns={reasonColumns}
            pagination={summary.reasons.length > 10 ? { pageSize: 10 } : false}
            scroll={{ x: 'max-content' }}
          />
        </LoadingOrEmpty>
        <Footnote>{t('app_insights.reasons_footnote')}</Footnote>
      </Card>
      <Card size="small" title={t('app_insights.os_title')}>
        <DimensionTable
          rows={summary.os}
          emptyText={emptyText}
          keyTitle={t('app_insights.col_os')}
          labelOf={(key) => key}
          devices={devices.os}
        />
      </Card>
      <Card size="small" title={t('app_insights.carrier_events_title')}>
        {versionFilter === ALL ? (
          <DimensionTable
            rows={summary.carriers}
            emptyText={emptyText}
            keyTitle={t('app_insights.carriers_title')}
            labelOf={carrierLabel}
          />
        ) : (
          <EmptyState>{t('app_insights.carrier_no_version_filter')}</EmptyState>
        )}
      </Card>
      <Footnote>{t('app_insights.breakdown_footnote')}</Footnote>
      <Footnote>{t('app_insights.devices_footnote')}</Footnote>
    </div>
  );
};

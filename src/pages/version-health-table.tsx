import { useQuery } from '@tanstack/react-query';
import { Button, Table } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StatusText } from '@/components/status-text';
import { TablePanel } from '@/components/table-panel';
import { HeaderHint } from '@/pages/app-insights/shared';
import { api } from '@/services/api';
import { formatPercent } from '@/utils/format';
import { metricsKeys } from '@/utils/query-keys';
import { RollbackCauses } from './version-health-diagnosis';
import {
  diagnosesFor,
  diagnosisDays,
  endsBeforeToday,
  isRollbackElevated,
  type RollbackDiagnosisVersion,
} from './version-health-diagnosis.logic';
import { ClientErrorDrawer } from './version-health-errors';
import {
  EVENT_TYPES,
  type EventType,
  FAIL_TYPES,
  type VersionHealthRow,
} from './version-health.logic';

const rowKeyOf = (row: VersionHealthRow) =>
  `${row.version}:${row.packageVersion}`;

const RollbackRate = ({ rate }: { rate: number | null }) => {
  const label = formatPercent(rate);
  if (rate !== null && rate >= 0.5) {
    return <StatusText tone="error">{label}</StatusText>;
  }
  if (rate !== null && rate >= 0.1) {
    return <StatusText tone="warning">{label}</StatusText>;
  }
  return label;
};

/** Health by version, with the possible causes of an elevated rollback rate */
export const VersionHealthTable = ({
  appKey,
  appId,
  start,
  end,
  rows,
  eventTypeLabels,
}: {
  appKey: string;
  appId?: number;
  /** Start of the range on screen */
  start: string;
  end: string;
  rows: VersionHealthRow[];
  eventTypeLabels: Record<EventType, string>;
}) => {
  const { t } = useTranslation();
  const [openRows, setOpenRows] = useState<readonly string[]>([]);
  const [issueId, setIssueId] = useState<number>();

  const days = diagnosisDays(start);
  // An extra on top of the table: servers without this endpoint answer 404,
  // and any failure only means no causes are offered.
  const diagnosis = useQuery({
    queryKey: metricsKeys.rollbackDiagnosis(appKey, days),
    queryFn: () => api.getRollbackDiagnosis({ appKey, days }),
    enabled: rows.some(isRollbackElevated),
    retry: false,
  });
  const diagnosesByRow = useMemo(() => {
    const byRow = new Map<string, RollbackDiagnosisVersion[]>();
    for (const row of rows) {
      const diagnoses = diagnosesFor(diagnosis.data, row);
      if (diagnoses.length > 0) {
        byRow.set(rowKeyOf(row), diagnoses);
      }
    }
    return byRow;
  }, [diagnosis.data, rows]);

  const toggleRow = (key: string) =>
    setOpenRows((open) =>
      open.includes(key) ? open.filter((item) => item !== key) : [...open, key],
    );

  const columns: ColumnsType<VersionHealthRow> = [
    {
      title: t('version_health.column_version'),
      dataIndex: 'version',
      key: 'version',
      // A fixed column also keeps the expanded row as wide as the visible
      // table instead of the scrolled one
      fixed: 'left',
      ellipsis: true,
      width: 140,
    },
    {
      title: t('version_health.column_package_version'),
      dataIndex: 'packageVersion',
      key: 'packageVersion',
      ellipsis: true,
      width: 140,
      render: (packageVersion: string) =>
        packageVersion === 'unknown'
          ? t('version_health.unknown_package_version')
          : packageVersion,
    },
    ...EVENT_TYPES.map((type) => ({
      title:
        type === 'rollback' ? (
          <HeaderHint
            label={eventTypeLabels[type]}
            hint={t('version_health.rollback_hint')}
          />
        ) : (
          eventTypeLabels[type]
        ),
      key: type,
      align: 'right' as const,
      width: 110,
      render: (_: unknown, row: VersionHealthRow) => {
        const count = row.counts[type];
        if (count > 0 && FAIL_TYPES.has(type)) {
          return <span className="text-red-500">{count}</span>;
        }
        return count;
      },
    })),
    {
      title: (
        <HeaderHint
          label={t('version_health.blocked')}
          hint={t('version_health.blocked_hint')}
        />
      ),
      dataIndex: 'blocked',
      key: 'blocked',
      align: 'right',
      width: 130,
    },
    {
      title: (
        <HeaderHint
          label={t('version_health.column_rollback_rate')}
          hint={t('version_health.rollback_hint')}
        />
      ),
      key: 'rollbackRate',
      align: 'right',
      width: 140,
      render: (_, row) => {
        const key = rowKeyOf(row);
        return (
          <>
            <RollbackRate rate={row.rollbackRate} />
            {diagnosesByRow.has(key) && (
              <div>
                <Button
                  type="link"
                  size="small"
                  className="px-0!"
                  aria-label={t('version_health.causes_for', {
                    version: row.version,
                    packageVersion: row.packageVersion,
                  })}
                  aria-expanded={openRows.includes(key)}
                  onClick={() => toggleRow(key)}
                >
                  {t('version_health.causes')}
                </Button>
              </div>
            )}
          </>
        );
      },
    },
    {
      title: t('version_health.column_download_fail_rate'),
      key: 'downloadFailRate',
      align: 'right',
      width: 130,
      render: (_, row) => formatPercent(row.downloadFailRate),
    },
  ];

  return (
    <>
      <TablePanel title={t('version_health.table_title')}>
        <Table
          size="small"
          rowKey={rowKeyOf}
          columns={columns}
          dataSource={rows}
          pagination={false}
          locale={{ emptyText: t('version_health.no_data') }}
          scroll={{ x: 'max-content' }}
          expandable={{
            // The link in the rollback rate cell opens the row
            showExpandColumn: false,
            expandedRowKeys: openRows.filter((key) => diagnosesByRow.has(key)),
            expandedRowRender: (row) => (
              <RollbackCauses
                diagnoses={diagnosesByRow.get(rowKeyOf(row)) ?? []}
                window={diagnosis.data?.window}
                untilToday={endsBeforeToday(end)}
                onOpenIssue={appId === undefined ? undefined : setIssueId}
              />
            ),
          }}
        />
        {diagnosis.data?.truncated && (
          <div className="px-4 py-2.5 text-text-tertiary text-xs">
            {t('version_health.causes_truncated')}
          </div>
        )}
      </TablePanel>
      <ClientErrorDrawer
        appId={appId}
        issueId={issueId}
        onClose={() => setIssueId(undefined)}
      />
    </>
  );
};

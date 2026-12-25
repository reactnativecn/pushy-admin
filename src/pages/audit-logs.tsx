import {
  DownloadOutlined,
  EyeOutlined,
  SearchOutlined,
} from '@ant-design/icons';
import {
  Alert,
  Button,
  DatePicker,
  Descriptions,
  Drawer,
  Input,
  message,
  Popover,
  Select,
  Space,
  Table,
  Tag,
  Typography,
} from 'antd';
import type { ColumnType } from 'antd/lib/table';
import type { Dayjs } from 'dayjs';
import { useTranslation } from 'react-i18next';
import { CodeBlock } from '@/components/code-block';
import { PageContainer } from '@/components/page-container';
import { StatusText } from '@/components/status-text';
import { TablePanel } from '@/components/table-panel';
import type { AuditLog } from '@/types';
import { downloadCsv } from '@/utils/csv';
import dayjs from '@/utils/dayjs';
import { DATE_TIME_SECONDS_FORMAT, formatDateTime } from '@/utils/format';
import { patchSearchParams } from '@/utils/helper';
import { useAuditLogs } from '@/utils/hooks';
import {
  getTablePagination,
  usePageClamp,
  useUrlTableState,
} from '@/utils/table-state';
import {
  type AuditFilters,
  buildAuditCsvRow,
  getActionLabel,
  getActionMap,
  getActionOptions,
  getActorLabel,
  getActorOptions,
  getApiTokenLabel,
  getApiTokenOptions,
  getAuditCsvHeader,
  getDateRangePatch,
  getPreviewData,
  getStatusFilterOptions,
  getUserAgentSummary,
  isAuditDateDisabled,
  isMemberAction,
  matchesAuditFilters,
  parseDateRange,
  parseStatusFilter,
} from './audit-logs.logic';

const { RangePicker } = DatePicker;
const { Paragraph, Text } = Typography;

// CLI 只显示一行版本；浏览器分浏览器 / 系统两行
const UserAgentLines = ({ userAgent }: { userAgent: string }) => {
  const { browser, os } = getUserAgentSummary(userAgent);
  return (
    <div>
      <div>{browser}</div>
      {os !== '-' && <div>{os}</div>}
    </div>
  );
};

const AuditLogs = () => {
  const { t } = useTranslation();
  const tableState = useUrlTableState({ searchParam: 'query' });
  const {
    searchParams,
    setSearchParams,
    isMobile,
    searchQuery,
    searchInput,
    setSearchInput,
    handleTableChange,
  } = tableState;

  const selectedAction = searchParams.get('action') ?? undefined;
  const selectedApiToken = searchParams.get('apiKey') ?? undefined;
  const selectedActor = searchParams.get('actor') ?? undefined;
  const statusFilter = parseStatusFilter(searchParams.get('status'));
  const dateRange = parseDateRange(searchParams);
  const selectedLogId = searchParams.get('logId');

  const statusFilterOptions = getStatusFilterOptions(t);
  const actionMap = getActionMap(t);
  const actionOptions = getActionOptions(actionMap);

  // 日期范围交给服务端,这样缩小范围就能看到被条数上限挡在外面的旧日志
  const { auditLogs, total, isLoading, isPlaceholderData } = useAuditLogs({
    startDate: dateRange?.[0]?.startOf('day').toISOString(),
    endDate: dateRange?.[1]?.endOf('day').toISOString(),
  });
  const isCapped = total > auditLogs.length;
  const apiTokenOptions = getApiTokenOptions(auditLogs, selectedApiToken);
  const actorOptions = getActorOptions(auditLogs, selectedActor);

  const filters: AuditFilters = {
    action: selectedAction,
    status: statusFilter,
    apiToken: selectedApiToken,
    actor: selectedActor,
    query: searchQuery.toLowerCase(),
    dateRange,
  };
  const filteredAuditLogs = auditLogs.filter((log) =>
    matchesAuditFilters(log, filters, actionMap),
  );

  usePageClamp(
    tableState,
    filteredAuditLogs.length,
    !isLoading && !isPlaceholderData,
  );

  const selectedLog = selectedLogId
    ? (auditLogs.find((log) => String(log.id) === selectedLogId) ?? null)
    : null;

  const disabledDate = (current: Dayjs | null) =>
    isAuditDateDisabled(current, dateRange);

  const handleDateRangeChange = (
    dates: [Dayjs | null, Dayjs | null] | null,
  ) => {
    patchSearchParams(setSearchParams, getDateRangePatch(dates));
  };

  const handleExportCsv = () => {
    if (filteredAuditLogs.length === 0) {
      return;
    }

    try {
      downloadCsv(
        `${t('audit_logs.sheet_name')}_${dayjs().format('YYYY-MM-DD_HH-mm-ss')}.csv`,
        [
          getAuditCsvHeader(t),
          ...filteredAuditLogs.map((log) => buildAuditCsvRow(actionMap, log)),
        ],
      );
    } catch (error) {
      message.error(
        `${t('audit_logs.export_failed')}${(error as Error).message}`,
      );
    }
  };

  const columns: ColumnType<AuditLog>[] = [
    {
      title: t('audit_logs.col_time'),
      dataIndex: 'createdAt',
      width: 210,
      render: (createdAt: string) => {
        const date = dayjs(createdAt);
        return (
          <div className="whitespace-nowrap">
            <div>{date.format(DATE_TIME_SECONDS_FORMAT)}</div>
            <Text type="secondary" className="text-xs">
              {date.fromNow()}
            </Text>
          </div>
        );
      },
    },
    {
      title: t('audit_logs.col_actor'),
      width: 200,
      render: (_value, record) => {
        const actorLabel = getActorLabel(record);
        if (!actorLabel) {
          return <Text type="secondary">-</Text>;
        }

        return (
          <div className="min-w-0">
            <div className="truncate" title={record.actor?.email}>
              {actorLabel}
            </div>
            {isMemberAction(record) && (
              <Tag className="mt-1">{t('audit_logs.actor_member_tag')}</Tag>
            )}
          </div>
        );
      },
    },
    {
      title: t('audit_logs.col_action'),
      width: 210,
      render: (_value, record) => {
        const actionLabel = getActionLabel(
          actionMap,
          record.method,
          record.path,
        );
        const isDelete = record.method.toUpperCase() === 'DELETE';
        return (
          <span className={isDelete ? 'text-error' : undefined}>
            {actionLabel}
          </span>
        );
      },
    },
    {
      title: t('audit_logs.col_path'),
      width: 240,
      responsive: ['md'],
      render: (_value, record) => (
        <div className="min-w-0">
          <div className="font-mono text-xs text-gray-500">
            {record.method.toUpperCase()}
          </div>
          <div className="truncate font-mono text-xs" title={record.path}>
            {record.path}
          </div>
        </div>
      ),
    },
    {
      title: t('audit_logs.col_status'),
      dataIndex: 'statusCode',
      width: 90,
      render: (statusCode: string) => {
        const code = Number(statusCode);
        const tone =
          code >= 500
            ? 'error'
            : code >= 400
              ? 'warning'
              : code >= 200
                ? 'success'
                : 'neutral';
        return <StatusText tone={tone}>{statusCode}</StatusText>;
      },
    },
    {
      title: t('audit_logs.col_payload'),
      responsive: ['lg'],
      width: 320,
      render: (_value, record) => {
        const previewData = getPreviewData(record.data);
        if (!previewData) {
          return <Text type="secondary">-</Text>;
        }

        // Clamp to two wrapped lines; hover shows the full body, and clicking
        // the row opens the detail drawer with the formatted payload
        return (
          <Popover
            placement="topLeft"
            content={
              <pre className="m-0 max-h-80 max-w-[480px] overflow-auto whitespace-pre-wrap break-all text-xs">
                {JSON.stringify(previewData, null, 2)}
              </pre>
            }
          >
            <div className="line-clamp-2 break-all font-mono text-xs">
              {JSON.stringify(previewData)}
            </div>
          </Popover>
        );
      },
    },
    {
      title: t('audit_logs.col_device'),
      dataIndex: 'userAgent',
      responsive: ['xl'],
      width: 220,
      render: (userAgent: string | undefined, record) => {
        const apiToken = getApiTokenLabel(record.apiTokens);
        const hasInfo = userAgent || record.ip || apiToken;
        if (!hasInfo) {
          return <Text type="secondary">-</Text>;
        }

        return (
          <div>
            {userAgent && <UserAgentLines userAgent={userAgent} />}
            {record.ip && (
              <div className="mt-1 text-xs text-gray-500">
                {t('audit_logs.ip_prefix')} {record.ip}
              </div>
            )}
            {apiToken && (
              <div className="mt-1 font-mono text-xs text-gray-500">
                {t('audit_logs.apikey_prefix')}
                {apiToken}
              </div>
            )}
          </div>
        );
      },
    },
    {
      title: t('audit_logs.col_details'),
      key: 'detail',
      width: 90,
      render: (_value, record) => (
        <Button
          type="link"
          className="px-0"
          icon={<EyeOutlined />}
          onClick={(event) => {
            event.stopPropagation();
            patchSearchParams(setSearchParams, { logId: String(record.id) });
          }}
        >
          {t('audit_logs.view')}
        </Button>
      ),
    },
  ];

  return (
    <PageContainer
      title={t('audit_logs.title')}
      description={t('audit_logs.description')}
      extra={
        <Button
          icon={<DownloadOutlined />}
          onClick={handleExportCsv}
          disabled={filteredAuditLogs.length === 0}
        >
          {t('audit_logs.export_excel')}
        </Button>
      }
    >
      {isCapped && (
        <Alert
          type="warning"
          showIcon
          className="mb-4"
          message={t('audit_logs.capped_notice', {
            loaded: auditLogs.length,
            total,
          })}
        />
      )}

      <TablePanel
        toolbar={
          <>
            <Input
              allowClear
              value={searchInput}
              prefix={<SearchOutlined />}
              placeholder={t('audit_logs.search_placeholder')}
              onChange={(event) => setSearchInput(event.target.value)}
              className="w-full md:w-64"
            />
            <Select
              allowClear
              placeholder={t('audit_logs.action_placeholder')}
              options={actionOptions}
              value={selectedAction}
              onChange={(value) => {
                patchSearchParams(setSearchParams, {
                  action: value,
                  page: '1',
                });
              }}
              className="w-full md:w-52"
            />
            <Select
              allowClear
              showSearch
              optionFilterProp="label"
              placeholder={t('audit_logs.actor_placeholder')}
              options={actorOptions}
              value={selectedActor}
              onChange={(value) => {
                patchSearchParams(setSearchParams, {
                  actor: value,
                  page: '1',
                });
              }}
              className="w-full md:w-52"
            />
            <Select
              allowClear
              showSearch
              optionFilterProp="label"
              placeholder={t('audit_logs.apikey_placeholder')}
              options={apiTokenOptions}
              value={selectedApiToken}
              onChange={(value) => {
                patchSearchParams(setSearchParams, {
                  apiKey: value,
                  page: '1',
                });
              }}
              className="w-full md:w-52"
            />
            <Select
              value={statusFilter}
              options={statusFilterOptions}
              onChange={(value) => {
                patchSearchParams(setSearchParams, {
                  status: value === 'all' ? undefined : value,
                  page: '1',
                });
              }}
              className="w-full md:w-44"
            />
            <RangePicker
              className="w-full md:w-auto"
              value={dateRange}
              onChange={handleDateRangeChange}
              format="YYYY-MM-DD"
              placeholder={[
                t('audit_logs.start_date'),
                t('audit_logs.end_date'),
              ]}
              allowClear
              disabledDate={disabledDate}
            />
            <span className="text-sm text-text-tertiary md:ml-auto">
              {t('audit_logs.matching_logs', {
                filtered: filteredAuditLogs.length,
                total: auditLogs.length,
              })}
            </span>
          </>
        }
      >
        <Table
          rowKey="id"
          columns={columns}
          dataSource={filteredAuditLogs}
          loading={isLoading}
          onChange={handleTableChange}
          pagination={getTablePagination(
            tableState,
            filteredAuditLogs.length,
            (count) => t('audit_logs.records_count', { count }),
          )}
          size={isMobile ? 'small' : 'middle'}
          scroll={{ x: isMobile ? 860 : 1240 }}
          onRow={(record) => ({
            className: 'cursor-pointer',
            onClick: () => {
              patchSearchParams(setSearchParams, { logId: String(record.id) });
            },
          })}
        />
      </TablePanel>

      <Drawer
        title={
          selectedLog
            ? t('audit_logs.detail_title', { id: selectedLog.id })
            : t('audit_logs.detail_title_default')
        }
        width={isMobile ? '100%' : 720}
        open={Boolean(selectedLog)}
        onClose={() => patchSearchParams(setSearchParams, { logId: undefined })}
      >
        {selectedLog && (
          <Space direction="vertical" size="large" className="w-full">
            <Descriptions
              bordered
              column={1}
              size="small"
              items={[
                {
                  key: 'time',
                  label: t('audit_logs.detail_time'),
                  children: formatDateTime(selectedLog.createdAt, {
                    seconds: true,
                  }),
                },
                {
                  key: 'action',
                  label: t('audit_logs.detail_action'),
                  children: getActionLabel(
                    actionMap,
                    selectedLog.method,
                    selectedLog.path,
                  ),
                },
                {
                  key: 'method',
                  label: t('audit_logs.detail_method'),
                  children: selectedLog.method.toUpperCase(),
                },
                {
                  key: 'path',
                  label: t('audit_logs.detail_path'),
                  children: (
                    <Paragraph className="!mb-0 font-mono" copyable>
                      {selectedLog.path}
                    </Paragraph>
                  ),
                },
                {
                  key: 'status',
                  label: t('audit_logs.detail_status'),
                  children: selectedLog.statusCode,
                },
                {
                  key: 'actor',
                  label: t('audit_logs.col_actor'),
                  children: selectedLog.actor
                    ? `${getActorLabel(selectedLog)}${selectedLog.actor.name ? ` (${selectedLog.actor.email})` : ''}`
                    : '-',
                },
                {
                  key: 'ip',
                  label: t('audit_logs.detail_ip'),
                  children: selectedLog.ip || '-',
                },
                {
                  key: 'apiToken',
                  label: t('audit_logs.detail_apikey'),
                  children: getApiTokenLabel(selectedLog.apiTokens) || '-',
                },
              ]}
            />

            <div>
              <div className="mb-2 font-medium">
                {t('audit_logs.detail_payload')}
              </div>
              <CodeBlock className="max-h-96">
                {JSON.stringify(
                  getPreviewData(selectedLog.data) ?? {},
                  null,
                  2,
                )}
              </CodeBlock>
            </div>

            <div>
              <div className="mb-2 font-medium">
                {t('audit_logs.detail_ua')}
              </div>
              <CodeBlock>{selectedLog.userAgent || '-'}</CodeBlock>
            </div>
          </Space>
        )}
      </Drawer>
    </PageContainer>
  );
};

export const Component = AuditLogs;

import {
  CloudUploadOutlined,
  ReloadOutlined,
  SyncOutlined,
} from '@ant-design/icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  Button,
  Card,
  message,
  Modal,
  Popconfirm,
  Select,
  Space,
  Table,
  Tag,
  Tooltip,
  Typography,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { DEPLOY_STATUS_LABEL_KEY } from '@/constants/i18n-keys';
import { adminApi, type NodeTelemetrySnapshot } from '@/services/admin-api';
import type { SystemDeployStatus } from '@/types';
import { formatBytes, formatDateTime } from '@/utils/format';
import { useAdminWriteAccess } from '@/utils/hooks';
import { serviceStatusKeys } from '@/utils/query-keys';
import {
  buildInstanceRows,
  getNodeVersion,
  type InstanceRow,
  isDeployBusy,
  pickNodeDeployStatus,
} from './instances-panel.logic';
import {
  formatUptime,
  SERVICE_STATUS_AGGREGATOR_BASE_URL,
  type ServiceStatusTarget,
} from './metrics';

const { Text } = Typography;

const ROLE_COLORS: Record<string, string> = {
  server: 'blue',
  worker: 'purple',
  'fc-worker': 'geekblue',
};

export function InstancesPanel({
  nodeSnapshot,
  target,
}: {
  nodeSnapshot?: NodeTelemetrySnapshot;
  target: ServiceStatusTarget;
}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { canWrite } = useAdminWriteAccess();
  const [updateModalOpen, setUpdateModalOpen] = useState(false);
  const [selectedVersion, setSelectedVersion] = useState<string | null>(null);

  const npmQuery = useQuery({
    queryKey: serviceStatusKeys.npm(),
    queryFn: () =>
      adminApi.getSystemNpmInfo(SERVICE_STATUS_AGGREGATOR_BASE_URL),
    refetchInterval: 60_000,
  });
  const latestVersion = npmQuery.data?.distTags?.latest;

  const rows = useMemo(
    () =>
      buildInstanceRows({
        data: nodeSnapshot?.instances,
        deployStatuses: nodeSnapshot?.deployStatuses,
      }),
    [nodeSnapshot],
  );
  const nodeVersion = getNodeVersion(rows);
  const nodeDeployStatus = useMemo(() => pickNodeDeployStatus(rows), [rows]);
  const nodeDeployBusy = isDeployBusy(nodeDeployStatus);

  const renderDeployTooltip = (status: SystemDeployStatus) => (
    <>
      <div>
        {t(DEPLOY_STATUS_LABEL_KEY[status.status])} · {status.action}
        {status.version ? ` → ${status.version}` : ''}
      </div>
      {status.message && <div>{status.message}</div>}
      <div>{formatDateTime(status.updatedAt, { seconds: true })}</div>
    </>
  );

  const restartMutation = useMutation({
    mutationFn: (instanceId: string) =>
      adminApi.restartInstance({ instanceId, baseUrl: target.baseUrl }),
    onSuccess: () => {
      message.success(t('admin_deploy.command_queued'));
      queryClient.invalidateQueries({
        queryKey: serviceStatusKeys.nodeSnapshots(),
      });
    },
  });

  const updateMutation = useMutation({
    mutationFn: (version: string) =>
      adminApi.updateNode({ version, baseUrl: target.baseUrl }),
    onSuccess: () => {
      message.success(t('admin_deploy.command_queued'));
      setUpdateModalOpen(false);
      queryClient.invalidateQueries({
        queryKey: serviceStatusKeys.nodeSnapshots(),
      });
    },
  });

  const versionOptions = useMemo(
    () =>
      (npmQuery.data?.versions ?? []).map((entry) => ({
        value: entry.version,
        label: (
          <Space>
            <span>{entry.version}</span>
            {entry.version === latestVersion && <Tag color="green">latest</Tag>}
            {nodeVersion && entry.version === nodeVersion && (
              <Tag>{t('admin_deploy.current_tag')}</Tag>
            )}
            <Text type="secondary" className="text-xs">
              {formatDateTime(entry.publishedAt, { seconds: true })}
            </Text>
          </Space>
        ),
      })),
    [npmQuery.data, latestVersion, nodeVersion, t],
  );

  const openUpdateModal = () => {
    setSelectedVersion(latestVersion ?? null);
    setUpdateModalOpen(true);
  };

  const columns: ColumnsType<InstanceRow> = [
    {
      title: t('admin_deploy.col_instance'),
      key: 'instance',
      render: (_, row) => (
        <Space direction="vertical" size={0}>
          <Space size={4}>
            <Tag color={ROLE_COLORS[row.role] ?? 'default'}>{row.role}</Tag>
            <Text strong>{row.hostname}</Text>
          </Space>
          <Text type="secondary" className="text-xs">
            pid {row.pid}
          </Text>
        </Space>
      ),
    },
    {
      title: t('admin_deploy.col_version'),
      key: 'version',
      render: (_, row) => {
        const isLatest = latestVersion && row.version === latestVersion;
        return (
          <Space direction="vertical" size={0}>
            <Tooltip title={`commit ${row.commit.slice(0, 8)}`}>
              <Tag
                color={
                  isLatest ? 'green' : latestVersion ? 'orange' : 'default'
                }
              >
                {row.version}
              </Tag>
            </Tooltip>
            {!isLatest && latestVersion && (
              <Text type="secondary" className="text-xs">
                {t('admin_deploy.latest_hint', { version: latestVersion })}
              </Text>
            )}
          </Space>
        );
      },
    },
    {
      title: t('admin_deploy.col_uptime'),
      key: 'uptime',
      responsive: ['md'],
      render: (_, row) => (
        <Tooltip title={formatDateTime(row.startTime, { seconds: true })}>
          <span>{formatUptime(row.uptimeSeconds)}</span>
        </Tooltip>
      ),
    },
    {
      title: t('admin_deploy.col_resources'),
      key: 'resources',
      responsive: ['lg'],
      render: (_, row) => (
        <Space direction="vertical" size={0}>
          <Text className="text-xs">
            RSS {formatBytes(row.memory.rss)} · Heap{' '}
            {formatBytes(row.memory.heapUsed)}/
            {formatBytes(row.memory.heapTotal)}
          </Text>
          <Text className="text-xs">
            CPU: {row.cpuPercent === null ? '-' : `${row.cpuPercent}%`} · load{' '}
            {row.system.loadavg?.[0] ?? '-'}
          </Text>
        </Space>
      ),
    },
    {
      title: t('admin_deploy.col_current_task'),
      key: 'task',
      responsive: ['md'],
      render: (_, row) => {
        const worker = row.extra?.worker;
        if (!worker) {
          return '-';
        }
        const { currentTask, counters } = worker;
        return (
          <Space direction="vertical" size={0}>
            {currentTask ? (
              <Tooltip
                title={`${currentTask.fromHash} → ${currentTask.toHash}`}
              >
                <Tag color="processing" icon={<SyncOutlined spin />}>
                  #{currentTask.id} {currentTask.type}
                </Tag>
              </Tooltip>
            ) : (
              <Text type="secondary">{t('admin_deploy.idle')}</Text>
            )}
            <Text type="secondary" className="text-xs">
              {t('admin_deploy.task_counters', {
                processed: counters.processed,
                retry: counters.retry,
                failed: counters.failed,
              })}
            </Text>
          </Space>
        );
      },
    },
    {
      title: t('admin_deploy.col_action'),
      key: 'action',
      render: (_, row) => {
        const status = row.deployStatus;
        const busy = isDeployBusy(status);
        const button = (
          <Tooltip title={status ? renderDeployTooltip(status) : undefined}>
            <Button
              size="small"
              icon={busy ? undefined : <ReloadOutlined />}
              loading={busy}
              danger={status?.status === 'failed'}
              disabled={!canWrite || restartMutation.isPending}
            >
              {busy
                ? t(DEPLOY_STATUS_LABEL_KEY[status.status])
                : t('admin_deploy.restart')}
            </Button>
          </Tooltip>
        );
        // 只读管理员仍能看到部署状态，但按钮不可点
        if (!canWrite) return button;
        return (
          <Popconfirm
            title={t('admin_deploy.restart_confirm', { id: row.id })}
            onConfirm={() => restartMutation.mutate(row.id)}
            disabled={busy}
          >
            {button}
          </Popconfirm>
        );
      },
    },
  ];

  return (
    <Card
      size="small"
      className="mb-4"
      title={t('admin_deploy.title')}
      extra={
        <Space size="middle" wrap>
          <span>
            <Text type="secondary">{t('admin_deploy.npm_latest')}: </Text>
            {latestVersion ? <Tag color="green">{latestVersion}</Tag> : '-'}
          </span>
          <Tooltip
            title={
              nodeDeployStatus
                ? renderDeployTooltip(nodeDeployStatus)
                : undefined
            }
          >
            <Button
              size="small"
              type="primary"
              icon={nodeDeployBusy ? undefined : <CloudUploadOutlined />}
              loading={nodeDeployBusy || updateMutation.isPending}
              danger={nodeDeployStatus?.status === 'failed'}
              onClick={openUpdateModal}
              disabled={!canWrite || rows.length === 0}
            >
              {nodeDeployBusy
                ? t(DEPLOY_STATUS_LABEL_KEY[nodeDeployStatus.status])
                : t('admin_deploy.update')}
            </Button>
          </Tooltip>
        </Space>
      }
    >
      {npmQuery.isError && (
        <Alert
          className="mb-2"
          type="warning"
          showIcon
          message={t('admin_deploy.npm_unavailable')}
        />
      )}
      {!nodeSnapshot && (
        <Alert
          className="mb-2"
          type="error"
          showIcon
          message={t('admin_deploy.instances_unavailable')}
        />
      )}
      <Table
        dataSource={rows}
        columns={columns}
        rowKey="id"
        size="small"
        pagination={false}
        scroll={{ x: 800 }}
        locale={{ emptyText: t('admin_deploy.no_instances') }}
      />

      <Modal
        title={t('admin_deploy.update_modal_title', { node: target.label })}
        open={updateModalOpen}
        onCancel={() => setUpdateModalOpen(false)}
        okText={t('admin_deploy.update_confirm')}
        okButtonProps={{
          disabled: !selectedVersion,
          loading: updateMutation.isPending,
        }}
        onOk={() => {
          if (selectedVersion) {
            updateMutation.mutate(selectedVersion);
          }
        }}
      >
        <Space direction="vertical" className="w-full">
          <Text type="secondary">
            {t('admin_deploy.current_version')}:{' '}
            <Text code>{nodeVersion ?? '-'}</Text>
          </Text>
          <Select
            className="w-full"
            placeholder={t('admin_deploy.select_version')}
            value={selectedVersion}
            onChange={setSelectedVersion}
            options={versionOptions}
            showSearch
            optionFilterProp="value"
          />
          <Alert type="info" showIcon message={t('admin_deploy.update_hint')} />
        </Space>
      </Modal>
    </Card>
  );
}

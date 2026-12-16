import { SwapOutlined } from '@ant-design/icons';
import { useQuery } from '@tanstack/react-query';
import {
  Button,
  Card,
  message,
  Popconfirm,
  Space,
  Table,
  Tag,
  Typography,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import dayjs from 'dayjs';
import { useTranslation } from 'react-i18next';
import { api } from '@/services/api';
import {
  useAcceptAppTransfer,
  useCancelAppTransfer,
} from '@/services/mutations';
import type { AppTransfer } from '@/types';
import { appTransferKeys } from '@/utils/query-keys';
import { useIsMobile } from '@/utils/responsive';
import { formatTransferApp, formatTransferParty } from './app-transfer.logic';

const ignoreHandled = () => {
  // The MutationCache default already toasted the failure.
};

/**
 * Pending app ownership transfers: incoming ones (addressed to the signed-in
 * user personally) can be accepted or declined, outgoing ones withdrawn.
 */
export function AppTransfersCard() {
  const { t } = useTranslation();
  const isMobile = useIsMobile();
  const { data, isLoading } = useQuery({
    queryKey: appTransferKeys.all(),
    queryFn: api.listAppTransfers,
  });
  const accept = useAcceptAppTransfer();
  const cancel = useCancelAppTransfer();

  const columns: ColumnsType<AppTransfer> = [
    {
      title: t('app_transfer.col_app'),
      key: 'app',
      render: (_, record) => (
        <Space direction="vertical" size={0}>
          <span>{formatTransferApp(record.app)}</span>
          {record.app.platform && (
            <Typography.Text type="secondary" className="text-xs">
              {record.app.platform}
            </Typography.Text>
          )}
        </Space>
      ),
    },
    {
      title: t('app_transfer.col_direction'),
      key: 'direction',
      width: 110,
      render: (_, record) =>
        record.incoming ? (
          <Tag color="blue">{t('app_transfer.incoming')}</Tag>
        ) : (
          <Tag>{t('app_transfer.outgoing')}</Tag>
        ),
    },
    {
      title: t('app_transfer.col_counterparty'),
      key: 'counterparty',
      render: (_, record) => (
        <Typography.Text>
          {formatTransferParty(record.incoming ? record.from : record.to)}
        </Typography.Text>
      ),
    },
    {
      title: t('app_transfer.col_expires'),
      key: 'expiresAt',
      width: 160,
      responsive: ['md'],
      render: (_, record) => dayjs(record.expiresAt).format('YYYY-MM-DD HH:mm'),
    },
    {
      title: t('members.col_actions'),
      key: 'actions',
      width: 180,
      render: (_, record) =>
        record.incoming ? (
          <Space>
            <Popconfirm
              title={t('app_transfer.accept_confirm', {
                app: formatTransferApp(record.app),
                from: formatTransferParty(record.from),
              })}
              onConfirm={() =>
                accept
                  .mutateAsync(record.id)
                  .then(() => {
                    message.success(t('app_transfer.accept_success'));
                  })
                  .catch(ignoreHandled)
              }
            >
              <Button type="primary" size="small">
                {t('app_transfer.accept')}
              </Button>
            </Popconfirm>
            <Popconfirm
              title={t('app_transfer.decline_confirm')}
              onConfirm={() =>
                cancel
                  .mutateAsync(record.id)
                  .then(() => {
                    message.success(t('app_transfer.decline_success'));
                  })
                  .catch(ignoreHandled)
              }
            >
              <Button danger size="small">
                {t('app_transfer.decline')}
              </Button>
            </Popconfirm>
          </Space>
        ) : (
          <Popconfirm
            title={t('app_transfer.cancel_confirm')}
            onConfirm={() =>
              cancel
                .mutateAsync(record.id)
                .then(() => {
                  message.success(t('app_transfer.cancel_success'));
                })
                .catch(ignoreHandled)
            }
          >
            <Button size="small">{t('app_transfer.cancel_request')}</Button>
          </Popconfirm>
        ),
    },
  ];

  return (
    <Card
      title={
        <Space>
          <SwapOutlined />
          {t('app_transfer.card_title')}
        </Space>
      }
    >
      <Table
        rowKey="id"
        size={isMobile ? 'small' : 'middle'}
        loading={isLoading}
        columns={columns}
        dataSource={data?.data ?? []}
        pagination={false}
        locale={{ emptyText: t('app_transfer.empty') }}
      />
    </Card>
  );
}

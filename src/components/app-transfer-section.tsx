import { SwapOutlined } from '@ant-design/icons';
import { useQuery } from '@tanstack/react-query';
import {
  Alert,
  Button,
  Form,
  Input,
  message,
  Modal,
  Popconfirm,
  Space,
  Typography,
} from 'antd';
import dayjs from 'dayjs';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '@/services/api';
import {
  useCancelAppTransfer,
  useInitiateAppTransfer,
} from '@/services/mutations';
import { getWorkspaceAccountId } from '@/services/workspace';
import { appTransferKeys } from '@/utils/query-keys';
import {
  canInitiateAppTransfer,
  findOutgoingTransfer,
  formatTransferParty,
  isTransferConfirmed,
} from './app-transfer.logic';

type TransferFormValues = { email: string; confirmName: string };

/**
 * The "Transfer app" row of the app settings dialog. Owner only: inside
 * someone else's workspace it renders nothing, matching the server rule.
 */
export function AppTransferSection({
  appId,
  appName,
  blocked,
}: {
  appId: number;
  appName: string;
  /** 被平台停用的应用不能转移 */
  blocked?: boolean;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [form] = Form.useForm<TransferFormValues>();
  const confirmName = Form.useWatch('confirmName', form) ?? '';
  const ownAccount = canInitiateAppTransfer(getWorkspaceAccountId());
  const initiate = useInitiateAppTransfer();
  const cancel = useCancelAppTransfer();
  const { data } = useQuery({
    queryKey: appTransferKeys.all(),
    queryFn: api.listAppTransfers,
    enabled: ownAccount,
  });

  if (!ownAccount) {
    return null;
  }
  const pending = findOutgoingTransfer(data?.data, appId);

  return (
    <Form.Item label={t('app_transfer.section_title')} layout="vertical">
      {pending ? (
        <Space direction="vertical" className="w-full">
          <Alert
            type="info"
            showIcon
            message={t('app_transfer.pending_to', {
              target: formatTransferParty(pending.to),
              expiresAt: dayjs(pending.expiresAt).format('YYYY-MM-DD HH:mm'),
            })}
          />
          <Popconfirm
            title={t('app_transfer.cancel_confirm')}
            onConfirm={() =>
              cancel
                .mutateAsync(pending.id)
                .then(() => {
                  message.success(t('app_transfer.cancel_success'));
                })
                .catch(() => {
                  // The MutationCache default already toasted the failure.
                })
            }
          >
            <Button loading={cancel.isPending}>
              {t('app_transfer.cancel_request')}
            </Button>
          </Popconfirm>
        </Space>
      ) : (
        <Space direction="vertical">
          <Typography.Text type="secondary">
            {t('app_transfer.section_hint')}
          </Typography.Text>
          <Button
            icon={<SwapOutlined />}
            disabled={blocked}
            onClick={() => setOpen(true)}
          >
            {t('app_transfer.transfer_button')}
          </Button>
        </Space>
      )}
      <Modal
        title={t('app_transfer.modal_title', { app: appName })}
        open={open}
        onCancel={() => setOpen(false)}
        onOk={() => form.submit()}
        okText={t('app_transfer.submit')}
        okButtonProps={{
          danger: true,
          disabled: !isTransferConfirmed(confirmName, appName),
        }}
        confirmLoading={initiate.isPending}
        destroyOnHidden
      >
        <Alert
          type="warning"
          showIcon
          className="!mb-4"
          message={t('app_transfer.warning')}
        />
        <Form
          form={form}
          layout="vertical"
          preserve={false}
          onFinish={(values) =>
            initiate
              .mutateAsync({ appId, email: values.email.trim() })
              .then(() => {
                message.success(t('app_transfer.initiate_success'));
                setOpen(false);
              })
              .catch(() => {
                // The MutationCache default already toasted the failure.
              })
          }
        >
          <Form.Item
            name="email"
            label={t('app_transfer.target_email')}
            extra={t('app_transfer.target_email_hint')}
            rules={[{ required: true, type: 'email', max: 100 }]}
          >
            <Input placeholder="user@example.com" autoComplete="off" />
          </Form.Item>
          <Form.Item
            name="confirmName"
            label={t('app_transfer.confirm_label', { app: appName })}
            rules={[{ required: true }]}
          >
            <Input autoComplete="off" />
          </Form.Item>
        </Form>
      </Modal>
    </Form.Item>
  );
}

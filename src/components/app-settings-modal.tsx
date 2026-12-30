import { DeleteOutlined } from '@ant-design/icons';
import { useQuery } from '@tanstack/react-query';
import {
  Button,
  Form,
  Input,
  message,
  Modal,
  Spin,
  Switch,
  Typography,
} from 'antd';
import { useEffect, useEffectEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { AppTransferSection } from '@/components/app-transfer-section';
import { IgnoreCheckHelp } from '@/components/ignore-check-help';
import { rootRouterPath, router } from '@/router';
import { api } from '@/services/api';
import { useDeleteApp, useUpdateApp } from '@/services/mutations';
import type { App } from '@/types';
import { useUserInfo } from '@/utils/hooks';
import { notifyError } from '@/utils/notify-error';
import { appKeys } from '@/utils/query-keys';
import type { useModalWidth } from '@/utils/responsive';

export interface AppSettingsTarget {
  id: number;
  name?: string;
  appKey?: string | null;
  downloadUrl?: string | null;
  status?: string | null;
  ignoreBuildTime?: 'enabled' | 'disabled' | null;
}

type AppSettingsFormValues = Pick<
  App,
  'appKey' | 'downloadUrl' | 'ignoreBuildTime' | 'name' | 'status'
>;

/** 每次打开都是一个新对象，连续两次打开同一个应用也能触发。 */
export interface AppSettingsRequest {
  app: AppSettingsTarget;
  /** 由页面算好传入：这个组件首次挂载时还拿不到屏幕断点，会误判成手机。 */
  width: ReturnType<typeof useModalWidth>;
}

export interface AppSettingsHostProps {
  request: AppSettingsRequest;
}

/** 收到新的 request 就弹出设置。页面里通过 use-app-settings-modal 使用。 */
export function AppSettingsHost({ request }: AppSettingsHostProps) {
  const { t } = useTranslation();
  const [modal, contextHolder] = Modal.useModal();
  const [form] = Form.useForm<AppSettingsFormValues>();
  const updateApp = useUpdateApp();

  const openAppSettings = useEffectEvent(
    ({ app, width }: AppSettingsRequest) => {
      form.resetFields();
      form.setFieldsValue(normalizeAppSettings(app));
      modal.confirm({
        title: t('app_settings_modal.title'),
        icon: null,
        closable: true,
        maskClosable: true,
        width,
        content: (
          <AppSettingsModalContent
            appId={app.id}
            form={form}
            initialApp={app}
          />
        ),
        async onOk() {
          try {
            const values = form.getFieldsValue();
            await updateApp.mutateAsync({
              appId: app.id,
              params: {
                name: values.name,
                downloadUrl: values.downloadUrl,
                status: values.status,
                ignoreBuildTime: values.ignoreBuildTime,
              },
            });
          } catch (error) {
            notifyError(error);
            return Promise.reject(error);
          }
          message.success(t('app_settings_modal.updated'));
        },
      });
    },
  );

  useEffect(() => {
    openAppSettings(request);
  }, [request]);

  return contextHolder;
}

function AppSettingsModalContent({
  appId,
  form,
  initialApp,
}: {
  appId: number;
  form: ReturnType<typeof Form.useForm<AppSettingsFormValues>>[0];
  initialApp: AppSettingsTarget;
}) {
  const { t } = useTranslation();
  const { user } = useUserInfo();
  const deleteApp = useDeleteApp();
  const { data: app, isLoading } = useQuery({
    queryKey: appKeys.detail(appId),
    queryFn: () => api.getApp(appId),
  });
  const appKey = Form.useWatch('appKey', form) as string;
  const ignoreBuildTime = Form.useWatch('ignoreBuildTime', form) as string;

  useEffect(() => {
    if (app) {
      form.setFieldsValue(normalizeAppSettings(app));
    }
  }, [app, form]);

  return (
    <Spin spinning={isLoading}>
      <Form
        layout="vertical"
        form={form}
        initialValues={normalizeAppSettings(initialApp)}
      >
        <Form.Item label={t('app_settings_modal.app_id')} layout="vertical">
          <Typography.Paragraph className="!mb-0" type="secondary" copyable>
            {appId}
          </Typography.Paragraph>
        </Form.Item>
        <Form.Item
          label={t('app_settings_modal.app_key')}
          name="appKey"
          layout="vertical"
        >
          <Typography.Paragraph className="!mb-0" type="secondary" copyable>
            {appKey}
          </Typography.Paragraph>
        </Form.Item>
        <Form.Item
          label={t('app_settings_modal.app_name')}
          name="name"
          layout="vertical"
        >
          <Input />
        </Form.Item>
        <Form.Item
          label={t('app_settings_modal.download_url')}
          name="downloadUrl"
          layout="vertical"
        >
          <Input />
        </Form.Item>
        <Form.Item
          layout="vertical"
          label={t('app_settings_modal.hot_updates')}
          name="status"
          normalize={(value) => (value ? 'normal' : 'paused')}
          getValueProps={(value) => ({
            value: value === 'normal' || value === null || value === undefined,
          })}
        >
          <Switch
            checkedChildren={t('app_settings_modal.enabled')}
            unCheckedChildren={t('app_settings_modal.paused')}
          />
        </Form.Item>
        <Form.Item
          layout="vertical"
          label={
            <span>
              {t('app_settings_modal.ignore_timestamp')}
              <IgnoreCheckHelp />
            </span>
          }
          name="ignoreBuildTime"
          normalize={(value) => (value ? 'enabled' : 'disabled')}
          getValueProps={(value) => ({ value: value === 'enabled' })}
        >
          <Switch
            disabled={
              (user?.tier === 'free' || user?.tier === 'standard') &&
              ignoreBuildTime !== 'enabled'
            }
            checkedChildren={t('app_settings_modal.enabled')}
            unCheckedChildren={t('app_settings_modal.disabled')}
          />
        </Form.Item>
        <AppTransferSection
          appId={appId}
          appName={app?.name ?? initialApp.name ?? ''}
          blocked={app?.blocked}
        />
        <Form.Item
          label={t('app_settings_modal.delete_app')}
          layout="vertical"
          extra={app?.blocked ? t('app_status.blocked_hint') : undefined}
        >
          <Button
            icon={<DeleteOutlined />}
            onClick={() => {
              Modal.confirm({
                title: t('app_settings_modal.delete_confirm'),
                okText: t('app_settings_modal.delete_ok'),
                okButtonProps: { danger: true },
                async onOk() {
                  await deleteApp.mutateAsync(appId);
                  Modal.destroyAll();
                  router.navigate(rootRouterPath.apps);
                },
              });
            }}
            danger
            disabled={app?.blocked}
          >
            {t('app_settings_modal.delete_button')}
          </Button>
        </Form.Item>
      </Form>
    </Spin>
  );
}

function normalizeAppSettings(app: AppSettingsTarget): AppSettingsFormValues {
  return {
    appKey: app.appKey ?? undefined,
    downloadUrl: app.downloadUrl ?? undefined,
    ignoreBuildTime: app.ignoreBuildTime ?? undefined,
    name: app.name ?? '',
    status: app.status === 'paused' ? 'paused' : 'normal',
  };
}

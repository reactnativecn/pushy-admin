import { message } from 'antd';
import i18n from '@/i18n';
import type { CreateAppModalOptions } from './create-app-modal';

/** 点「添加应用」时才下载弹窗，不进首屏包。 */
export async function openCreateAppModal(options?: CreateAppModalOptions) {
  try {
    const { showCreateAppModal } = await import('./create-app-modal');
    showCreateAppModal(options);
  } catch {
    message.error(i18n.t('error_boundary.section_title'));
  }
}

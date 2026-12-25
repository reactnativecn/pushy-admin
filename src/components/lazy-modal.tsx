import { message } from 'antd';
import { type ComponentType, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

/**
 * 第一次打开时才下载的弹窗，不进首屏包。下载后一直挂载，开关动画和直接引入时一样。
 * 下载失败只弹提示并关掉弹窗，不会让整个页面进错误页。
 */
export function lazyModal<P extends { open: boolean; onClose: () => void }>(
  load: () => Promise<ComponentType<P>>,
) {
  return function LazyModal(props: P) {
    const { t } = useTranslation();
    const { open, onClose } = props;
    const [Loaded, setLoaded] = useState<ComponentType<P> | null>(null);

    useEffect(() => {
      if (!open || Loaded) {
        return;
      }
      let active = true;
      load().then(
        (component) => {
          if (active) {
            setLoaded(() => component);
          }
        },
        () => {
          if (active) {
            message.error(t('error_boundary.section_title'));
            onClose();
          }
        },
      );
      return () => {
        active = false;
      };
    }, [open, Loaded, onClose, t]);

    return Loaded ? <Loaded {...props} /> : null;
  };
}

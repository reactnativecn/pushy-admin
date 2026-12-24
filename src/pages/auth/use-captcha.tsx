import { message } from 'antd';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  type CaptchaConfig,
  type CaptchaSession,
  createCaptchaSession,
} from '@/services/aliyun-captcha';

/**
 * 发验证码前的人机验证。脚本一加载就会采集设备信息，所以 enabled 要等用户同意，
 * preload 为 false 时推迟到第一次验证才加载。id 用来生成页面元素的 id，
 * 同一页面上不能重复。返回的 elements 必须渲染出来。
 */
export function useCaptcha({
  config,
  enabled = true,
  preload = true,
  id,
}: {
  config: CaptchaConfig | null;
  enabled?: boolean;
  preload?: boolean;
  id: string;
}) {
  const { t, i18n } = useTranslation();
  const session = useRef<CaptchaSession | null>(null);
  const language = i18n.language?.startsWith('en') ? 'en' : 'cn';
  useEffect(() => {
    if (!config || !enabled) {
      return;
    }
    const current = createCaptchaSession({
      config,
      language,
      element: `#${id}`,
      button: `#${id}-button`,
    });
    session.current = current;
    if (preload) {
      // 先准备好，点按钮时不用等；失败了点按钮时会重试
      current.prepare().catch(() => {});
    }
    return () => {
      current.dispose();
      session.current = null;
    };
  }, [config, enabled, preload, id, language]);

  const [preparing, setPreparing] = useState(false);
  /** 返回要交给服务端核对的参数；没通过或加载失败（已提示）时返回 null */
  const passCaptcha = async () => {
    const current = session.current;
    try {
      if (!current) {
        throw Error('captcha is not configured');
      }
      setPreparing(true);
      await current.prepare().finally(() => setPreparing(false));
      return await current.verify();
    } catch {
      // 等待时取消了同意、换了语言或关掉了表单，不算加载失败
      if (session.current === current) {
        message.error(t('register.captcha_load_failed'));
      }
      return null;
    }
  };

  // 验证码 SDK 要求页面上有这两个元素；弹窗由代码打开，按钮不给用户点
  const elements = (
    <>
      <div id={id} />
      <div id={`${id}-button`} hidden />
    </>
  );
  return { passCaptcha, preparing, elements };
}

/**
 * 阿里云验证码 2.0（V3 架构，弹出式）。脚本只在注册或绑定手机号需要发短信时才加载。
 * 文档：https://help.aliyun.com/zh/captcha/captcha2-0/user-guide/new-architecture-for-web-and-h5-client-access
 */

export interface CaptchaConfig {
  region: string;
  prefix: string;
  sceneId: string;
}

interface CaptchaInstance {
  show: () => void;
  hide: () => void;
}

interface CaptchaInitOptions {
  SceneId: string;
  mode: 'popup';
  element: string;
  button: string;
  language: 'cn' | 'en';
  getInstance: (instance: CaptchaInstance) => void;
  success: (verifyParam: string) => void;
  onError: (error: unknown) => void;
  onClose: (reason: string) => void;
}

declare global {
  interface Window {
    AliyunCaptchaConfig?: { region: string; prefix: string };
    initAliyunCaptcha?: (options: CaptchaInitOptions) => unknown;
  }
}

// 官方要求从这个地址加载，不能自己托管，也不能重复引入
const SCRIPT_URL =
  'https://o.alicdn.com/captcha-frontend/aliyunCaptcha/AliyunCaptcha.js';
const READY_TIMEOUT_MS = 10_000;
/** 初始化超过 20 分钟的验证会被阿里云拒绝，提前重来 */
const MAX_AGE_MS = 15 * 60_000;

let script: Promise<void> | undefined;

function loadScript({ region, prefix }: CaptchaConfig): Promise<void> {
  if (window.initAliyunCaptcha) {
    return Promise.resolve();
  }
  script ??= new Promise<void>((resolve, reject) => {
    // 脚本加载时就会读取，必须先设置
    window.AliyunCaptchaConfig = { region, prefix };
    const element = document.createElement('script');
    element.src = SCRIPT_URL;
    element.onload = () => resolve();
    element.onerror = () => {
      element.remove();
      script = undefined;
      reject(Error('captcha script failed to load'));
    };
    document.head.append(element);
  });
  return script;
}

export interface CaptchaSession {
  /** 初始化完成后返回；失败时抛错，再次调用会重试 */
  prepare: () => Promise<void>;
  /** 打开弹窗，返回要交给服务端核对的参数；用户关闭弹窗时返回 null */
  verify: () => Promise<string | null>;
  dispose: () => void;
}

export function createCaptchaSession({
  config,
  language,
  element,
  button,
}: {
  config: CaptchaConfig;
  language: 'cn' | 'en';
  element: string;
  button: string;
}): CaptchaSession {
  let ready: { at: number; instance: Promise<CaptchaInstance> } | undefined;
  let pending:
    | {
        resolve: (verifyParam: string | null) => void;
        reject: (error: unknown) => void;
      }
    | undefined;
  let abort: ((error: unknown) => void) | undefined;
  let disposed = false;

  const finish = (verifyParam: string | null) => {
    pending?.resolve(verifyParam);
    pending = undefined;
  };

  const initialize = async (): Promise<CaptchaInstance> => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      return await Promise.race([
        loadScript(config).then(
          () =>
            new Promise<CaptchaInstance>((resolve, reject) => {
              if (disposed || !window.initAliyunCaptcha) {
                reject(Error('captcha is not available'));
                return;
              }
              window.initAliyunCaptcha({
                SceneId: config.sceneId,
                mode: 'popup',
                element,
                button,
                language,
                getInstance: resolve,
                success: (verifyParam) => {
                  // 内部脚本加载失败时，SDK 没人点击也会调用它；这时重新初始化
                  // 只会再失败一次，无限循环
                  if (!pending) {
                    return;
                  }
                  finish(verifyParam);
                  // 每次验证只能用一次，马上备好下一次
                  start();
                },
                onError: (error) => {
                  reject(error);
                  ready = undefined;
                  pending?.reject(error);
                  pending = undefined;
                },
                onClose: (reason) => {
                  // 通过后的自动关闭由 success 处理
                  if (reason === 'userDismiss') {
                    finish(null);
                  }
                },
              });
            }),
        ),
        new Promise<never>((_, reject) => {
          abort = reject;
          timer = setTimeout(
            () => reject(Error('captcha timeout')),
            READY_TIMEOUT_MS,
          );
        }),
      ]);
    } finally {
      clearTimeout(timer);
    }
  };

  const start = () => {
    if (disposed) {
      return;
    }
    const current = { at: Date.now(), instance: initialize() };
    ready = current;
    current.instance.catch(() => {
      if (ready === current) {
        ready = undefined;
      }
    });
  };

  const instance = () => {
    if (!ready || Date.now() - ready.at > MAX_AGE_MS) {
      start();
    }
    return ready?.instance ?? Promise.reject(Error('captcha is disposed'));
  };

  return {
    prepare: async () => {
      await instance();
    },
    verify: async () => {
      const captcha = await instance();
      finish(null);
      return new Promise((resolve, reject) => {
        pending = { resolve, reject };
        captcha.show();
      });
    },
    dispose: () => {
      disposed = true;
      finish(null);
      abort?.(Error('captcha is disposed'));
      ready?.instance.then(
        (captcha) => captcha.hide(),
        () => {},
      );
      ready = undefined;
    },
  };
}

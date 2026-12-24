/**
 * 注册页的纯逻辑：手机号归一化、options 读取回退、请求体拼装。
 * 与页面组件分开是为了能在没有 antd/路由的环境下单测。
 */

import type { CaptchaConfig } from '@/services/aliyun-captcha';

export interface RegisterFormValues {
  name: string;
  email: string;
  emailCode: string;
  pwd: string;
  pwd2: string;
  agreed?: boolean;
  phone?: string;
  smsCode?: string;
}

/** 读不到 options 时最多等这么久，之后按不需要手机号处理 */
export const REGISTER_OPTIONS_TIMEOUT_MS = 3000;

const PHONE_PREFIXES = ['+86', '0086', '86'];

/**
 * 把中国大陆手机号的常见写法归一成 11 位数字，不是有效号码时返回 null。
 * 规则与服务端一致，改动时两边要同步。
 */
export function normalizePhone(raw: string | undefined): string | null {
  const compact = (raw ?? '').trim().replace(/[ -]/g, '');
  const prefix = PHONE_PREFIXES.find((item) => compact.startsWith(item)) ?? '';
  const phone = compact.slice(prefix.length);
  return /^1[3-9]\d{9}$/.test(phone) ? phone : null;
}

/** 验证码输入只留数字，粘贴带空格的内容也能用 */
export const normalizeCode = (raw: string | undefined) =>
  (raw ?? '').replace(/\D/g, '').slice(0, 6);

export interface RegisterOptions {
  phoneRequired: boolean;
  /** 发验证码前的人机验证；服务端没有配置时为 null，这时发不了短信 */
  captcha: CaptchaConfig | null;
}

function parseCaptcha(raw: unknown): CaptchaConfig | null {
  const { region, prefix, sceneId } = (raw ?? {}) as Partial<CaptchaConfig>;
  return region && prefix && sceneId ? { region, prefix, sceneId } : null;
}

/**
 * 注册是否需要手机号。服务端还没有这个接口、读取失败或超时都按不需要处理：
 * 真需要时服务端会拒绝并说明原因，而注册页不能因为读不到配置就用不了。
 */
export async function loadRegisterOptions(
  fetchOptions: () => Promise<{ phoneRequired?: unknown; captcha?: unknown }>,
  timeoutMs = REGISTER_OPTIONS_TIMEOUT_MS,
): Promise<RegisterOptions> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const options = await Promise.race([
      fetchOptions(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(Error('register options timeout')),
          timeoutMs,
        );
      }),
    ]);
    return {
      phoneRequired: options?.phoneRequired === true,
      captcha: parseCaptcha(options?.captcha),
    };
  } catch {
    return { phoneRequired: false, captcha: null };
  } finally {
    clearTimeout(timer);
  }
}

/** pwdHash 是与登录相同的密码摘要，明文密码不离开页面 */
export function buildRegisterParams(
  {
    agreed: _agreed,
    pwd: _pwd,
    pwd2: _pwd2,
    phone,
    smsCode,
    ...profile
  }: RegisterFormValues,
  pwdHash: string,
  phoneRequired: boolean,
): Record<string, string> {
  const rest = { ...profile, pwd: pwdHash };
  if (!phoneRequired) {
    return rest;
  }
  return {
    ...rest,
    phone: normalizePhone(phone) ?? '',
    smsCode: normalizeCode(smsCode),
  };
}

/** 发送过于频繁时也要倒计时，否则用户只会反复点到同一个错误 */
export const shouldCooldownAfterError = (error: unknown) =>
  (error as { status?: number } | null)?.status === 429;

import { message } from 'antd';

/** 请求层已弹过提示（或 401 已触发登出）的错误会带上 handled 标记。 */
export function isHandledError(error: unknown): boolean {
  return Boolean((error as { handled?: boolean } | null)?.handled);
}

/**
 * 弹一次错误提示；请求层已经提示过的错误直接跳过，避免同一个错误弹两次。
 * fallback 优先于错误自身的 message，用于需要固定文案的场景。
 */
export function notifyError(error: unknown, fallback?: string) {
  if (isHandledError(error)) {
    return;
  }
  const text =
    fallback ?? (error instanceof Error ? error.message : String(error ?? ''));
  if (text) {
    message.error(text);
  }
}

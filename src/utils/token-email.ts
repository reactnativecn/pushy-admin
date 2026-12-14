/**
 * 读出邮件链接令牌里的邮箱，仅用于展示；真伪由服务端校验。
 * 解析失败时返回 undefined。
 */
export function readTokenEmail(token: string): string | undefined {
  try {
    const payload = (token.split('.')[1] ?? '')
      .replace(/-/g, '+')
      .replace(/_/g, '/');
    const bytes = Uint8Array.from(atob(payload), (c) => c.charCodeAt(0));
    const { email } = JSON.parse(new TextDecoder().decode(bytes));
    return typeof email === 'string' && email ? email : undefined;
  } catch {
    return undefined;
  }
}

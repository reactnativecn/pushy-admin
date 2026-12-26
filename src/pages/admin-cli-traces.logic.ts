import type { AdminCliTrace, AdminUser, CliTraceDirectStatus } from '@/types';
import { pickAllowed } from '@/utils/table-state';

/** CLI 安全审计页的纯逻辑 */

export const DEFAULT_PAGE_SIZE = 20;

/** 服务端单页上限 */
export const MAX_PAGE_SIZE = 100;

/** 服务端支持的精确匹配字段，userId 还可以填邮箱（查询前先换成 ID）；主机名等身份信息是加密存储的，不能搜索 */
export const SEARCH_FIELDS = [
  'userId',
  'ip',
  'deviceId',
  'invocationId',
] as const;

export type SearchField = (typeof SEARCH_FIELDS)[number];

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const UUID_PATTERN = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const IPV4_PATTERN =
  /^(25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}$/;

/** IPv6 的压缩写法和内嵌 IPv4 交给 URL 解析器判断 */
const isIp = (value: string): boolean =>
  IPV4_PATTERN.test(value) ||
  (/^[0-9a-f:.]+$/i.test(value) && URL.canParse(`http://[${value}]/`));

/** 值不可能匹配时不发请求：每次查询都会写一条操作日志 */
export const isValidSearch = (field: SearchField, value: string): boolean => {
  switch (field) {
    case 'userId':
      return /^[1-9]\d{0,14}$/.test(value) || EMAIL_PATTERN.test(value);
    case 'ip':
      return isIp(value);
    default:
      return UUID_PATTERN.test(value);
  }
};

/** 服务端按小写存 UUID 和 IPv6；邮箱不区分大小写 */
export const normalizeSearch = (value: string): string =>
  value.trim().toLowerCase();

/** 用户搜索接口是模糊匹配，只认邮箱完全一致的那个 */
export const findUserIdByEmail = (
  users: Pick<AdminUser, 'id' | 'email'>[],
  email: string,
): number | null =>
  users.find((user) => normalizeSearch(user.email) === email)?.id ?? null;

/**
 * 网址里的搜索条件，没有时返回 undefined。
 * 看不懂的条件要标成无效而不是忽略，否则会变成查全部记录。
 */
export const parseSearch = (
  searchParams: URLSearchParams,
): { field?: SearchField; value: string; valid: boolean } | undefined => {
  const raw = searchParams.get('value')?.trim();
  if (!raw) {
    return undefined;
  }
  const field = pickAllowed(searchParams.get('field'), SEARCH_FIELDS);
  if (!field) {
    return { value: raw, valid: false };
  }
  const value = normalizeSearch(raw);
  return { field, value, valid: isValidSearch(field, value) };
};

export const OUTCOME_META = {
  success: { color: 'green', labelKey: 'admin_cli_traces.outcome_success' },
  failure: { color: 'red', labelKey: 'admin_cli_traces.outcome_failure' },
  interrupted: {
    color: 'orange',
    labelKey: 'admin_cli_traces.outcome_interrupted',
  },
  // 命令还在运行，或结束上报没有送达
  '': { color: 'default', labelKey: 'admin_cli_traces.outcome_unknown' },
} as const;

export const DIRECT_STATUS_LABEL_KEY = {
  not_needed: 'admin_cli_traces.direct_not_needed',
  pending: 'admin_cli_traces.direct_pending',
  ok: 'admin_cli_traces.direct_ok',
  failed: 'admin_cli_traces.direct_failed',
  unsupported: 'admin_cli_traces.direct_unsupported',
  skipped: 'admin_cli_traces.direct_skipped',
} as const satisfies Record<CliTraceDirectStatus, string>;

export const formatAddress = (ip: string, region: string): string =>
  ip ? (region ? `${ip} (${region})` : ip) : '-';

export const formatSystem = ({
  os,
  osRelease,
}: AdminCliTrace['environment']): string =>
  [os, osRelease].filter(Boolean).join(' ') || '-';

export const formatCi = (trace: AdminCliTrace): string => {
  const { ci } = trace.environment;
  return (
    [ci?.provider, ci?.jobId, trace.identity?.ciActor]
      .filter(Boolean)
      .join(' · ') || '-'
  );
};

import type { AdminCliTrace, CliTraceDirectStatus } from '@/types';

/** CLI 安全审计页的纯逻辑 */

export const DEFAULT_PAGE_SIZE = 20;

/** 服务端单页上限 */
export const MAX_PAGE_SIZE = 100;

/** 服务端支持的精确匹配字段；主机名等身份信息是加密存储的，不能搜索 */
export const SEARCH_FIELDS = [
  'userId',
  'ip',
  'deviceId',
  'invocationId',
] as const;

export type SearchField = (typeof SEARCH_FIELDS)[number];

const UUID_PATTERN = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const IP_PATTERN = /^(\d{1,3}(\.\d{1,3}){3}|[0-9a-f:.]*:[0-9a-f:.]*)$/i;

/** 值不可能匹配时不发请求：每次查询都会写一条操作日志 */
export const isValidSearch = (field: SearchField, value: string): boolean => {
  switch (field) {
    case 'userId':
      return /^[1-9]\d{0,14}$/.test(value);
    case 'ip':
      return IP_PATTERN.test(value);
    default:
      return UUID_PATTERN.test(value);
  }
};

/** 服务端按小写存 UUID 和 IPv6 */
export const normalizeSearch = (field: SearchField, value: string): string =>
  field === 'userId' ? value.trim() : value.trim().toLowerCase();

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

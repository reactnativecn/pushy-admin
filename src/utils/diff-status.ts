import type {
  BindingDiffStatus,
  DiffFailure,
  VersionDiffSummary,
} from '@/types';

/** 按热更版本汇总补丁生成状态；失败项逐条保留原因（每个原生包一条）。 */
export function summarizeDiffStatusByVersion(
  items: BindingDiffStatus[],
): Map<number, VersionDiffSummary> {
  const map = new Map<number, VersionDiffSummary>();
  for (const item of items) {
    const summary = map.get(item.versionId) ?? {
      pending: 0,
      done: 0,
      failed: 0,
      total: 0,
      failures: [],
    };
    summary[item.status] += 1;
    summary.total += 1;
    if (item.status === 'failed') {
      summary.failures.push({
        packageId: item.packageId,
        failure: item.failure,
      });
    }
    map.set(item.versionId, summary);
  }
  return map;
}

const MB = 1024 * 1024;

/** 字节数按 1024*1024 换算成 MB，默认保留一位小数，整数时省略末尾的 0。 */
export function formatMegabytes(bytes: number, digits = 1): string {
  const value = (bytes / MB).toFixed(digits).replace(/\.?0+$/, '');
  return `${value} MB`;
}

const isPositiveNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value > 0;

// 包解压预算里按字节计的几项（单文件除外），可能带上限与实际大小
const ARCHIVE_BYTES_KINDS = new Set([
  'archive_total_bytes',
  'archive_declared_bytes',
  'archive_output_bytes',
]);

// 包解压预算里与大小无关的几项
const ARCHIVE_STRUCTURE_KINDS = new Set([
  'archive_entries',
  'archive_depth',
  'archive_compression_ratio',
]);

// 原生包 / 热更包文件缺失，各自有专门文案
const MISSING_KINDS = new Set([
  'source_missing',
  'target_missing',
  'target_deleted',
  'source_and_target_missing',
]);

// 服务端处理错误，统一一条笼统文案并带上 kind 便于排查
const SERVER_ERROR_KINDS = new Set([
  'timeout',
  'disk_capacity',
  'storage_io',
  'file_descriptors',
  'transient_dependency',
  'processing',
  'canceled',
  'lease_lost',
]);

export interface DiffFailureReason {
  /** 完整 i18n key */
  key: string;
  params?: Record<string, string>;
}

const reason = (
  name: string,
  params?: Record<string, string>,
): DiffFailureReason => ({ key: `diff_status.reason.${name}`, params });

/** 带大小的上限类原因：有实际大小时写出「X，超过 Y 上限」，只有上限时写「超过 Y 上限」。 */
const sizedReason = (name: string, failure: DiffFailure) => {
  if (!isPositiveNumber(failure.limitBytes)) {
    return reason(name);
  }
  const limit = formatMegabytes(failure.limitBytes);
  if (isPositiveNumber(failure.actualBytes)) {
    const actual = formatMegabytes(failure.actualBytes);
    // 只超出一点时，一位小数会显示成「80 MB，超过 80 MB 上限」，改用更高精度
    if (actual === limit) {
      return reason(`${name}_sized`, {
        actual: formatMegabytes(failure.actualBytes, 3),
        limit: formatMegabytes(failure.limitBytes, 3),
      });
    }
    return reason(`${name}_sized`, { actual, limit });
  }
  return reason(`${name}_limit`, { limit });
};

/** 把服务端的失败原因映射成人话文案的 i18n key 与参数；没有 failure 视为未记录原因。 */
export function describeDiffFailure(failure?: DiffFailure): DiffFailureReason {
  const kind =
    typeof failure?.kind === 'string' ? failure.kind.trim() : undefined;
  if (!failure || !kind) {
    return reason('unrecorded');
  }
  if (kind === 'not_generated' || kind === 'attempts_exhausted') {
    return reason(kind);
  }
  if (kind === 'archive_entry_bytes') {
    return sizedReason('entry_bytes', failure);
  }
  if (ARCHIVE_BYTES_KINDS.has(kind)) {
    return sizedReason('archive_bytes', failure);
  }
  if (ARCHIVE_STRUCTURE_KINDS.has(kind)) {
    return reason('archive_structure');
  }
  if (kind === 'archive_entry_name') {
    return reason('entry_name');
  }
  if (MISSING_KINDS.has(kind)) {
    return reason(kind);
  }
  if (SERVER_ERROR_KINDS.has(kind)) {
    return reason('server_error', { kind });
  }
  return reason('unknown', { kind });
}

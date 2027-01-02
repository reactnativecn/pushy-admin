import {
  type BlockedEventType,
  isBlockedEventType,
} from '@/constants/blocked-events';
import { MIN_EVENT_SAMPLES } from '@/constants/metric-thresholds';
import { percentOf, validCount } from './logic';
import type {
  AppEventBreakdownDay,
  AppFailureDevicesResponse,
  ClientEventType,
} from './types';

// 失败诊断：按原因、系统、运营商拆分客户端事件报告。

export const FAILURE_EVENT_TYPES: ReadonlySet<ClientEventType> = new Set([
  'download_fail',
  'patch_fail',
  'rollback',
]);
// Rollbacks are reported without an error detail, so only download and
// patch failures carry a classified reason.
const REASON_EVENT_TYPES = ['download_fail', 'patch_fail'] as const;
const isReasonEventType = (
  type: string,
): type is (typeof REASON_EVENT_TYPES)[number] =>
  (REASON_EVENT_TYPES as readonly string[]).includes(type);
export type EventTypeCounts = Record<ClientEventType, number>;
const emptyEventCounts = (): EventTypeCounts => ({
  download_success: 0,
  download_fail: 0,
  patch_fail: 0,
  rollback: 0,
  mark_success: 0,
});

export interface DimensionRow {
  key: string;
  counts: EventTypeCounts;
  /** Updates kept away as incompatible; in no rate or total */
  blocked: number;
  total: number;
  failureRate: number | null;
  rollbackRate: number | null;
  failureSamples: number;
  rollbackSamples: number;
}

type DimensionCounts = Map<
  string,
  { counts: EventTypeCounts; blocked: number }
>;

/** 累加一条事件；控制台不认识的类型不计，也不留下全为零的行，返回 false */
const addDimensionCount = (
  rows: DimensionCounts,
  key: string,
  type: ClientEventType | BlockedEventType,
  count: number,
): boolean => {
  const row = rows.get(key) ?? { counts: emptyEventCounts(), blocked: 0 };
  if (isBlockedEventType(type)) {
    row.blocked += count;
  } else if (Object.hasOwn(row.counts, type)) {
    row.counts[type] += count;
  } else {
    return false;
  }
  rows.set(key, row);
  return true;
};

const finishDimensionRow = (
  key: string,
  counts: EventTypeCounts,
  blocked: number,
): DimensionRow => {
  const failureSamples =
    counts.download_success + counts.download_fail + counts.patch_fail;
  const rollbackSamples = counts.mark_success + counts.rollback;
  return {
    key,
    counts,
    blocked,
    total: Object.values(counts).reduce((sum, count) => sum + count, 0),
    failureRate:
      failureSamples > 0
        ? (counts.download_fail + counts.patch_fail) / failureSamples
        : null,
    rollbackRate:
      rollbackSamples > 0 ? counts.rollback / rollbackSamples : null,
    failureSamples,
    rollbackSamples,
  };
};

export const highestFailureDimension = (rows: readonly DimensionRow[]) =>
  [...rows]
    .filter(
      (row) =>
        row.failureSamples >= MIN_EVENT_SAMPLES && (row.failureRate ?? 0) > 0,
    )
    .sort(
      (left, right) =>
        (right.failureRate ?? 0) - (left.failureRate ?? 0) ||
        right.failureSamples - left.failureSamples ||
        left.key.localeCompare(right.key),
    )[0] ?? null;

export interface ReasonVersion {
  hash: string;
  name: string | null;
  count: number;
}
export interface ReasonRow {
  reason: string;
  count: number;
  percent: number;
  byType: Partial<Record<ClientEventType, number>>;
  versions: ReasonVersion[];
}
export interface BreakdownSummary {
  totalDays: number;
  availableDays: number;
  unavailableDays: number;
  failures: number;
  reasons: ReasonRow[];
  os: DimensionRow[];
  carriers: DimensionRow[];
  versionNames: Map<string, string | null>;
}

export const summarizeBreakdown = (
  days: readonly AppEventBreakdownDay[] | undefined,
  hashFilter?: string,
): BreakdownSummary => {
  const reasons = new Map<
    string,
    {
      count: number;
      byType: Partial<Record<ClientEventType, number>>;
      versions: Map<string, ReasonVersion>;
    }
  >();
  const os: DimensionCounts = new Map();
  const carriers: DimensionCounts = new Map();
  const versionNames = new Map<string, string | null>();
  let failures = 0;
  let availableDays = 0;
  let unavailableDays = 0;
  for (const day of days ?? []) {
    const legacyHasReports = [
      ...(day.byReason ?? []),
      ...(day.byOS ?? []),
      ...(day.byCarrier ?? []),
    ].some((item) => validCount(item.count) && item.count > 0);
    // Availability belongs to the unfiltered bucket, not to the selected
    // version. Explicit unavailable always wins over leftover numeric fields.
    if (
      day.status === 'unavailable' ||
      (day.status !== 'observed' && !legacyHasReports)
    ) {
      unavailableDays += 1;
      continue;
    }
    availableDays += 1;
    for (const item of day.byReason ?? []) {
      if (hashFilter && item.hash !== hashFilter) continue;
      if (
        !validCount(item.count) ||
        item.count <= 0 ||
        !isReasonEventType(item.type)
      ) {
        continue;
      }
      failures += item.count;
      if (!versionNames.has(item.hash) || item.name !== null) {
        versionNames.set(item.hash, item.name);
      }
      const parsed = parseFailureReason(item.reason);
      const reason = parsed.kind === 'known' ? parsed.reason : 'other';
      const entry = reasons.get(reason) ?? {
        count: 0,
        byType: {} as Partial<Record<ClientEventType, number>>,
        versions: new Map<string, ReasonVersion>(),
      };
      entry.count += item.count;
      entry.byType[item.type] = (entry.byType[item.type] ?? 0) + item.count;
      const version = entry.versions.get(item.hash) ?? {
        hash: item.hash,
        name: item.name,
        count: 0,
      };
      version.count += item.count;
      if (item.name !== null) version.name = item.name;
      entry.versions.set(item.hash, version);
      reasons.set(reason, entry);
    }
    for (const item of day.byOS ?? []) {
      if (hashFilter && item.hash !== hashFilter) continue;
      if (!validCount(item.count) || item.count <= 0) continue;
      if (!addDimensionCount(os, item.os, item.type, item.count)) continue;
      if (!versionNames.has(item.hash) || item.name !== null) {
        versionNames.set(item.hash, item.name);
      }
    }
    if (hashFilter) continue;
    for (const item of day.byCarrier ?? []) {
      if (!validCount(item.count) || item.count <= 0) continue;
      addDimensionCount(carriers, item.carrier, item.type, item.count);
    }
  }
  const byCount = (a: DimensionRow, b: DimensionRow) =>
    b.total - a.total || a.key.localeCompare(b.key);
  return {
    totalDays: days?.length ?? 0,
    availableDays,
    unavailableDays,
    failures,
    reasons: Array.from(reasons, ([reason, entry]) => ({
      reason,
      count: entry.count,
      percent: percentOf(entry.count, failures),
      byType: entry.byType,
      versions: Array.from(entry.versions.values()).sort(
        (a, b) => b.count - a.count || a.hash.localeCompare(b.hash),
      ),
    })).sort((a, b) => b.count - a.count || a.reason.localeCompare(b.reason)),
    os: Array.from(os, ([key, { counts, blocked }]) =>
      finishDimensionRow(key, counts, blocked),
    ).sort(byCount),
    carriers: Array.from(carriers, ([key, { counts, blocked }]) =>
      finishDimensionRow(key, counts, blocked),
    ).sort(byCount),
    versionNames,
  };
};

const KNOWN_FAILURE_REASONS = [
  'empty',
  'crc_mismatch',
  'patch_apply',
  'no_space',
  'timeout',
  'network',
  'http_4xx',
  'http_5xx',
  'file_io',
  'zip',
  'bundle_mismatch',
] as const;
export type KnownFailureReason = (typeof KNOWN_FAILURE_REASONS)[number];

export const parseFailureReason = (
  reason: string,
): { kind: 'known'; reason: KnownFailureReason } | { kind: 'other' } =>
  KNOWN_FAILURE_REASONS.includes(reason as KnownFailureReason)
    ? { kind: 'known', reason: reason as KnownFailureReason }
    : { kind: 'other' };

const KNOWN_CARRIERS = [
  '电信',
  '联通',
  '移动',
  '广电',
  '教育网',
  '云',
  '其他',
  '其他地区',
  'unknown',
] as const;
export type KnownCarrier = (typeof KNOWN_CARRIERS)[number];
export const isKnownCarrier = (carrier: string): carrier is KnownCarrier =>
  KNOWN_CARRIERS.includes(carrier as KnownCarrier);

export interface OSDevices {
  failures: number | null;
  rollbacks: number | null;
}
export interface FailureDeviceLookup {
  failures: number | null;
  rollbacks: number | null;
  os: Map<string, OSDevices>;
  reasons: Map<string, number | null>;
}

// Device counts are window-wide unions from the server and cannot be added
// up: reasons the panel folds into "other" keep a count only when a single
// server label lands there.
export const failureDeviceLookup = (
  response: AppFailureDevicesResponse | undefined,
): FailureDeviceLookup => {
  const reasons = new Map<string, number | null>();
  for (const item of response?.byReason ?? []) {
    const parsed = parseFailureReason(item.reason);
    const reason = parsed.kind === 'known' ? parsed.reason : 'other';
    reasons.set(
      reason,
      reasons.has(reason) ? null : validDevices(item.devices),
    );
  }
  return {
    failures: validDevices(response?.failures),
    rollbacks: validDevices(response?.rollbacks),
    os: new Map(
      (response?.byOS ?? []).map((item) => [
        item.os,
        {
          failures: validDevices(item.failures),
          rollbacks: validDevices(item.rollbacks),
        },
      ]),
    ),
    reasons,
  };
};

const validDevices = (value: number | null | undefined) =>
  validCount(value) && value > 0 ? value : null;

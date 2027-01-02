/** Pure logic for the "possible causes" of a rollback rate: validate, order and match the server's findings */
import dayjs from 'dayjs';
import {
  MIN_EVENT_SAMPLES,
  WARNING_ROLLBACK,
} from '@/constants/metric-thresholds';
import type { ObservationWindow } from '@/pages/app-insights/types';
import { parseDepVersion } from '@/utils/helper';
import type { VersionHealthRow } from './version-health.logic';

export type FindingSeverity = 'info' | 'warning' | 'error';
export type FindingCertainty = 'likely' | 'possible';

/** As sent by the server; newer servers may add codes this console does not know */
export interface RawFinding {
  code: string;
  severity: string;
  certainty: string;
  params?: Record<string, unknown> | null;
}

export interface RollbackDiagnosisVersion {
  hash: string;
  name: string | null;
  packageVersion: string;
  rollbacks: number;
  activations: number;
  rollbackRate: number;
  sampled: number;
  findings: RawFinding[];
}

export interface RollbackDiagnosisResponse {
  window?: ObservationWindow | null;
  versions: RollbackDiagnosisVersion[];
  truncated?: boolean;
}

const CONCENTRATION_DIMENSIONS = ['package', 'os'] as const;
export type ConcentrationDimension = (typeof CONCENTRATION_DIMENSIONS)[number];

export interface DependencyChange {
  name: string;
  packageVersion: string | null;
  bundleVersion: string | null;
}

export interface FatalIssue {
  id: number;
  errorName: string;
  message: string;
  count: number;
}

interface FindingParams {
  SDK_FALSE_ROLLBACK: { sdkVersion: string; fixedIn: string };
  BUNDLE_FOR_OTHER_PACKAGE: {
    bundleBytecode: number | null;
    packageBytecode: number | null;
    bundleRN: string | null;
    packageRN: string | null;
  };
  CONCENTRATED: {
    dimension: ConcentrationDimension;
    value: string;
    /**
     * Rollbacks among rollbacks and activations, for this value and for all
     * others together. The server's count and share are left out: they can be
     * low for a bad value, so they would read as evidence against it. Null
     * when the server sent no rates.
     */
    rates: { here: number; elsewhere: number } | null;
    /** The one native package that the elsewhere rate belongs to, if not all others */
    comparedWith: string | null;
  };
  NATIVE_DEPS_CHANGED: { changes: DependencyChange[]; total: number };
  JS_FATAL_ERRORS: {
    issues: FatalIssue[];
    total: number;
    /** Older issues were not read, so there may be more than total */
    totalIsMinimum: boolean;
  };
  JS_ERRORS_NOT_FULLY_CHECKED: { checked: number };
  /** The server failed to read them this time */
  JS_ERRORS_NOT_READ: Record<string, never>;
  NO_JS_ERROR_RECEIVED: Record<string, never>;
}

export type FindingCode = keyof FindingParams;
export type Finding = {
  [Code in FindingCode]: {
    code: Code;
    severity: FindingSeverity;
    certainty: FindingCertainty;
    params: FindingParams[Code];
  };
}[FindingCode];

type Params = Record<string, unknown>;
const text = (value: unknown) =>
  typeof value === 'string' && value !== '' ? value : null;
const number = (value: unknown) =>
  typeof value === 'number' && Number.isFinite(value) ? value : null;
const list = (value: unknown): Params[] =>
  Array.isArray(value)
    ? value.filter((item) => typeof item === 'object' && item !== null)
    : [];

/** Both sides when they are known and differ; a pair that agrees explains nothing */
const differingPair = <T>(
  bundle: T | null,
  nativePackage: T | null,
  same: (a: T, b: T) => boolean,
): [T, T] | [null, null] =>
  bundle !== null && nativePackage !== null && !same(bundle, nativePackage)
    ? [bundle, nativePackage]
    : [null, null];
// 0 is what the server stores when it could not read the version
const bytecode = (value: unknown) => number(value) || null;
const sameDepVersion = (a: string, b: string) =>
  (parseDepVersion(a)?.join('.') ?? a) === (parseDepVersion(b)?.join('.') ?? b);

// Each reader returns null when the evidence its sentence needs is missing: a
// finding without evidence is not worth showing.
const PARAM_READERS: {
  [Code in FindingCode]: (params: Params) => FindingParams[Code] | null;
} = {
  SDK_FALSE_ROLLBACK: (params) => {
    const sdkVersion = text(params.sdkVersion);
    const fixedIn = text(params.fixedIn);
    return sdkVersion && fixedIn ? { sdkVersion, fixedIn } : null;
  },
  BUNDLE_FOR_OTHER_PACKAGE: (params) => {
    const [bundleBytecode, packageBytecode] = differingPair(
      bytecode(params.bundleBytecode),
      bytecode(params.packageBytecode),
      Object.is,
    );
    const [bundleRN, packageRN] = differingPair(
      text(params.bundleRN),
      text(params.packageRN),
      sameDepVersion,
    );
    return bundleBytecode !== null || bundleRN !== null
      ? { bundleBytecode, packageBytecode, bundleRN, packageRN }
      : null;
  },
  CONCENTRATED: (params) => {
    const dimension = CONCENTRATION_DIMENSIONS.find(
      (item) => item === params.dimension,
    );
    const value = text(params.value);
    // Counts of another basis would need other words
    if (!dimension || !value || params.basis !== 'events') {
      return null;
    }
    const here = number(params.rollbackRate);
    const elsewhere = number(params.rollbackRateElsewhere);
    return {
      dimension,
      value,
      rates: here !== null && elsewhere !== null ? { here, elsewhere } : null,
      comparedWith: text(params.comparedWith),
    };
  },
  NATIVE_DEPS_CHANGED: (params) => {
    const changes = list(params.changes).flatMap((item) => {
      const name = text(item.name);
      return name
        ? [
            {
              name,
              packageVersion: text(item.packageVersion),
              bundleVersion: text(item.bundleVersion),
            },
          ]
        : [];
    });
    return changes.length > 0
      ? { changes, total: number(params.total) ?? changes.length }
      : null;
  },
  JS_FATAL_ERRORS: (params) => {
    const issues = list(params.issues).flatMap((item) => {
      const id = number(item.id);
      return id === null
        ? []
        : [
            {
              id,
              errorName: text(item.errorName) ?? 'Error',
              message: text(item.message) ?? '',
              count: number(item.count) ?? 0,
            },
          ];
    });
    return issues.length > 0
      ? {
          issues,
          total: number(params.total) ?? issues.length,
          totalIsMinimum: params.totalIsMinimum === true,
        }
      : null;
  },
  JS_ERRORS_NOT_FULLY_CHECKED: (params) => {
    const checked = number(params.checked);
    return checked !== null && checked > 0 ? { checked } : null;
  },
  JS_ERRORS_NOT_READ: () => ({}),
  NO_JS_ERROR_RECEIVED: () => ({}),
};

const SEVERITY_RANK: Record<FindingSeverity, number> = {
  error: 0,
  warning: 1,
  info: 2,
};

/** These tell what was not checked; calling them likely or possible makes no sense */
export const isUnchecked = ({ code }: Finding) =>
  code === 'JS_ERRORS_NOT_READ' || code === 'JS_ERRORS_NOT_FULLY_CHECKED';

/** A code can repeat with other evidence, such as another dimension */
export const findingKey = ({ code, params }: Finding) =>
  `${code}:${JSON.stringify(params)}`;

/**
 * The findings this console can explain: unknown codes and findings without
 * their evidence are dropped. Likely before possible, then by severity; equal
 * findings keep the server's order, and exact repeats are shown once.
 */
export function readFindings(raw: readonly RawFinding[] | undefined) {
  const findings = (Array.isArray(raw) ? raw : []).flatMap((item) => {
    if (!item || !Object.hasOwn(PARAM_READERS, item.code)) {
      return [];
    }
    const params = PARAM_READERS[item.code as FindingCode](item.params ?? {});
    if (!params) {
      return [];
    }
    return [
      {
        code: item.code,
        params,
        severity: Object.hasOwn(SEVERITY_RANK, item.severity)
          ? item.severity
          : 'info',
        // Anything but an explicit "likely" is the weaker claim
        certainty: item.certainty === 'likely' ? 'likely' : 'possible',
      } as Finding,
    ];
  });
  findings.sort(
    (a, b) =>
      Number(a.certainty !== 'likely') - Number(b.certainty !== 'likely') ||
      SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity],
  );
  // The first one set keeps its place, and it is the strongest claim
  const unique = new Map<string, Finding>();
  for (const finding of findings) {
    const key = findingKey(finding);
    if (!unique.has(key)) unique.set(key, finding);
  }
  return [...unique.values()];
}

/** Enough launch reports, and a rollback rate the console already flags */
export const isRollbackElevated = (row: VersionHealthRow) =>
  row.counts.rollback + row.counts.mark_success >= MIN_EVENT_SAMPLES &&
  (row.rollbackRate ?? 0) >= WARNING_ROLLBACK;

/**
 * The diagnoses behind one table row. The table merges hashes that share a
 * version name and falls back to the hash for unnamed ones, so a row can have
 * several diagnoses.
 */
export const diagnosesFor = (
  response: RollbackDiagnosisResponse | undefined,
  row: VersionHealthRow,
): RollbackDiagnosisVersion[] => {
  if (!Array.isArray(response?.versions) || !isRollbackElevated(row)) {
    return [];
  }
  return response.versions.filter(
    (item) =>
      // One bad entry must not take the page down
      !!item &&
      item.packageVersion === row.packageVersion &&
      (item.name || item.hash) === row.version,
  );
};

const MAX_DIAGNOSIS_DAYS = 30;

/** The endpoint always runs up to today; a range that ended earlier differs */
export const endsBeforeToday = (end: string, now = dayjs()) =>
  dayjs(end).isBefore(now.startOf('day'));

/**
 * The endpoint counts calendar days up to and including today; take enough of
 * them to cover the start of the range on screen.
 */
export const diagnosisDays = (start: string, now = dayjs()) => {
  const days =
    now.startOf('day').diff(dayjs(start).startOf('day'), 'day', true) + 1;
  return Math.min(MAX_DIAGNOSIS_DAYS, Math.max(1, Math.round(days)));
};

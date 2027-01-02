import type {
  ClientErrorIssueDetail,
  ClientErrorIssueSummary,
} from '@/services/api';
import type { App } from '@/types';

const SEPARATOR = '\u001f';
const EVENT_TYPES = [
  'download_success',
  'download_fail',
  'patch_fail',
  'rollback',
  'mark_success',
  'blocked_incompatible',
  'incompatible_bundle',
] as const;
const RELEASES = [
  { version: '2.4.1', packageVersion: '5.2.0' },
  { version: '2.4.1', packageVersion: '5.1.0' },
  { version: '2.4.0', packageVersion: '5.2.0' },
  { version: '2.5.0', packageVersion: '6.0.0' },
  { version: '2.4.0', packageVersion: '6.0.0' },
] as const;

const apps: App[] = [
  {
    id: 101,
    name: 'Pushy 商城',
    platform: 'android',
    status: 'normal',
    appKey: 'mock-pushy-shop',
    checkCount: 128_640,
  },
];

const dict = RELEASES.flatMap(({ version, packageVersion }) =>
  EVENT_TYPES.map(
    (type) =>
      `${type}${SEPARATOR}${version}${SEPARATOR}${encodeURIComponent(packageVersion)}`,
  ),
);

function appendCounts(
  data: Array<[number, number]>,
  releaseIndex: number,
  // In EVENT_TYPES order; trailing types may be left out
  counts: number[],
) {
  counts.forEach((count, typeIndex) => {
    if (count > 0) {
      data.push([releaseIndex * EVENT_TYPES.length + typeIndex, count]);
    }
  });
}

function buildSeries() {
  const now = new Date();
  now.setMinutes(0, 0, 0);
  return Array.from({ length: 24 }, (_, index) => {
    const data: Array<[number, number]> = [];
    if (index >= 14) {
      appendCounts(data, 0, [
        9,
        index % 7 === 0 ? 1 : 0,
        1,
        index > 17 ? 4 : 0,
        9,
      ]);
    }
    if (index >= 18) {
      appendCounts(data, 1, [
        5,
        0,
        index % 3 === 0 ? 1 : 0,
        index === 22 ? 1 : 0,
        5,
      ]);
    }
    appendCounts(data, 2, [8, index % 11 === 0 ? 1 : 0, 0, 0, 9]);
    if (index >= 12) {
      appendCounts(data, 3, [8, 0, 0, 5, 3]);
    }
    // A bundle for another React Native version: it never starts, and most
    // devices are no longer offered it
    if (index >= 14) {
      appendCounts(data, 4, [3, 0, 0, 3, 0, 14, 1]);
    }
    return {
      time: new Date(now.getTime() - (23 - index) * 3_600_000).toISOString(),
      data,
    };
  });
}

// 数据分析页的三个洞察接口：按北京时间自然日倒序，今天在前。
const DAY_MS = 86_400_000;
const cstDate = (offset: number) =>
  new Date(Date.now() + 8 * 3_600_000 - offset * DAY_MS)
    .toISOString()
    .slice(0, 10);

const HASH_A = 'a1b2c3d4e5f60718293a4b5c6d7e8f9012345678';
const HASH_B = 'b2c3d4e5f60718293a4b5c6d7e8f901234567890';
const HASH_DELETED = 'c3d4e5f60718293a4b5c6d7e8f90123456789abc';
const HASH_C = 'd4e5f60718293a4b5c6d7e8f90123456789abcde';

// The JavaScript errors behind the 2.5.0 rollbacks, newest first
function buildErrorIssues(): ClientErrorIssueDetail[] {
  const hoursAgo = (hours: number) =>
    new Date(Date.now() - hours * 3_600_000).toISOString();
  const common = {
    versionId: 250,
    hash: HASH_C,
    versionName: '2.5.0',
    packageVersion: '6.0.0',
    sourceMapAvailable: false,
    firstSeenAt: hoursAgo(11),
    rnu: '10.63.0',
    rn: '0.88.1',
  };
  return [
    {
      ...common,
      id: 9001,
      errorName: 'TypeError',
      message: "Cannot read property 'locale' of undefined",
      fatal: true,
      occurrenceCount: 21,
      os: 'android 36',
      lastSeenAt: hoursAgo(1),
      fingerprint: 'mock-fingerprint-9001',
      rawStack:
        "TypeError: Cannot read property 'locale' of undefined\n    at bootstrap (index.android.bundle:1:120431)\n    at anonymous (index.android.bundle:1:98122)",
    },
    {
      ...common,
      id: 9002,
      errorName: 'Invariant Violation',
      message: '"main" has not been registered',
      fatal: true,
      occurrenceCount: 6,
      os: 'android 35',
      lastSeenAt: hoursAgo(3),
      fingerprint: 'mock-fingerprint-9002',
      rawStack:
        'Invariant Violation: "main" has not been registered\n    at runApplication (index.android.bundle:1:55210)',
    },
    {
      ...common,
      id: 9003,
      errorName: 'ReferenceError',
      message: "Property 'featureFlags' doesn't exist",
      fatal: true,
      occurrenceCount: 2,
      os: 'android 36',
      lastSeenAt: hoursAgo(5),
      fingerprint: 'mock-fingerprint-9003',
      rawStack:
        "ReferenceError: Property 'featureFlags' doesn't exist\n    at setup (index.android.bundle:1:77104)",
    },
  ];
}

// Name, version in the native package, version in the 2.5.0 bundle; in the
// server's order, probable native modules first.
const DEPENDENCY_CHANGES: [string, string | null, string | null][] = [
  ['@react-native-async-storage/async-storage', '2.1.0', '2.2.0'],
  ['expo-image', '2.0.7', '2.4.0'],
  ['react-native-gesture-handler', '2.24.0', '2.28.0'],
  ['react-native-maps', '1.20.1', '1.26.0'],
  ['react-native-mmkv', null, '4.1.0'],
  ['react-native-screens', '4.10.0', '4.16.0'],
  ['react-native-sound', '0.11.2', null],
  ['axios', '1.8.4', '1.12.0'],
  ['dayjs', '1.11.13', '1.11.18'],
  ['lodash', '4.17.20', '4.17.21'],
];

/**
 * Counts match buildSeries, and the findings follow the server's rules and
 * order (pushy-go internal/rollbackdiagnosis): JavaScript errors belong to a
 * version, so both packages of 2.4.1 show the same finding.
 */
function buildRollbackDiagnosis(days: number) {
  const today = cstDate(0);
  const rate = (rollbacks: number, activations: number) =>
    rollbacks / (rollbacks + activations);
  const possible = (code: string, severity: string, params: object = {}) => ({
    code,
    severity,
    certainty: 'possible',
    params,
  });
  // [rollbacks, activations] of the value and of all others together
  const concentrated = (
    dimension: 'package' | 'os',
    value: string,
    here: [number, number],
    elsewhere: [number, number],
  ) =>
    possible('CONCENTRATED', 'info', {
      dimension,
      value,
      count: here[0],
      total: here[0] + elsewhere[0],
      share: here[0] / (here[0] + elsewhere[0]),
      basis: 'events',
      rollbackRate: rate(...here),
      rollbackRateElsewhere: rate(...elsewhere),
    });
  const version = (
    hash: string,
    name: string,
    packageVersion: string,
    rollbacks: number,
    activations: number,
    findings: object[],
  ) => ({
    hash,
    name,
    packageVersion,
    rollbacks,
    activations,
    rollbackRate: rate(rollbacks, activations),
    // At most 20 samples are kept per version and day
    sampled: Math.min(rollbacks, 20),
    findings,
  });
  return {
    window: {
      timezone: 'Asia/Shanghai',
      startDate: cstDate(days - 1),
      endDate: today,
      startInclusive: `${cstDate(days - 1)}T00:00:00+08:00`,
      endExclusive: `${cstDate(-1)}T00:00:00+08:00`,
      today,
      generatedAt: new Date().toISOString(),
      partialDay: true,
    },
    versions: [
      version(HASH_C, '2.5.0', '6.0.0', 60, 36, [
        possible('JS_FATAL_ERRORS', 'error', {
          issues: buildErrorIssues().map((issue) => ({
            id: issue.id,
            errorName: issue.errorName,
            message: issue.message,
            count: issue.occurrenceCount,
          })),
          total: 5,
          totalIsMinimum: true,
        }),
        concentrated('os', 'android 36', [50, 16], [10, 20]),
        possible('NATIVE_DEPS_CHANGED', 'warning', {
          changes: DEPENDENCY_CHANGES.map(
            ([name, packageVersion, bundleVersion]) => ({
              name,
              packageVersion,
              bundleVersion,
            }),
          ),
          total: 12,
        }),
      ]),
      version(HASH_B, '2.4.0', '6.0.0', 30, 0, [
        {
          code: 'BUNDLE_FOR_OTHER_PACKAGE',
          severity: 'error',
          certainty: 'likely',
          params: {
            bundleBytecode: 96,
            packageBytecode: 99,
            bundleRN: '0.80.2',
            packageRN: '0.88.1',
          },
        },
        possible('JS_ERRORS_NOT_FULLY_CHECKED', 'info', { checked: 500 }),
        concentrated('package', '6.0.0', [30, 0], [0, 216]),
      ]),
      version(HASH_A, '2.4.1', '5.2.0', 24, 90, [
        possible('SDK_FALSE_ROLLBACK', 'warning', {
          sdkVersion: '10.58.1',
          fixedIn: '10.62.3',
        }),
        possible('NO_JS_ERROR_RECEIVED', 'info'),
        concentrated('package', '5.2.0', [24, 90], [1, 30]),
      ]),
      version(HASH_A, '2.4.1', '5.1.0', 1, 30, [
        possible('NO_JS_ERROR_RECEIVED', 'info'),
        // Newer than this console, which leaves it out
        possible('FUTURE_CODE', 'info'),
      ]),
    ],
    truncated: false,
  };
}

function buildTrafficDays(days: number) {
  return Array.from({ length: days }, (_, offset) => {
    const scale = offset === 0 ? 0.6 : 1 - (offset % 7 === 6 ? 0.3 : 0);
    const requests = Math.round(48_000 * scale);
    const hourly = Array.from({ length: 24 }, (_, hour) =>
      Math.round(
        (requests / 24) *
          (hour >= 9 && hour <= 22 ? 1.4 : 0.4) *
          (offset === 0 && hour > 14 ? 0 : 1),
      ),
    );
    return {
      date: cstDate(offset),
      requests,
      dau: Math.round(12_500 * scale),
      hourly,
      hit: {
        uptodate: Math.round(requests * 0.82),
        hdiff: Math.round(requests * 0.09),
        pdiff: Math.round(requests * 0.03),
        full: Math.round(requests * 0.02),
        paused: 0,
        expired: Math.round(requests * 0.005),
        blocked: offset < 3 ? Math.round(requests * 0.02) : 0,
        unknown_package: Math.round(requests * 0.015),
      },
      ipVersion: {
        v4: Math.round(requests * 0.71),
        v6: Math.round(requests * 0.28),
        unknown: Math.round(requests * 0.01),
      },
      hosts: {
        'update.react-native.cn': Math.round(requests * 0.7),
        'update.reactnative.cn': Math.round(requests * 0.3),
      },
      carriers: {
        电信: Math.round(requests * 0.38),
        移动: Math.round(requests * 0.31),
        联通: Math.round(requests * 0.18),
        广电: Math.round(requests * 0.02),
        云: Math.round(requests * 0.03),
        其他地区: Math.round(requests * 0.05),
        unknown: Math.round(requests * 0.03),
      },
      packages: [
        {
          packageVersion: '5.2.0',
          requests: Math.round(requests * 0.64),
          devices: Math.round(8_000 * scale),
        },
        {
          packageVersion: '5.1.0',
          requests: Math.round(requests * 0.3),
          devices: Math.round(3_900 * scale),
        },
        {
          packageVersion: '4.9.0',
          requests: Math.round(requests * 0.06),
          devices: 0,
        },
      ],
    };
  });
}

function buildBreakdownDays(days: number) {
  return Array.from({ length: days }, (_, offset) => {
    const scale = offset === 0 ? 0.6 : 1;
    const n = (value: number) => Math.round(value * scale);
    return {
      date: cstDate(offset),
      byOS: [
        {
          type: 'download_success',
          hash: HASH_A,
          name: '2.4.1',
          os: 'android',
          count: n(2_100),
        },
        {
          type: 'mark_success',
          hash: HASH_A,
          name: '2.4.1',
          os: 'android',
          count: n(1_950),
        },
        {
          type: 'download_success',
          hash: HASH_A,
          name: '2.4.1',
          os: 'ios',
          count: n(1_300),
        },
        {
          type: 'mark_success',
          hash: HASH_A,
          name: '2.4.1',
          os: 'ios',
          count: n(1_240),
        },
        {
          type: 'download_fail',
          hash: HASH_A,
          name: '2.4.1',
          os: 'android',
          count: n(85),
        },
        {
          type: 'patch_fail',
          hash: HASH_A,
          name: '2.4.1',
          os: 'android',
          count: n(12),
        },
        {
          type: 'rollback',
          hash: HASH_A,
          name: '2.4.1',
          os: 'ios',
          count: n(9),
        },
        {
          type: 'download_fail',
          hash: HASH_DELETED,
          name: null,
          os: 'android',
          count: n(20),
        },
        {
          type: 'rollback',
          hash: HASH_B,
          name: '2.4.0',
          os: 'harmony',
          count: n(3),
        },
        {
          type: 'mark_success',
          hash: HASH_B,
          name: '2.4.0',
          os: 'harmony',
          count: n(40),
        },
        {
          type: 'incompatible_bundle',
          hash: HASH_B,
          name: '2.4.0',
          os: 'android',
          count: n(12),
        },
      ],
      byReason: [
        {
          type: 'download_fail',
          hash: HASH_A,
          name: '2.4.1',
          reason: 'network',
          count: n(48),
        },
        {
          type: 'download_fail',
          hash: HASH_A,
          name: '2.4.1',
          reason: 'timeout',
          count: n(22),
        },
        {
          type: 'download_fail',
          hash: HASH_DELETED,
          name: null,
          reason: 'http_4xx',
          count: n(20),
        },
        {
          type: 'download_fail',
          hash: HASH_A,
          name: '2.4.1',
          reason: 'no_space',
          count: n(15),
        },
        {
          type: 'patch_fail',
          hash: HASH_A,
          name: '2.4.1',
          reason: 'crc_mismatch',
          count: n(7),
        },
        {
          type: 'patch_fail',
          hash: HASH_A,
          name: '2.4.1',
          reason: 'other:ENOENT',
          count: n(5),
        },
      ],
      byCarrier: [
        { type: 'download_success', carrier: '电信', count: n(1_400) },
        { type: 'download_success', carrier: '移动', count: n(1_200) },
        { type: 'download_success', carrier: '联通', count: n(700) },
        { type: 'download_fail', carrier: '移动', count: n(70) },
        { type: 'download_fail', carrier: '电信', count: n(25) },
        { type: 'download_fail', carrier: '联通', count: n(10) },
        { type: 'mark_success', carrier: '电信', count: n(1_350) },
        { type: 'rollback', carrier: '电信', count: n(6) },
        { type: 'incompatible_bundle', carrier: '移动', count: n(12) },
      ],
    };
  });
}

function buildVersionFunnel(days: number) {
  const scale = Math.min(days, 7) / 7;
  const s = (value: number) => Math.round(value * scale);
  return {
    days,
    start: new Date(Date.now() - (days - 1) * DAY_MS)
      .toISOString()
      .slice(0, 10),
    end: new Date().toISOString().slice(0, 10),
    hourlyFrom: new Date(Date.now() - DAY_MS).toISOString().slice(0, 10),
    dauToday: 7_500,
    truncated: days > 14,
    versions: [
      {
        hash: HASH_A,
        name: '2.4.1',
        served: {
          hdiff: s(21_000),
          pdiff: s(6_200),
          full: s(900),
          fullPending: s(300),
          exp: s(1_200),
        },
        events: {
          downloadSuccess: s(23_800),
          downloadFail: s(735),
          patchFail: s(84),
          markSuccess: s(22_300),
          rollback: s(63),
        },
        adopted: { mark: 6_120, download: 6_480 },
        lag: {
          downloadSuccess: {
            lt1h: 9_000,
            '1h-6h': 7_500,
            '6h-24h': 4_800,
            '1d-3d': 2_000,
            '3d-7d': 400,
            gt7d: 100,
          },
          markSuccess: {
            lt1h: 6_000,
            '1h-6h': 7_000,
            '6h-24h': 6_300,
            '1d-3d': 2_500,
            '3d-7d': 400,
            gt7d: 100,
          },
        },
        byPackage: [
          {
            packageVersion: '5.2.0',
            served: {
              hdiff: s(15_000),
              pdiff: s(4_000),
              full: s(600),
              fullPending: s(300),
              exp: s(1_200),
            },
            events: {
              downloadSuccess: s(17_000),
              downloadFail: s(500),
              patchFail: s(60),
              markSuccess: s(16_000),
              rollback: s(40),
            },
          },
          {
            packageVersion: '5.1.0',
            served: {
              hdiff: s(6_000),
              pdiff: s(2_200),
              full: s(300),
              fullPending: 0,
              exp: 0,
            },
            events: {
              downloadSuccess: s(6_800),
              downloadFail: s(235),
              patchFail: s(24),
              markSuccess: s(6_300),
              rollback: s(23),
            },
          },
        ],
      },
      {
        hash: HASH_B,
        name: '2.4.0',
        served: {
          hdiff: s(1_200),
          pdiff: s(300),
          full: s(50),
          fullPending: 0,
          exp: 0,
        },
        events: {
          downloadSuccess: s(1_400),
          downloadFail: s(30),
          patchFail: s(2),
          markSuccess: s(1_100),
          rollback: s(90),
        },
        adopted: { mark: 3_900, download: 4_100 },
        lag: {
          downloadSuccess: {
            lt1h: 2_000,
            '1h-6h': 1_500,
            '6h-24h': 900,
            gt7d: 3_000,
          },
          markSuccess: null,
        },
        byPackage: [
          {
            packageVersion: '5.2.0',
            served: {
              hdiff: s(1_200),
              pdiff: s(300),
              full: s(50),
              fullPending: 0,
              exp: 0,
            },
            events: {
              downloadSuccess: s(1_400),
              downloadFail: s(30),
              patchFail: s(2),
              markSuccess: s(1_100),
              rollback: s(90),
            },
          },
        ],
      },
      {
        hash: HASH_DELETED,
        name: null,
        served: { hdiff: 0, pdiff: 0, full: 0, fullPending: 0, exp: 0 },
        events: {
          downloadSuccess: 0,
          downloadFail: s(140),
          patchFail: 0,
          markSuccess: 0,
          rollback: 0,
        },
        adopted: { mark: 120, download: 300 },
        lag: { downloadSuccess: null, markSuccess: null },
        byPackage: [],
      },
    ],
  };
}

const daysParam = (path: string) => {
  const raw = new URLSearchParams(path.slice(path.indexOf('?') + 1)).get(
    'days',
  );
  const days = Number(raw);
  return Number.isFinite(days) && days > 0 ? Math.min(days, 35) : 7;
};

export function getVersionHealthDevMock(method: string, path: string) {
  if (method !== 'get') return null;
  if (path === '/app/list') return { data: apps };
  if (path === '/user/me') {
    return { id: 1, name: 'mock', email: 'mock@example.com', admin: true };
  }
  if (path.startsWith('/metrics/app/events/breakdown?')) {
    return { days: buildBreakdownDays(daysParam(path)), retentionDays: 35 };
  }
  if (path.startsWith('/metrics/app/events/devices?')) {
    return {
      status: 'observed',
      limited: false,
      failures: 42,
      rollbacks: 3,
      byOS: [
        { os: 'android 36', failures: 18, rollbacks: 2 },
        { os: 'android 35', failures: 12, rollbacks: null },
        { os: 'ios 18.5', failures: 6, rollbacks: 1 },
      ],
      byReason: [
        { reason: 'network', devices: 20 },
        { reason: 'zip', devices: 1 },
      ],
      retentionDays: 35,
    };
  }
  if (path.startsWith('/metrics/app/rollback-diagnosis?')) {
    return buildRollbackDiagnosis(daysParam(path));
  }
  const errorPath = /^\/app\/\d+\/errors(?:\/(\d+)$|\?(.*)$)/.exec(path);
  if (errorPath) {
    const issues = buildErrorIssues();
    if (errorPath[1]) {
      return issues.find((issue) => issue.id === Number(errorPath[1])) ?? null;
    }
    const data: ClientErrorIssueSummary[] =
      new URLSearchParams(errorPath[2]).get('fatal') === 'false' ? [] : issues;
    return { data, count: data.length };
  }
  if (path.startsWith('/metrics/app/events?')) {
    return { dict, data: buildSeries() };
  }
  if (path.startsWith('/metrics/app/traffic?')) {
    return { days: buildTrafficDays(daysParam(path)), retentionDays: 35 };
  }
  if (path.startsWith('/metrics/app/versions?')) {
    return buildVersionFunnel(daysParam(path));
  }
  if (path.startsWith('/metrics/app/geo?')) {
    return {
      days: buildTrafficDays(daysParam(path)).map((day) => ({
        date: day.date,
        requests: day.requests,
        regions: {
          广东: Math.round(day.requests * 0.3),
          北京: Math.round(day.requests * 0.2),
          US: Math.round(day.requests * 0.1),
          未知: Math.round(day.requests * 0.05),
        },
      })),
      retentionDays: 35,
      regionResolver: true,
    };
  }
  if (path.startsWith('/metrics/app?')) {
    return { dict, data: buildSeries() };
  }
  return null;
}

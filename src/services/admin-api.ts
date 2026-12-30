import type { ConfigSchemaResult } from '@/pages/admin-config.logic';
import type {
  AdminApp,
  AdminCliTrace,
  AdminEmailDomain,
  AdminUser,
  AdminVersion,
  DeletedAccountRecord,
  DeletedAppRecord,
  Quota,
  SystemDeployStatus,
  SystemInstance,
  SystemNpmInfo,
} from '@/types';
import type { InternalMetricsResponse } from './api';
import request from './request';
import type { RequestOptions } from './response';

export type WriteOperationDimension = 'path' | 'region' | 'client';

export type WriteOperationDay = {
  date: string;
  values: Record<string, number>;
};

export type NodeTelemetrySnapshot = {
  version: number;
  nodeId: string;
  hostname: string;
  publishedAt: string;
  metrics: InternalMetricsResponse;
  instances: SystemInstance[];
  deployStatuses: Record<string, SystemDeployStatus>;
};

export type NodeTelemetryBatch = {
  data: Array<{
    nodeId: string;
    snapshot: NodeTelemetrySnapshot | null;
  }>;
  generatedAt: string;
};

// GET /admin/system/storage：information_schema 估算与 OSS GetBucketStat 汇总，
// 两个分区各自可用，单边失败不影响另一边。
export type StorageUsageError =
  'not_configured' | 'access_denied' | 'unavailable';

export type StorageUsageTable = {
  name: string;
  rowsEstimate: number;
  dataBytes: number;
  indexBytes: number;
  freeBytes: number;
  totalBytes: number;
};

export type StorageUsageClass = {
  class:
    | 'standard'
    | 'infrequentAccess'
    | 'archive'
    | 'coldArchive'
    | 'deepColdArchive';
  bytes: number;
  realBytes: number;
  objectCount: number;
};

export type StorageUsageSnapshot = {
  generatedAt: string;
  database: {
    available: boolean;
    error?: StorageUsageError;
    schema?: string;
    rowsEstimate: number;
    dataBytes: number;
    indexBytes: number;
    freeBytes: number;
    totalBytes: number;
    tables: StorageUsageTable[];
  };
  oss: {
    available: boolean;
    error?: StorageUsageError;
    bucket?: string;
    storageBytes: number;
    objectCount: number;
    multipartUploadCount: number;
    statUpdatedAt: string | null;
    classes: StorageUsageClass[];
  };
};

// GET /admin/system/redis：共享 Redis 的一次 INFO（每节点缓存 10 秒）加上
// 应答节点自己的连接池与熔断器。Redis 不可用时仍返回 200，available=false。
export type RedisCircuit = {
  group: 'default' | 'cache-read' | 'state-read' | 'write';
  open: boolean;
};

export type RedisStatusSnapshot = {
  generatedAt: string;
  available: boolean;
  error?: 'unavailable';
  latencyMs: number;
  server: {
    version: string;
    mode: string;
    role: string;
    uptimeSeconds: number;
    replicas: number;
  };
  clients: {
    connected: number;
    blocked: number;
    pubsub: number;
    max: number;
    rejected: number;
  };
  memory: {
    usedBytes: number;
    rssBytes: number;
    peakBytes: number;
    /** 0 表示未设置 maxmemory。 */
    maxBytes: number;
    policy: string;
    fragmentationRatio: number;
  };
  stats: {
    opsPerSec: number;
    /** INFO 的 instantaneous_*_kbps，单位实为 KB/s。 */
    inputKbps: number;
    outputKbps: number;
    totalCommands: number;
    keyspaceHits: number;
    keyspaceMisses: number;
    hitRate: number | null;
    expiredKeys: number;
    evictedKeys: number;
    errorReplies: number;
  };
  keyspace: { db: string; keys: number; expires: number; avgTtlMs: number }[];
  errors: { prefix: string; count: number }[];
  node: {
    hostname?: string;
    pool: {
      poolSize: number;
      totalConns: number;
      idleConns: number;
      pendingRequests: number;
      hits: number;
      misses: number;
      timeouts: number;
      waitCount: number;
      staleConns: number;
    };
    circuits: RedisCircuit[];
  };
};

// GET /admin/system/cdn：应答的 origin 实时查询各自建 CDN 节点，时间是 Unix 秒。
// 查询失败的节点带 error，其余字段为空。
export type CdnStatsWindow = {
  coveredSeconds: number;
  requests: number;
  getRequests: number;
  headRequests: number;
  bytesSent: number;
  cacheHits: number;
  cacheMisses: number;
  hitBytes: number;
  status2xx: number;
  status3xx: number;
  status4xx: number;
  status5xx: number;
  getTimeMsSum: number;
  txBytes: number;
  rxBytes: number;
  // 只算有响应体的 GET，不含分流的 302。节点升级前的流量不计入，全为 0 时展示为「-」。
  downloads: number;
  downloadTimeMsSum: number;
  medianDownloadMs: number;
  peakTxMbps: number;
};

export type CdnNodeStats = {
  host: string;
  error?: 'unreachable';
  generatedAt: number;
  nginx: string;
  shedMonitor: string;
  shedActive: boolean;
  shedOnLastHour: number;
  activeConnections: number;
  cacheUsedBytes: number;
  cacheTotalBytes: number;
  certNotAfter: number;
  cpuCount: number;
  cpuPercent: number;
  load1: number;
  load5: number;
  load15: number;
  memoryTotalBytes: number;
  memoryAvailableBytes: number;
  windows: {
    last5m: CdnStatsWindow;
    last24h: CdnStatsWindow;
  };
};

export type CdnStatsSnapshot = {
  generatedAt: string;
  nodes: CdnNodeStats[];
};

export type CdnWindowName =
  'last1h' | 'today' | 'yesterday' | 'last7d' | 'last30d' | 'last90d';

// GET /admin/system/cdn?window=：只查一个时段，切换 Tab 时才请求。
export type CdnWindowSnapshot = {
  generatedAt: string;
  window: CdnWindowName;
  nodes: { host: string; error?: 'unreachable'; window: CdnStatsWindow }[];
};

export type CustomOrderStatus = 'pending' | 'done' | 'cancelled';

export type CustomOrder = {
  orderNo: string;
  subject: string;
  amount: string;
  note: string;
  status: CustomOrderStatus;
  payUrl: string;
  createdBy: number | null;
  thirdOrderNo: string;
  payTime: string;
  createdAt: string;
  updatedAt: string;
};

export const adminApi = {
  // 自定义收款链接：任意金额/商品说明的支付宝订单
  listCustomOrders: (params: { limit: number; offset: number }) =>
    request<{ data: CustomOrder[]; count: number }>(
      'get',
      `/admin/custom-orders?limit=${params.limit}&offset=${params.offset}`,
    ),
  createCustomOrder: (input: {
    amount: string;
    subject: string;
    note?: string;
  }) => request<CustomOrder>('post', '/admin/custom-orders', input),
  cancelCustomOrder: (orderNo: string) =>
    request<CustomOrder>(
      'post',
      `/admin/custom-orders/${encodeURIComponent(orderNo)}/cancel`,
    ),
  getWorkerTaskStats: (days = 7) =>
    request<{ data: WorkerTaskDaySummary[] }>(
      'get',
      `/admin/system/worker/stats?days=${days}`,
      undefined,
      { suppressErrorToast: true },
    ),
  getStorageUsage: () =>
    request<StorageUsageSnapshot>('get', '/admin/system/storage', undefined, {
      suppressErrorToast: true,
    }),
  getRedisStatus: () =>
    request<RedisStatusSnapshot>('get', '/admin/system/redis', undefined, {
      suppressErrorToast: true,
    }),
  getCdnStats: () =>
    request<CdnStatsSnapshot>('get', '/admin/system/cdn', undefined, {
      suppressErrorToast: true,
    }),
  getCdnWindow: (window: CdnWindowName) =>
    request<CdnWindowSnapshot>(
      'get',
      `/admin/system/cdn?window=${window}`,
      undefined,
      { suppressErrorToast: true },
    ),
  getAnalyticsOverview: (days = 7) =>
    request<{ data: GlobalAnalyticsDay[] }>(
      'get',
      `/admin/analytics/overview?days=${days}`,
      undefined,
      { suppressErrorToast: true },
    ),
  getWriteOperationAnalytics: (dimension: WriteOperationDimension, days = 30) =>
    request<{ data: WriteOperationDay[] }>(
      'get',
      `/admin/analytics/write-operations?days=${days}&dimension=${dimension}`,
      undefined,
      { suppressErrorToast: true },
    ),
  getQuotaAlerts: () =>
    request<{
      data: { alerts: QuotaAlert[]; generatedAt: string | null } | null;
    }>('get', '/admin/analytics/quota-alerts', undefined, {
      suppressErrorToast: true,
    }),
  getGrowthStats: (days = 30) =>
    request<{ data: GrowthDay[] }>(
      'get',
      `/admin/analytics/growth?days=${days}`,
      undefined,
      { suppressErrorToast: true },
    ),
  getVersionHealthOverview: (days = 7) =>
    request<{ data: VersionHealthOverviewRow[] }>(
      'get',
      `/admin/analytics/version-health?days=${days}`,
      undefined,
      { suppressErrorToast: true },
    ),
  // admin config
  getConfig: () =>
    request<{ data?: Record<string, string> }>('get', `/admin/config`),
  setConfig: (key: string, value: string, options?: RequestOptions) =>
    request<{ key: string; value: string }>(
      'post',
      '/admin/config',
      { key, value },
      options,
    ),
  // 早于 schema 接口的服务端会返回 404，页面据此回退到原始编辑页
  getConfigSchema: () =>
    request<ConfigSchemaResult>('get', '/admin/config/schema', undefined, {
      suppressErrorToast: true,
    }),
  deleteConfig: (key: string) => request('delete', `/admin/config/${key}`),
  // admin user management
  searchUsers: (params?: {
    search?: string;
    /** 只看该邮箱域名下的用户，完全匹配 */
    domain?: string;
    status?: string;
    tier?: string;
    /** 手机号绑定情况，unbound 不含已豁免的账号 */
    phone?: 'bound' | 'unbound' | 'exempted';
    orderBy?: string;
    order?: 'asc' | 'desc';
    limit?: number;
    offset?: number;
  }) => {
    const queryParams = new URLSearchParams();
    if (params?.search) queryParams.set('search', params.search);
    if (params?.domain) queryParams.set('domain', params.domain);
    if (params?.status) queryParams.set('status', params.status);
    if (params?.tier) queryParams.set('tier', params.tier);
    if (params?.phone) queryParams.set('phone', params.phone);
    if (params?.orderBy) queryParams.set('orderBy', params.orderBy);
    if (params?.order) queryParams.set('order', params.order);
    if (params?.limit) queryParams.set('limit', String(params.limit));
    if (params?.offset !== undefined)
      queryParams.set('offset', String(params.offset));
    const query = queryParams.toString();
    return request<{ data: AdminUser[]; count: number }>(
      'get',
      query ? `/admin/users?${query}` : '/admin/users',
    );
  },
  listCliTraces: (params: {
    userId?: string;
    ip?: string;
    deviceId?: string;
    invocationId?: string;
    startDate?: string;
    endDate?: string;
    limit: number;
    offset: number;
  }) => {
    const queryParams = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined) queryParams.set(key, String(value));
    }
    return request<{ data: AdminCliTrace[]; count: number }>(
      'get',
      `/admin/cli-traces?${queryParams}`,
    );
  },
  /** 按邮箱、用户 ID、应用 ID 或 appKey 查已删除的账号与应用；不带条件返回最近的 */
  listDeletionRecords: (search: string) =>
    request<{
      accounts: DeletedAccountRecord[];
      apps: DeletedAppRecord[];
      limit: number;
    }>(
      'get',
      search
        ? `/admin/deletion-records?${new URLSearchParams({ search })}`
        : '/admin/deletion-records',
    ),
  listEmailDomains: (params: {
    search?: string;
    blocked?: 'true' | 'false';
    disposable?: 'true' | 'false';
    orderBy?: string;
    order?: 'asc' | 'desc';
    limit: number;
    offset: number;
  }) => {
    const queryParams = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined) queryParams.set(key, String(value));
    }
    return request<{ data: AdminEmailDomain[]; count: number }>(
      'get',
      `/admin/email-domains?${queryParams}`,
    );
  },
  blockEmailDomain: (domain: string, suspendUsers: boolean) =>
    request<{ domain: string; blocked: boolean; suspended: number }>(
      'post',
      '/admin/email-domains/block',
      { domain, suspendUsers },
    ),
  unblockEmailDomain: (domain: string, restoreUsers: boolean) =>
    request<{ domain: string; blocked: boolean; restored: number }>(
      'post',
      '/admin/email-domains/unblock',
      { domain, restoreUsers },
    ),
  previewEmailDomainPurge: (domains: string[]) =>
    request<{ matched: number; sample: string[] }>(
      'post',
      '/admin/email-domains/purge',
      { domains, dryRun: true },
    ),
  purgeEmailDomains: (domains: string[]) =>
    request<{ deleted: number; failed: number; remaining: number }>(
      'post',
      '/admin/email-domains/purge',
      { domains, dryRun: false },
    ),
  // 对已封禁的用户调用时，只改变是否停止热更新
  suspendUser: (id: number, stopUpdates: boolean) =>
    request<{ id: number; suspended: boolean; updatesStopped: boolean }>(
      'post',
      `/admin/users/${id}/suspend`,
      { stopUpdates },
    ),
  unsuspendUser: (id: number) =>
    request<{ id: number; suspended: boolean }>(
      'post',
      `/admin/users/${id}/unsuspend`,
    ),
  unbindUserPhone: (id: number) =>
    request<{ id: number; phone: null }>(
      'post',
      `/admin/users/${id}/phone-unbind`,
    ),
  deleteUser: (id: number) =>
    request<{ id: number; email: string; appCount: number; deleted: boolean }>(
      'delete',
      `/admin/users/${id}`,
    ),
  bulkDeleteDormant: (params: {
    minDormantDays: number;
    limit?: number;
    dryRun: boolean;
  }) =>
    request<{
      dryRun: boolean;
      minDormantDays: number;
      limit?: number;
      matched?: number;
      sample?: Array<{
        id: number;
        email: string;
        dormantMarkedAt: string | null;
      }>;
      deleted?: number;
      failed?: number;
      deletedEmails?: string[];
    }>('post', '/admin/users/dormant/bulk-delete', params),
  updateUser: (id: number, data: Partial<AdminUser>) =>
    request<AdminUser>('put', `/admin/users/${id}`, data),
  // admin app management
  searchApps: (
    params?:
      | string
      | {
          search?: string;
          platform?: string;
          status?: string;
          userId?: number;
          orderBy?: string;
          order?: 'asc' | 'desc';
          limit?: number;
          offset?: number;
        },
  ) => {
    const normalizedParams =
      typeof params === 'string' ? { search: params } : params;
    const queryParams = new URLSearchParams();
    if (normalizedParams?.search) {
      queryParams.set('search', normalizedParams.search);
    }
    if (normalizedParams?.platform) {
      queryParams.set('platform', normalizedParams.platform);
    }
    if (normalizedParams?.status) {
      queryParams.set('status', normalizedParams.status);
    }
    if (normalizedParams?.userId) {
      queryParams.set('userId', String(normalizedParams.userId));
    }
    if (normalizedParams?.orderBy) {
      queryParams.set('orderBy', normalizedParams.orderBy);
    }
    if (normalizedParams?.order) {
      queryParams.set('order', normalizedParams.order);
    }
    if (normalizedParams?.limit) {
      queryParams.set('limit', String(normalizedParams.limit));
    }
    if (normalizedParams?.offset) {
      queryParams.set('offset', String(normalizedParams.offset));
    }
    const query = queryParams.toString();
    return request<{ data: AdminApp[]; count: number }>(
      'get',
      query ? `/admin/apps?${query}` : '/admin/apps',
    );
  },
  blockApp: (id: number, reason: string) =>
    request<AdminApp>('post', `/admin/apps/${id}/block`, { reason }),
  unblockApp: (id: number) =>
    request<AdminApp>('post', `/admin/apps/${id}/unblock`),
  // admin version management
  searchVersions: (params?: { search?: string; appId?: number }) => {
    const queryParams = new URLSearchParams();
    if (params?.search) queryParams.set('search', params.search);
    if (params?.appId) queryParams.set('appId', String(params.appId));
    const query = queryParams.toString();
    return request<{ data: AdminVersion[] }>(
      'get',
      query ? `/admin/versions?${query}` : '/admin/versions',
    );
  },
  updateVersion: (id: number, data: Partial<AdminVersion>) =>
    request<AdminVersion>('put', `/admin/versions/${id}`, data),
  updateApp: (id: number, data: Partial<AdminApp>) =>
    request<AdminApp>('put', `/admin/apps/${id}`, data),
  getUserDetail: (id: number) =>
    request<{
      user: AdminUser & {
        createdAt: string;
        updatedAt: string;
        /** 完整号码，没绑定时为 null；旧服务端没有这几项 */
        phone?: string | null;
        phoneVerifiedAt?: string | null;
        phoneExemptedAt?: string | null;
        /** 最近一次过期的带自定义配额的套餐；旧服务端没有这一项 */
        expiredPlan?: {
          tier: string;
          tierExpiresAt: string;
          quota: Quota;
        } | null;
      };
      activity: {
        lastOperationAt: string | null;
        dormantMarkedAt: string | null;
      };
      quotaDetail: {
        limit: Quota;
        todayRemaining: number | null;
        todayUsed: number | null;
        last7Days: {
          counts: number[];
          avg: number;
        } | null;
      };
      apps: Array<
        Omit<AdminApp, 'checkCount'> & {
          checkCount: number | null;
          packagesCount: number;
        }
      >;
    }>('get', `/admin/users/${id}`),
  getAppPackages: (appId: number) =>
    request<{
      data: Array<{
        id: number;
        name: string;
        hash: string;
        status: string;
        buildTime: string | null;
        note: string | null;
        createdAt: string;
        updatedAt: string;
      }>;
    }>('get', `/admin/apps/${appId}/packages`),
  // admin system deploy
  getSystemInstances: (baseUrl?: string) =>
    request<{
      data: SystemInstance[];
      deployStatuses: Record<string, SystemDeployStatus>;
    }>('get', '/admin/system/instances', undefined, {
      baseUrl,
      suppressErrorToast: true,
    }),
  getNodeSnapshots: (nodeIds: string[], baseUrl?: string) =>
    request<NodeTelemetryBatch>(
      'get',
      `/admin/system/node-snapshots?nodes=${encodeURIComponent(nodeIds.join(','))}`,
      undefined,
      { baseUrl, suppressErrorToast: true },
    ),
  getSystemNpmInfo: (baseUrl?: string) =>
    request<SystemNpmInfo>('get', '/admin/system/npm', undefined, {
      baseUrl,
      suppressErrorToast: true,
    }),
  restartInstance: ({
    instanceId,
    baseUrl,
  }: {
    instanceId: string;
    baseUrl?: string;
  }) =>
    request<{ queued: boolean }>(
      'post',
      `/admin/system/instances/${encodeURIComponent(instanceId)}/command`,
      { action: 'restart' },
      { baseUrl },
    ),
  // 更新/回滚是节点级操作:全局安装一次,本机所有进程滚动重启
  updateNode: ({ version, baseUrl }: { version: string; baseUrl?: string }) =>
    request<{ queued: boolean }>(
      'post',
      '/admin/system/update',
      { version },
      { baseUrl },
    ),
};

import type {
  AppEventBreakdownResponse,
  AppFailureDevicesResponse,
  AppTrafficResponse,
  VersionFunnelResponse,
} from '@/pages/app-insights/types';
import type { RollbackDiagnosisResponse } from '@/pages/version-health-diagnosis.logic';
import type {
  AccountMember,
  ApiToken,
  App,
  AppTransfer,
  AuditLog,
  Binding,
  BindingDiffStatus,
  McpToken,
  MemberRole,
  Package,
  Quota,
  ServerStatus,
  User,
  Version,
  Workspace,
} from '@/types';
import request from './request';

type BindingRequest = {
  versionId: number;
  packageId: number;
  rollout?: number | null;
  config?: Record<string, any>;
};

type UpsertBindingsParams = { appId: number } & (
  | {
      versionId: number;
      packageIds: number[];
      rollout?: number | null;
      config?: Record<string, any>;
    }
  | {
      bindings: BindingRequest[];
    }
);

type BillingProduct = {
  price: number;
  title: string;
  summary: string;
};

type BillingTier = {
  key: string;
  product: BillingProduct;
  quota: Quota | null;
  annualPrice: number;
  monthlyPrice: number;
};

type CheckUpdateAddon = {
  annualPrice: number;
  eligibilityMessage?: string;
  minTier?: string;
  monthlyUnitPrice: number;
  quota: number;
  summary: string;
  targetTier: string;
  title: string;
};

type OrderQuote = {
  amount: number;
  billing?: {
    annualPrice: number;
    billingCycle: 'month' | 'year';
    billingMonths: number;
    monthlyPrice: number;
    requestedMonths: number;
    switchedToAnnual: boolean;
  };
  proration?: {
    amount: number;
    annualAmount?: number;
    annualDelta?: number;
    dailyAmount: number;
    days: number;
    mode: 'month' | 'year';
    monthlyDelta?: number;
    thresholdMonths?: number;
  };
  tier: string;
  type: 'buy' | 'upgrade';
};

type OrderQuoteOption = {
  checkUpdateAddonUnits?: number;
  key: string;
  months?: number;
  quote: OrderQuote;
  tier?: string;
};

type OrderQuotes = {
  checkUpdateAddons: OrderQuoteOption[];
  current: {
    checkUpdateAddonMonthlyPrice: number;
    checkUpdateAddonUnits: number;
  };
  renewals: OrderQuoteOption[];
  upgrades: OrderQuoteOption[];
};

// 地区分布：服务端按北京时间自然日累加每个应用的完成请求地区，今日那一条边跑边涨。
export interface AppGeoDay {
  date: string;
  requests: number;
  regions: Record<string, number>;
}

/** 本人名下全部应用近 days 天的请求里，来自中国大陆以外的占比（0–100） */
export interface OverseasShare {
  suggestCresc: boolean;
  percent: number;
  days: number;
}

export interface AppGeoResponse {
  days: AppGeoDay[];
  retentionDays: number;
  regionResolver: boolean;
}

export type InternalMetricCounter = {
  labels: Record<string, string>;
  name: string;
  value: number;
};

export type InternalMetricDuration = {
  avgMs: number;
  buckets: Record<string, number>;
  count: number;
  labels: Record<string, string>;
  maxMs: number;
  minMs: number;
  name: string;
  p50Ms: number | null;
  p95Ms: number | null;
  p99Ms: number | null;
  totalMs: number;
};

export type InternalMetricsBucket = {
  counters: InternalMetricCounter[];
  durations: InternalMetricDuration[];
  end: string;
  start: string;
};

export type InternalMetricsResponse = {
  buckets?: InternalMetricsBucket[];
  config: {
    bucketCount: number;
    bucketMs: number;
    durationBucketsMs: number[];
  };
  counters: InternalMetricCounter[];
  durations: InternalMetricDuration[];
  generatedAt: string;
  process: {
    memory: {
      arrayBuffers: number;
      external: number;
      heapTotal: number;
      heapUsed: number;
      rss: number;
    };
    pid: number;
    uptimeSeconds: number;
  };
};

export type InternalApi5xxEvent = {
  durationMs: number;
  errorCode?: string;
  errorName?: string;
  hostname: string;
  id: number;
  message?: string;
  method: string;
  path: string;
  pid: number;
  requestId?: string;
  statusCode: number;
  time: string;
};

export type InternalApi5xxEventsResponse = {
  capacity: number;
  data: InternalApi5xxEvent[];
  generatedAt: string;
  hasMore: boolean;
  limit: number;
  log?: {
    ignored: number;
    parseErrors: number;
    paths: string[];
    readBytes: number;
  };
  offset: number;
  total: number;
};

export type ClientErrorIssueSummary = {
  id: number;
  versionId: number;
  hash: string;
  versionName: string;
  errorName: string;
  message: string;
  fatal: boolean;
  occurrenceCount: number;
  packageVersion?: string;
  os?: string;
  firstSeenAt: string;
  lastSeenAt: string;
  sourceMapAvailable: boolean;
};

export type ClientErrorIssueDetail = ClientErrorIssueSummary & {
  fingerprint: string;
  rawStack: string;
  componentStack?: string;
  rnu?: string;
  rn?: string;
  context?: Record<string, unknown>;
};

export type SymbolicatedSnippetLine = {
  number: number;
  text: string;
};

export type SymbolicatedSnippet = {
  source: string;
  line: number;
  column: number;
  lines: SymbolicatedSnippetLine[];
};

/** 服务端符号化结果：页面直接渲染，无需再下载 sourcemap。 */
export type SymbolicatedError = {
  stack: string;
  mappedFrames: number;
  totalFrames: number;
  firstSnippet?: SymbolicatedSnippet;
};

export const api = {
  login: (params: { email: string; pwd: string }) =>
    request<{ token?: string }>('post', '/user/login', params, {
      suppressErrorToast: true,
    }),
  logout: () =>
    request('post', '/user/logout', undefined, { suppressErrorToast: true }),
  activate: (params: { token: string; pwd?: string }) =>
    request<{ userId: number; alreadyActive?: boolean }>(
      'post',
      '/user/activate',
      params,
      { suppressErrorToast: true },
    ),
  me: () => request<User>('get', '/user/me'),
  // 只用来决定要不要显示一条推荐横幅，读不到就不显示，不弹错误提示
  overseasShare: () =>
    request<OverseasShare>('get', '/user/overseas', undefined, {
      suppressErrorToast: true,
    }),
  // 不鉴权、也不弹错误提示：页脚少一个版本号不值得打扰任何人。
  serverStatus: () =>
    request<ServerStatus>('get', '/status', undefined, {
      suppressErrorToast: true,
    }),
  sendEmail: (params: { email: string }) =>
    request('post', '/user/activate/sendmail', params),
  resetpwdSendMail: (params: { email: string }) =>
    request('post', '/user/resetpwd/sendmail', params),
  // 服务端可能还没有这个接口，读不到时由调用方回退，不弹错误提示
  registerOptions: () =>
    request<{ phoneRequired?: boolean; captcha?: unknown }>(
      'get',
      '/user/register/options',
      undefined,
      { suppressErrorToast: true },
    ),
  // captchaPass 可以代替 captchaVerifyParam 发另一种验证码，只能用一次
  sendRegisterEmailCode: (params: {
    email: string;
    captchaVerifyParam?: string;
    captchaPass?: string;
  }) =>
    request<{ captchaPass?: string }>(
      'post',
      '/user/register/email-code',
      params,
    ),
  sendRegisterSmsCode: (params: {
    email: string;
    phone: string;
    captchaVerifyParam?: string;
    captchaPass?: string;
  }) =>
    request<{ captchaPass?: string }>(
      'post',
      '/user/register/sms-code',
      params,
    ),
  register: (params: { [key: string]: string }) =>
    request<{ token: string }>('post', '/user/register', params),
  resetPwd: (params: { token: string; newPwd: string }) =>
    request('post', '/user/resetpwd/reset', params),
  requestEmailChange: (params: { newEmail: string; pwd: string }) =>
    request<{ message: string }>('post', '/user/email/change-request', params, {
      suppressErrorToast: true,
    }),
  confirmEmailChange: (params: { token: string }) =>
    request<{ token: string; userId: number }>(
      'post',
      '/user/email/confirm',
      params,
      { suppressErrorToast: true },
    ),
  revertEmailChange: (params: { token: string }) =>
    request<{ userId: number }>('post', '/user/email/revert', params, {
      suppressErrorToast: true,
    }),
  changePassword: (params: { currentPwd: string; newPwd: string }) =>
    request<{ token: string; userId: number }>(
      'post',
      '/user/password/change',
      params,
      { suppressErrorToast: true },
    ),
  sendBindPhoneSmsCode: (params: {
    phone: string;
    captchaVerifyParam: string;
  }) => request('post', '/user/phone/sms-code', params),
  bindPhone: (params: { phone: string; smsCode: string }) =>
    request<{ phone: string }>('post', '/user/phone/bind', params),
  requestAccountDeletion: (params: { pwd: string }) =>
    request<{ message: string }>('post', '/user/delete/request', params, {
      suppressErrorToast: true,
    }),
  confirmAccountDeletion: (params: { token: string }) =>
    request<{ userId: number; deletionScheduledAt: string }>(
      'post',
      '/user/delete/confirm',
      params,
      { suppressErrorToast: true },
    ),
  cancelAccountDeletion: () =>
    request<{ userId: number }>('post', '/user/delete/cancel', undefined, {
      suppressErrorToast: true,
    }),
  // app
  appList: () => request<{ data: App[] }>('get', '/app/list'),
  getApp: (appId: number) => request<App>('get', `/app/${appId}`),
  deleteApp: (appId: number) => request('delete', `/app/${appId}`),
  createApp: (params: { name: string; platform: string }) =>
    request<{ id: number }>('post', '/app/create', params).then((response) => {
      if (!response) throw Error('Failed to create app');
      return response.id;
    }),
  updateApp: (
    appId: number,
    params: Omit<App, 'appKey' | 'checkCount' | 'id' | 'platform'>,
  ) => request('put', `/app/${appId}`, params),
  // package
  getPackages: (appId: number) =>
    request<{ data: Package[]; count: number }>(
      'get',
      `/app/${appId}/package/list?limit=1000`,
    ),
  // 只要数量时别拉 1000 条完整包列表，账户页对每个应用都要问一遍。
  getPackageCount: (appId: number) =>
    request<{ data: Package[]; count: number }>(
      'get',
      `/app/${appId}/package/list?limit=1`,
    ).then((response) => response.count ?? response.data?.length ?? 0),
  updatePackage: ({
    appId,
    packageId,
    params,
  }: {
    appId: number;
    packageId: number;
    params: {
      note?: string;
      status?: Package['status'];
      versionId?: number | null;
    };
  }) => request('put', `/app/${appId}/package/${packageId}`, params),
  deletePackage: ({ appId, packageId }: { appId: number; packageId: number }) =>
    request('delete', `/app/${appId}/package/${packageId}`),
  deletePackages: ({
    appId,
    packageIds,
  }: {
    appId: number;
    packageIds: number[];
  }) => request('delete', `/app/${appId}/package`, { packageIds }),
  // version
  getVersions: ({
    appId,
    offset = 0,
    limit = 1000,
  }: {
    appId: number;
    offset?: number;
    limit?: number;
  }) =>
    request<{ data: Version[]; count: number }>(
      'get',
      `/app/${appId}/version/list?offset=${offset}&limit=${limit}`,
    ),
  updateVersion: ({
    versionId,
    appId,
    params,
  }: {
    versionId: number;
    appId: number;
    params: Partial<Omit<Version, 'id' | 'packages'>>;
  }) => request('put', `/app/${appId}/version/${versionId}`, params),
  deleteVersion: ({ appId, versionId }: { appId: number; versionId: number }) =>
    request('delete', `/app/${appId}/version/${versionId}`),
  deleteVersions: ({
    appId,
    versionIds,
  }: {
    appId: number;
    versionIds: number[];
  }) =>
    request<{ count: number }>('delete', `/app/${appId}/version`, {
      versionIds,
    }),
  // order
  getOrderBillingConfig: () =>
    request<{
      annualBillingMonths: number;
      checkUpdateAddon?: CheckUpdateAddon;
      monthlyPriceFactor: number;
      tiers: BillingTier[];
    }>('get', '/orders/billing', undefined, { suppressErrorToast: true }),
  createOrder: (params: {
    checkUpdateAddonUnits?: number;
    months?: number;
    tier?: string;
  }) =>
    request<{
      amount?: number | string;
      billing?: {
        annualPrice: number;
        billingCycle: 'month' | 'year';
        billingMonths: number;
        monthlyPrice: number;
        requestedMonths: number;
        switchedToAnnual: boolean;
      };
      payUrl: string;
    }>('post', '/orders', params),
  getOrderQuotes: () =>
    request<OrderQuotes>('get', '/orders/quote', undefined, {
      suppressErrorToast: true,
    }),
  // binding
  getBinding: (appId: number) =>
    request<{ data: Binding[] }>('get', `/app/${appId}/binding`),
  upsertBinding: ({
    appId,
    versionId,
    packageId,
    rollout,
    config,
  }: {
    appId: number;
    versionId: number;
    packageId: number;
    rollout?: number | null;
    config?: Record<string, any>;
  }) =>
    request('post', `/app/${appId}/binding/`, {
      versionId,
      rollout,
      config,
      packageId,
    }),
  upsertBindings: ({ appId, ...params }: UpsertBindingsParams) =>
    request('post', `/app/${appId}/binding/`, params),
  deleteBinding: ({ appId, bindingId }: { appId: number; bindingId: number }) =>
    request('delete', `/app/${appId}/binding/${bindingId}`),
  // 补丁生成状态；旧版服务端没有该端点，404 时静默降级为不显示
  getDiffStatus: (appId: number) =>
    request<{ data: BindingDiffStatus[] }>(
      'get',
      `/app/${appId}/binding/diffStatus`,
      undefined,
      { suppressErrorToast: true },
    ),
  // audit logs
  getAuditLogs: ({
    offset = 0,
    limit = 20,
    startDate,
    endDate,
  }: {
    offset?: number;
    limit?: number;
    startDate?: string;
    endDate?: string;
  }) => {
    const params = new URLSearchParams({
      offset: String(offset),
      limit: String(limit),
    });
    if (startDate) params.set('startDate', startDate);
    if (endDate) params.set('endDate', endDate);
    // 总数字段两代服务端叫法不同(count / total),都保留
    return request<{ data: AuditLog[]; count?: number; total?: number }>(
      'get',
      `/audit/logs?${params.toString()}`,
    );
  },
  // global metrics
  getGlobalMetrics: (params: {
    start: string;
    end: string;
    mode?: 'pv' | 'uv';
  }) =>
    request<{
      dict: string[];
      data: Array<{ time: string; data: Array<[number, number]> }>;
    }>(
      'get',
      `/metrics/global?start=${encodeURIComponent(params.start)}&end=${encodeURIComponent(params.end)}&mode=${params.mode || 'pv'}`,
    ),
  getAppMetrics: (params: { appKey: string; start: string; end: string }) =>
    request<{
      dict: string[];
      data: Array<{ time: string; data: Array<[number, number]> }>;
    }>(
      'get',
      `/metrics/app?appKey=${encodeURIComponent(params.appKey)}&start=${encodeURIComponent(params.start)}&end=${encodeURIComponent(params.end)}`,
    ),
  // 完成的查询热更请求按地区的每日分布(北京时间自然日,今日实时累计)
  getAppGeo: (params: { appKey: string; days: number }) =>
    request<AppGeoResponse>(
      'get',
      `/metrics/app/geo?appKey=${encodeURIComponent(params.appKey)}&days=${params.days}`,
    ),
  // 以下三个按应用的洞察接口与 geo 同一授权边界；分析存储不可用时服务端
  // 返回 503 + analyticsUnavailableMessage，由页面就地展示而不是全局弹 toast。
  getAppTraffic: (params: { appKey: string; days: number }) =>
    request<AppTrafficResponse>(
      'get',
      `/metrics/app/traffic?appKey=${encodeURIComponent(params.appKey)}&days=${params.days}`,
      undefined,
      { suppressErrorToast: true },
    ),
  getAppEventBreakdown: (params: { appKey: string; days: number }) =>
    request<AppEventBreakdownResponse>(
      'get',
      `/metrics/app/events/breakdown?appKey=${encodeURIComponent(params.appKey)}&days=${params.days}`,
      undefined,
      { suppressErrorToast: true },
    ),
  getAppFailureDevices: (params: {
    appKey: string;
    days: number;
    hash?: string;
  }) =>
    request<AppFailureDevicesResponse>(
      'get',
      `/metrics/app/events/devices?appKey=${encodeURIComponent(params.appKey)}&days=${params.days}${params.hash ? `&hash=${encodeURIComponent(params.hash)}` : ''}`,
      undefined,
      { suppressErrorToast: true },
    ),
  getAppVersionFunnel: (params: { appKey: string; days: number }) =>
    request<VersionFunnelResponse>(
      'get',
      `/metrics/app/versions?appKey=${encodeURIComponent(params.appKey)}&days=${params.days}`,
      undefined,
      { suppressErrorToast: true },
    ),
  // 回滚率偏高的可能原因。旧服务端返回 404，此时页面不显示原因。
  getRollbackDiagnosis: (params: { appKey: string; days: number }) =>
    request<RollbackDiagnosisResponse>(
      'get',
      `/metrics/app/rollback-diagnosis?appKey=${encodeURIComponent(params.appKey)}&days=${params.days}`,
      undefined,
      { suppressErrorToast: true },
    ),
  // 客户端热更生命周期事件(版本健康度),dict 项形如 `${type}${版本名}`
  getAppEventsMetrics: (params: {
    appKey: string;
    start: string;
    end: string;
  }) =>
    request<{
      dict: string[];
      data: Array<{ time: string; data: Array<[number, number]> }>;
    }>(
      'get',
      `/metrics/app/events?appKey=${encodeURIComponent(params.appKey)}&start=${encodeURIComponent(params.start)}&end=${encodeURIComponent(params.end)}`,
    ),
  getAppEventsDaily: (params: { appKey: string; start: string; end: string }) =>
    request<{
      rows: Array<{
        date: string;
        hash: string;
        name: string | null;
        packageVersion: string;
        type: string;
        count: number;
      }>;
    }>(
      'get',
      `/metrics/app/events/daily?appKey=${encodeURIComponent(params.appKey)}&start=${encodeURIComponent(params.start)}&end=${encodeURIComponent(params.end)}`,
    ),
  getClientErrors: (params: {
    appId: number;
    start: string;
    end: string;
    offset?: number;
    limit?: number;
    hash?: string;
    fatal?: boolean;
  }) => {
    const query = new URLSearchParams({
      start: params.start,
      end: params.end,
      offset: String(params.offset ?? 0),
      limit: String(params.limit ?? 20),
    });
    if (params.hash) query.set('hash', params.hash);
    if (params.fatal !== undefined) query.set('fatal', String(params.fatal));
    return request<{ data: ClientErrorIssueSummary[]; count: number }>(
      'get',
      `/app/${params.appId}/errors?${query.toString()}`,
    );
  },
  getClientError: (appId: number, issueId: number) =>
    request<ClientErrorIssueDetail>('get', `/app/${appId}/errors/${issueId}`),
  // 失败场景（无 sourcemap / 存储暂不可用 / 旧服务端没有该路由）由错误详情
  // 抽屉就地提示，不值得全局弹一次 toast。
  getSymbolicatedError: (appId: number, issueId: number) =>
    request<SymbolicatedError>(
      'get',
      `/app/${appId}/errors/${issueId}/symbolicated`,
      undefined,
      { suppressErrorToast: true },
    ),
  getInternalMetrics: (params?: {
    baseUrl?: string;
    suppressErrorToast?: boolean;
  }) =>
    request<InternalMetricsResponse>('get', '/metrics/internal', undefined, {
      baseUrl: params?.baseUrl,
      suppressErrorToast: params?.suppressErrorToast,
    }),
  getInternalApi5xxEvents: (params?: {
    baseUrl?: string;
    limit?: number;
    offset?: number;
    suppressErrorToast?: boolean;
  }) => {
    const query: Record<string, number> = {};
    if (params?.offset !== undefined) {
      query.offset = params.offset;
    }
    if (params?.limit !== undefined) {
      query.limit = params.limit;
    }
    return request<InternalApi5xxEventsResponse>(
      'get',
      '/metrics/internal/5xx-events',
      Object.keys(query).length > 0 ? query : undefined,
      {
        baseUrl: params?.baseUrl,
        suppressErrorToast: params?.suppressErrorToast,
      },
    );
  },
  // members / workspaces
  listMembers: () =>
    request<{ data: AccountMember[] }>('get', '/member/list', undefined, {
      suppressErrorToast: true,
    }),
  inviteMember: (params: {
    email: string;
    role: MemberRole;
    appIds?: number[] | null;
  }) => request<{ id: number }>('post', '/member/invite', params),
  updateMember: (
    id: number,
    params: { role?: MemberRole; appIds?: number[] | null },
  ) => request('put', `/member/${id}`, params),
  removeMember: (id: number) => request('delete', `/member/${id}`),
  listWorkspaces: () =>
    request<{ data: Workspace[] }>('get', '/member/workspaces', undefined, {
      suppressErrorToast: true,
    }),
  acceptInvite: (accountId: number) =>
    request('post', '/member/accept', { accountId }),
  leaveWorkspace: (accountId: number) =>
    request('post', '/member/leave', { accountId }),
  // app ownership transfers
  listAppTransfers: () =>
    request<{ data: AppTransfer[] }>('get', '/app-transfer/list', undefined, {
      suppressErrorToast: true,
    }),
  initiateAppTransfer: (params: { appId: number; email: string }) =>
    request<{ id: number; expiresAt: string }>(
      'post',
      '/app-transfer/initiate',
      params,
    ),
  acceptAppTransfer: (id: number) =>
    request<{ message: string; appId: number }>(
      'post',
      `/app-transfer/${id}/accept`,
    ),
  cancelAppTransfer: (id: number) =>
    request('post', `/app-transfer/${id}/cancel`),
  // API Token
  createApiToken: (params: {
    name: string;
    permissions?: { read?: boolean; write?: boolean; delete?: boolean };
    scopes?: string[];
    appIds?: number[];
    expiresAt?: string;
  }) => request<ApiToken>('post', '/api-token/create', params),
  listApiTokens: () => request<{ data: ApiToken[] }>('get', '/api-token/list'),
  revokeApiToken: (tokenId: number) =>
    request<{ message: string }>('delete', `/api-token/${tokenId}`),
  // MCP 连接(外部 Agent)
  createMcpToken: (params: {
    name: string;
    clientId: string;
    scopes?: string[];
    appIds?: number[];
    expiresAt?: string;
  }) => request<McpToken>('post', '/mcp-connection/create', params),
  listMcpTokens: () =>
    request<{ data: McpToken[] }>('get', '/mcp-connection/list'),
  revokeMcpToken: (tokenId: number) =>
    request<{ message: string }>('delete', `/mcp-connection/${tokenId}`),
};

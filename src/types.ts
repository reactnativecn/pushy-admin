export type Tier =
  'free' | 'standard' | 'premium' | 'pro' | 'vip1' | 'vip2' | 'vip3' | 'custom';

export type AdminRole = 'full' | 'readonly';

/** 已有账户的手机号绑定；服务端未开放时 User 上没有这一项 */
export interface PhoneVerification {
  /** 打码后的号码，没绑定时为 null */
  phone: string | null;
  /** 是否显示提醒横幅 */
  remind: boolean;
  /** 已因逾期未绑定而暂停全部服务；旧版服务端不返回 */
  suspended?: boolean;
  /** 从这个时刻起未绑定的账户会被暂停；没有设置时不返回 */
  deadline?: string;
  captcha: { region: string; prefix: string; sceneId: string };
}

export interface User {
  email: string;
  id: number;
  name: string;
  tier: Tier;
  tierExpiresAt?: string;
  checkQuota?: number;
  last7dAvg?: number;
  last7dCounts?: number[];
  quota?: Quota;
  serverTime?: string;
  admin?: boolean;
  /**
   * 站点管理员级别；旧服务端不返回此字段，admin 为 true 时按 full 处理。
   * readonly 只能查看授权账号的数据，范围和写操作都由服务端限制。
   */
  adminRole?: AdminRole;
  /** 已确认注销时的到期删除时间，到期前可撤回 */
  deletionScheduledAt?: string;
  phoneVerification?: PhoneVerification;
}

export interface AdminUser {
  id: number;
  email: string;
  name: string;
  status: 'normal' | 'unverified' | 'dormant' | 'suspended' | null;
  suspended?: boolean;
  /** 封禁时同时停止了名下应用的热更新 */
  updatesStopped?: boolean;
  tier: Tier;
  tierExpiresAt?: string | null;
  quota?: Quota | null;
  createdAt?: string;
  /** "****" 加尾号；没绑定时、以及旧服务端都不返回 */
  phoneMasked?: string;
  /** 没有绑定手机号，但已豁免绑定要求 */
  phoneExempted?: boolean;
}

export interface AdminEmailDomain {
  domain: string;
  users: number;
  normal: number;
  unverified: number;
  dormant: number;
  suspended: number;
  paid: number;
  lastSignupAt: string | null;
  blocked: boolean;
  blockedAt: string | null;
  /** manual / domain-threshold；早期记录没有 */
  blockReason?: string;
  blockTrigger?: string;
  /** 公共邮箱服务商或自有域名，不能封禁 */
  protected: boolean;
  /** 在一次性邮箱名单里：新用户无法注册，名单更新前注册的用户仍在 */
  disposable: boolean;
}

export interface AdminApp {
  id: number;
  userId: number | null;
  platform: 'ios' | 'android' | 'harmony';
  name: string;
  appKey: string;
  appSecret: string;
  checkCount?: number;
  downloadUrl: string | null;
  status: string | null;
  ignoreBuildTime: 'enabled' | 'disabled' | null;
  createdAt?: string;
  updatedAt?: string;
  /** 平台停用的时间和原因，没有停用时为 null；与用户自己的暂停（status）无关 */
  blockedAt?: string | null;
  blockReason?: string | null;
}

export interface AdminVersion {
  id: number;
  appId: number;
  hash: string;
  name: string;
  description: string | null;
  metaInfo: string | null;
  config: Record<string, any> | null;
  deps: string | null;
  commit: string | null;
  createdAt?: string;
}

export interface Quota {
  base?: Exclude<Tier, 'custom'>;
  title?: string;
  app: number;
  package: number;
  packageSize: string;
  bundle: number;
  bundleSize: string;
  checkUpdateAddonUnits?: number;
  monthlyRenewalPrice?: number;
  pv: number;
  price?: number;
}

export interface App {
  id: number;
  name: string;
  platform: 'android' | 'ios' | 'harmony';
  status?: 'normal' | 'paused' | null;
  /** 被平台停用：不下发更新，也不能上传、发布和转移，用户无法自行恢复 */
  blocked?: boolean;
  ignoreBuildTime?: 'enabled' | 'disabled' | null;
  checkCount?: number;
  downloadUrl?: string | null;
  appKey?: string;
}

export interface PackageBase {
  id: number;
  name: string;
  note?: string;
  status?: 'normal' | 'paused' | 'expired' | null;
}

export interface Package extends PackageBase {
  buildTime?: string;
  /** 包内嵌入 JS bundle 的 sha256（新 CLI 上传才有），有则优先于 buildTime 展示 */
  bundleHash?: string;
  deps?: Record<string, string>;
  commit?: Commit;
  hash: string;
  versions?: Version | null;
}

export interface Commit {
  hash: string;
  message: string;
  author: string;
  timestamp: string;
  origin?: string;
}

export interface Version {
  createdAt?: string;
  description?: string;
  hash: string;
  id: number;
  metaInfo?: string;
  name: string;
  packages?: PackageBase[];
  config?: {
    rollout?: {
      [packageVersion: string]: number | null;
    };
  };
  deps?: Record<string, string>;
  commit?: Commit;
  /** Hermes delta-mode chain (reported by react-native-update-cli ≥ 2.23) */
  bytecodeVersion?: number;
  baseVersionId?: number;
  /** base package/version hash; without baseVersionId it names a native package */
  baseHash?: string;
  bundleHash?: string;
  /**
   * Result of the CLI's Hermes base equivalence check:
   * used (shipped with -base-bytecode), rejected (disassembly differed,
   * base dropped), dump-failed (check could not run, base dropped), none
   */
  hermesBaseOutcome?: 'used' | 'rejected' | 'dump-failed' | 'none';
  /** first difference / failure reason behind hermesBaseOutcome */
  hermesBaseDetail?: string;
}

export type BindingType = 'full' | 'exp';

export interface Binding {
  id: number;
  type: BindingType;
  versionId: number;
  packageId: number;
  rollout: number;
  /**
   * 绑定级配置("这次投放"的属性)。forceBoot = 强制以该版本启动(救砖):
   * 客户端原生冷启动检测下载后直接激活,无视应用内 updateStrategy;仅作用
   * 于原生检测。重绑会替换绑定,标记随之自然清除。
   */
  config?: { forceBoot?: boolean; [key: string]: unknown } | null;
}

export type DiffPairStatus = 'pending' | 'done' | 'failed';

/** 补丁生成失败的原因，只在 status === 'failed' 时由服务端给出 */
export interface DiffFailure {
  /** 稳定标签，如 archive_entry_bytes、source_missing；旧数据可能缺省或不认识 */
  kind: string;
  /** 已脱敏的英文错误摘要（长数字替换为 <num>），可能缺省 */
  detail?: string;
  /** 超过大小上限时的上限（字节） */
  limitBytes?: number;
  /** 超过大小上限时的实际大小（字节），读取中途发现时可能缺省 */
  actualBytes?: number;
}

export interface BindingDiffStatus {
  packageId: number;
  versionId: number;
  status: DiffPairStatus;
  failure?: DiffFailure;
}

export interface VersionDiffFailureItem {
  packageId: number;
  failure?: DiffFailure;
}

export interface VersionDiffSummary {
  pending: number;
  done: number;
  failed: number;
  total: number;
  /** 每个失败原生包一条，保持接口返回顺序 */
  failures: VersionDiffFailureItem[];
}

export interface AuditLog {
  id: number;
  method: string;
  path: string;
  data?: Record<string, any>;
  statusCode: string;
  ip?: string;
  userAgent?: string;
  apiTokens?: {
    name?: string;
    tokenSuffix: string;
  };
  /** Workspace the log belongs to */
  userId?: number | null;
  /** Who performed it: a member when it differs from userId */
  actorId?: number | null;
  /** member: the actor is not the workspace owner (includes their own password / email changes) */
  actor?: { email: string; name?: string; member?: boolean } | null;
  createdAt: string;
}

export interface McpToken {
  id: number;
  name: string;
  clientId: string;
  /** 明文只在创建响应里出现一次 */
  token?: string;
  tokenSuffix: string;
  scopes: string[];
  appIds?: number[] | null;
  createdBy?: number | null;
  expiresAt: string | null;
  revokedAt: string | null;
  lastUsedAt: string | null;
  createdAt: string;
  isExpired: boolean;
  isRevoked: boolean;
}

export interface ApiToken {
  id: number;
  name: string;
  token?: string;
  tokenSuffix: string;
  permissions: {
    read?: boolean;
    write?: boolean;
    delete?: boolean;
  };
  scopes?: string[] | null;
  appIds?: number[] | null;
  createdBy?: number | null;
  expiresAt: string | null;
  revokedAt: string | null;
  lastUsedAt: string | null;
  createdAt: string;
  updatedAt: string;
  isExpired: boolean;
  isRevoked: boolean;
}

/** GET /status：这台后端是哪份代码在跑。页脚和监控读的是同一个端点。 */
export interface ServerStatus {
  version: string;
  commit: string;
  buildTime: string;
  hostname: string;
  startTime: string;
  runtimeVersion: string;
  slot: string;
}

export type SystemInstanceRole = 'server' | 'worker' | 'fc-worker';

export interface SystemInstance {
  id: string;
  role: SystemInstanceRole;
  hostname: string;
  pid: number;
  version: string;
  commit: string;
  buildTime: string;
  runtimeVersion: string;
  startTime: string;
  uptimeSeconds: number;
  memory: {
    rss: number;
    heapUsed: number;
    heapTotal: number;
  };
  cpuPercent: number | null;
  system: {
    loadavg: number[];
    totalMemory: number;
    freeMemory: number;
  };
  extra?: {
    worker?: {
      currentTask: {
        id: number;
        type: string;
        fromHash: string;
        toHash: string;
        startedAt: string;
      } | null;
      counters: {
        processed: number;
        locked: number;
        retry: number;
        failed: number;
      };
    };
  };
  updatedAt: string;
}

export interface SystemDeployStatus {
  commandId: string;
  action: 'restart' | 'update';
  version?: string;
  status: 'installing' | 'restarting' | 'failed';
  message?: string;
  fromVersion: string;
  updatedAt: string;
}

export interface SystemNpmInfo {
  name: string;
  distTags: Record<string, string>;
  versions: Array<{
    version: string;
    publishedAt: string | null;
  }>;
  fetchedAt: string;
  currentVersion: string;
}

export type MemberRole = 'admin' | 'developer' | 'viewer';
export type MemberStatus = 'pending' | 'active';

export interface AccountMember {
  id: number;
  role: MemberRole;
  appIds: number[] | null;
  status: MemberStatus;
  createdAt: string;
  member: { id: number; email: string; name: string };
}

export interface Workspace {
  id: number;
  role: MemberRole;
  status: MemberStatus;
  appIds: number[] | null;
  createdAt: string;
  account: { id: number; email: string; name: string };
  /** 所属账号正在注销时的到期时间，仅对已加入的成员返回 */
  deletionScheduledAt?: string;
}

export interface AppTransferParty {
  id: number;
  name?: string;
  email?: string;
}

/** A pending, unexpired app ownership transfer (GET /app-transfer/list) */
export interface AppTransfer {
  id: number;
  app: { id: number; name?: string; platform?: string };
  from: AppTransferParty;
  to: AppTransferParty;
  /** addressed to the signed-in user personally */
  incoming: boolean;
  expiresAt: string;
  createdAt: string;
}

export type CliTraceDirectStatus =
  'not_needed' | 'pending' | 'ok' | 'failed' | 'unsupported' | 'skipped';

/** A deleted account (GET /admin/deletion-records), kept for one year */
export interface DeletedAccountRecord {
  id: number;
  userId: number;
  email: string;
  name: string;
  status: string | null;
  tier: string;
  tierExpiresAt: string | null;
  accountCreatedAt: string | null;
  reason: 'requested' | 'admin' | 'unverified';
  /** the administrator, when one deleted the account */
  deletedBy: string | null;
  /** newest first: who asked for and confirmed the deletion, from where */
  requestTrail: Array<{
    path: string;
    statusCode: number | null;
    actorId: number | null;
    ip: string | null;
    userAgent: string | null;
    at: string;
  }> | null;
  deletedAt: string;
}

/** A deleted app (GET /admin/deletion-records), kept for one year */
export interface DeletedAppRecord {
  id: number;
  appId: number;
  userId: number;
  ownerEmail: string | null;
  appKey: string | null;
  name: string;
  platform: string;
  status: string | null;
  appCreatedAt: string | null;
  packageCount: number;
  versionCount: number;
  reason: 'requested' | 'admin' | 'unverified' | 'app';
  deletedAt: string;
  /** an app with this appKey exists again */
  restored: boolean;
}

/** One pushy CLI command in the security audit (GET /admin/cli-traces) */
export interface AdminCliTrace {
  id: number;
  invocationId: string;
  userId: number;
  actorId: number;
  apiTokenId: number | null;
  command: string;
  deviceId: string;
  ip: string;
  region: string;
  directStatus: CliTraceDirectStatus;
  directIp: string;
  directRegion: string;
  environment: {
    os?: string;
    osRelease?: string;
    ci?: { provider?: string; jobId?: string };
  };
  /** null when the server can no longer decrypt it */
  identity: {
    username?: string;
    hostname?: string;
    lanIps?: string[];
    ciActor?: string;
  } | null;
  /** empty until the command has reported its end */
  outcome: 'success' | 'failure' | 'interrupted' | '';
  appId: number | null;
  createdAt: string;
  finishedAt: string | null;
}

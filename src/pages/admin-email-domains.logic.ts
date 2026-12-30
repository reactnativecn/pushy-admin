import type { AdminEmailDomain } from '@/types';

/** 邮箱域名页的纯逻辑 */

export const SORTABLE_COLUMNS = new Set([
  'domain',
  'users',
  'lastSignupAt',
  'blockedAt',
]);

export const FILTER_KEYS = ['blocked', 'disposable'] as const;

export const BLOCKED_VALUES = ['true', 'false'] as const;

export const DISPOSABLE_VALUES = ['true'] as const;

const DOMAIN_PATTERN =
  /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)+$/;

/** 与服务端一致地归一化；允许带开头的 @，不是合法域名时返回 null */
export const normalizeDomain = (value: string): string | null => {
  const domain = value.trim().replace(/^@/, '').trim().toLowerCase();
  return DOMAIN_PATTERN.test(domain) ? domain : null;
};

/** 该域名下还没被封禁的用户数 */
export const activeUsers = (
  row: Pick<AdminEmailDomain, 'users' | 'suspended'>,
) => row.users - row.suspended;

/** 还没有任何用户、也不在黑名单里的域名，接口不会返回，用它占位 */
export const emptyDomain = (domain: string): AdminEmailDomain => ({
  domain,
  users: 0,
  normal: 0,
  unverified: 0,
  dormant: 0,
  suspended: 0,
  paid: 0,
  lastSignupAt: null,
  blocked: false,
  blockedAt: null,
  protected: false,
  disposable: false,
});

/** 可以清空用户的域名：已封禁，且名下有被封禁的用户 */
export const purgeable = (
  row: Pick<AdminEmailDomain, 'blocked' | 'protected' | 'suspended'>,
) => row.blocked && !row.protected && row.suspended > 0;

/**
 * 服务端每次只删一小批，重复调用直到删完；某一批一个都没删掉时停下，避免死循环
 */
export const purgeAll = async (
  purgeBatch: () => Promise<{ deleted: number; remaining: number }>,
  onProgress?: (deleted: number) => void,
) => {
  let deleted = 0;
  for (;;) {
    const result = await purgeBatch();
    deleted += result.deleted;
    onProgress?.(deleted);
    if (result.remaining <= 0 || result.deleted === 0) {
      return { deleted, remaining: result.remaining };
    }
  }
};

export const blockReasonLabel = (
  reason: string | undefined,
  t: (key: string) => string,
) => {
  switch (reason) {
    case 'manual':
      return t('admin_email_domains.reason_manual');
    case 'domain-threshold':
      return t('admin_email_domains.reason_auto');
    default:
      return reason || t('admin_email_domains.reason_legacy');
  }
};

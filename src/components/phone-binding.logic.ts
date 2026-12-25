import type { User } from '@/types';

const DAY_MS = 86_400_000;
const BEIJING_OFFSET_MS = 8 * 3_600_000;

/**
 * 截止时刻对应的两个北京日期（YYYY-MM-DD）：可以绑定的最后一整天，以及开始暂停的那天。
 * 固定按北京时间算，与浏览器时区无关。
 */
export function phoneDeadlineDays(
  deadline: string | undefined,
): { lastDay: string; suspendFrom: string } | null {
  const time = Date.parse(deadline ?? '');
  if (Number.isNaN(time)) {
    return null;
  }
  const day = Math.floor((time + BEIJING_OFFSET_MS) / DAY_MS);
  const format = (value: number) =>
    new Date(value * DAY_MS).toISOString().slice(0, 10);
  return { lastDay: format(day - 1), suspendFrom: format(day) };
}

export function shouldRemindPhone(user: User | null | undefined): boolean {
  // 正在注销的账户已经有一条横幅，也没有必要再绑定
  return !!user?.phoneVerification?.remind && !user.deletionScheduledAt;
}

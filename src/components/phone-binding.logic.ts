import type { User } from '@/types';
import { createStoredPreference } from '@/utils/stored-preference';

/** 关掉提醒后隔多久再出现 */
export const PHONE_REMINDER_SNOOZE_MS = 7 * 24 * 60 * 60 * 1000;

/** 上次关闭提醒的账户和时间，形如 `用户ID:毫秒时间戳`；换账户登录时不沿用 */
export const phoneReminderDismissal = createStoredPreference<string | null>({
  changeEvent: 'phone-reminder-dismissed',
  key: 'pushy_phone_reminder_dismissed',
  parse: (raw) => raw,
  serialize: (value) => value,
});

export const dismissPhoneReminder = (userId: number, now = Date.now()) =>
  phoneReminderDismissal.set(`${userId}:${now}`);

export function shouldRemindPhone(
  user: User | null | undefined,
  dismissal: string | null,
  now = Date.now(),
): boolean {
  // 正在注销的账户已经有一条横幅，也没有必要再绑定
  if (!user?.phoneVerification?.remind || user.deletionScheduledAt) {
    return false;
  }
  const [userId, dismissedAt = 0] = (dismissal ?? '').split(':').map(Number);
  // 用绝对值：本机时钟往回调过时，不能让提醒一直不出现
  return !(
    userId === user.id && Math.abs(now - dismissedAt) < PHONE_REMINDER_SNOOZE_MS
  );
}

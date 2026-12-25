import type { User } from '@/types';

export function shouldRemindPhone(user: User | null | undefined): boolean {
  // 正在注销的账户已经有一条横幅，也没有必要再绑定
  return !!user?.phoneVerification?.remind && !user.deletionScheduledAt;
}

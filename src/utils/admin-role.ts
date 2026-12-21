import type { User } from '@/types';

type AdminFields = Pick<User, 'admin' | 'adminRole'> | null | undefined;

/** 只读管理员：能进管理页面，但所有写操作都由服务端拒绝。 */
export function isReadonlyAdmin(user: AdminFields): boolean {
  return user?.admin === true && user.adminRole === 'readonly';
}

/** 完整管理员；旧服务端不返回 adminRole，admin 为 true 即视为完整管理员。 */
export function canWriteAdmin(user: AdminFields): boolean {
  return user?.admin === true && !isReadonlyAdmin(user);
}

import type { ReactNode } from 'react';

/** 登录、注册页共用的外框：标题和去另一页的入口在上，表单作为 children 传入。 */
export function AuthFormShell({
  title,
  alternative,
  children,
}: {
  title: ReactNode;
  /** 标题下方的一行，如“还没有账号？注册”。 */
  alternative: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="mx-auto w-full max-w-[336px] px-1 pt-10 pb-16 md:pt-[11vh]">
      <h1 className="m-0 font-semibold text-2xl text-text">{title}</h1>
      <p className="mt-2 mb-9 text-sm text-text-secondary">{alternative}</p>
      {children}
    </div>
  );
}

import type { ReactNode } from 'react';
import { RolloutField } from './rollout-field';

/** 登录、注册页共用的外框：标题与标语在上，表单作为 children 传入。 */
export function AuthFormShell({
  title,
  slogan,
  children,
}: {
  title: ReactNode;
  slogan: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="mx-auto grid w-full max-w-[1080px] items-center gap-16 py-8 md:py-16 lg:grid-cols-[360px_minmax(0,1fr)] lg:gap-24">
      <div className="mx-auto w-full max-w-[360px]">
        <h1 className="m-0 font-semibold text-[28px] text-text leading-tight">
          {title}
        </h1>
        <p className="mt-2 mb-8 text-text-secondary">{slogan}</p>
        {children}
      </div>
      <RolloutField className="hidden lg:block" />
    </div>
  );
}

import type { ReactNode } from 'react';
import { cn } from '@/utils/helper';

/**
 * 一组并排的指标：共用一个外框，格子之间用细线隔开。
 * 列数写在 className 里，要能整除格子数，否则末行会露出底色。
 * 已经在面板里时传 plain：去掉外框和细线，只靠留白分组，避免框里套框。
 */
export function StatGroup({
  className,
  plain = false,
  children,
}: {
  className?: string;
  plain?: boolean;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        plain
          ? 'grid gap-5 [&>div]:p-0'
          : 'grid gap-px overflow-hidden rounded-xl border border-border-secondary bg-border-secondary',
        className,
      )}
    >
      {children}
    </div>
  );
}

/** 单个指标：标题、大数字、一句补充说明，放在 StatGroup 里。 */
export function Stat({
  label,
  value,
  hint,
}: {
  label: ReactNode;
  value: ReactNode;
  hint?: ReactNode;
}) {
  return (
    <div className="min-w-0 bg-container px-4 py-3.5">
      <div className="flex items-center gap-2 text-text-secondary text-xs">
        {label}
      </div>
      <div className="mt-1.5 truncate font-semibold text-2xl text-text tabular-nums leading-tight">
        {value}
      </div>
      {hint !== undefined && (
        <div className="mt-1 truncate text-text-tertiary text-xs">{hint}</div>
      )}
    </div>
  );
}

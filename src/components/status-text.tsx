import type { ReactNode } from 'react';
import { cn } from '@/utils/helper';

export type StatusTone = 'success' | 'warning' | 'error' | 'neutral';

const DOT: Record<StatusTone, string> = {
  success: 'bg-emerald-500',
  warning: 'bg-amber-500',
  error: 'bg-red-500',
  neutral: 'bg-slate-300',
};

/** 状态：颜色只落在圆点上，文字保持正文色。 */
export function StatusText({
  tone,
  children,
}: {
  tone: StatusTone;
  children: ReactNode;
}) {
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap">
      <span
        aria-hidden
        className={cn('h-1.5 w-1.5 shrink-0 rounded-full', DOT[tone])}
      />
      {children}
    </span>
  );
}

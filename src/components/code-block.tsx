import type { ReactNode } from 'react';
import { cn } from '@/utils/helper';

/** 详情里的原始内容（JSON、堆栈、UA），默认自动换行，高度由 className 限制。 */
export function CodeBlock({
  className,
  wrap = true,
  children,
}: {
  className?: string;
  /** 源码片段要保留缩进对齐时关掉换行，改为横向滚动 */
  wrap?: boolean;
  children: ReactNode;
}) {
  return (
    <pre
      className={cn(
        'm-0 overflow-auto rounded-lg border border-border-secondary bg-slate-50 p-3 font-mono text-xs',
        wrap ? 'whitespace-pre-wrap break-all' : undefined,
        className,
      )}
    >
      {children}
    </pre>
  );
}

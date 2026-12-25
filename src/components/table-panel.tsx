import type { ReactNode } from 'react';
import { cn } from '@/utils/helper';

/**
 * 表格面板：表格贴边铺满，标题、筛选条件和分页都收在同一个细线框里。
 * 需要内边距的内容用 antd Card。
 */
export function TablePanel({
  title,
  extra,
  toolbar,
  className,
  children,
}: {
  title?: ReactNode;
  /** 标题行右侧的操作。 */
  extra?: ReactNode;
  /** 筛选条件，手机上纵向排列。 */
  toolbar?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section
      className={cn(
        'table-panel overflow-hidden rounded-xl border border-border-secondary bg-container',
        className,
      )}
    >
      {(title || extra) && (
        <div className="flex min-h-14 flex-wrap items-center justify-between gap-x-4 gap-y-2 border-border-secondary border-b px-4 py-2.5">
          <h2 className="m-0 font-medium text-[15px]">{title}</h2>
          {extra}
        </div>
      )}
      {toolbar && (
        <div className="flex flex-col gap-2 border-border-secondary border-b p-3 md:flex-row md:flex-wrap md:items-center">
          {toolbar}
        </div>
      )}
      {children}
    </section>
  );
}

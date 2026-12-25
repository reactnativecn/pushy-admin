import type { ReactNode } from 'react';
import { cn } from '@/utils/helper';

interface PageContainerProps {
  /** 页面主标题。 */
  title?: ReactNode;
  /** 标题下方的辅助说明文字。 */
  description?: ReactNode;
  /** 标题行右侧的操作区（主按钮等；筛选条件放进 TablePanel 的 toolbar）。 */
  extra?: ReactNode;
  className?: string;
  children: ReactNode;
}

/** 页面级容器：统一最大宽度、水平居中与标题层级，标题直接落在页面底色上。 */
export function PageContainer({
  title,
  description,
  extra,
  className,
  children,
}: PageContainerProps) {
  return (
    <div className={cn('page-section', className)}>
      <PageHeader title={title} description={description} extra={extra} />
      {children}
    </div>
  );
}

/** 页面标题行，供不走 PageContainer 的页面（如带应用抽屉的）单独使用。 */
export function PageHeader({
  title,
  description,
  extra,
}: Pick<PageContainerProps, 'title' | 'description' | 'extra'>) {
  if (!title && !description && !extra) {
    return null;
  }
  return (
    <div className="mb-5 flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
      <div className="min-w-0">
        {title && (
          <h1 className="m-0 font-semibold text-text text-xl">{title}</h1>
        )}
        {description && (
          <div className="mt-1 max-w-3xl text-sm text-text-secondary">
            {description}
          </div>
        )}
      </div>
      {extra && (
        <div className="flex shrink-0 flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
          {extra}
        </div>
      )}
    </div>
  );
}

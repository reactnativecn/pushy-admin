import { Skeleton } from 'antd';
import { cn } from '@/utils/helper';

export interface SkeletonProps {
  height?: number | string;
  className?: string;
}

/** 图表加载中的占位；图表都在面板里，这里不再套外框。 */
export function ChartSkeleton({ height = 300, className }: SkeletonProps) {
  return (
    <div className={cn('flex items-center', className)} style={{ height }}>
      <Skeleton active paragraph={{ rows: 4 }} title={{ width: '30%' }} />
    </div>
  );
}

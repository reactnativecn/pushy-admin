import type { ReactNode } from 'react';
import { cn } from '@/utils/helper';

/** 面板里的小节：标题加内容，避免卡片套卡片。divider 用于上方还有其他内容时画一条细线。 */
export function SubSection({
  title,
  divider = false,
  className,
  children,
}: {
  title: ReactNode;
  divider?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section
      className={cn(
        'min-w-0',
        divider ? 'border-border-secondary border-t pt-3' : undefined,
        className,
      )}
    >
      <h3 className="mt-0 mb-3 font-medium text-sm">{title}</h3>
      {children}
    </section>
  );
}

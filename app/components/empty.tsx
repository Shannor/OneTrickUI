import { CircleAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '~/lib/utils';

export interface EmptyProps {
  title?: string;
  description?: string;
  children?: ReactNode;
  className?: string;
  icon?: ReactNode;
  variant?: 'default' | 'inline';
}

export function Empty({
  title = 'No content',
  description = 'No content available yet.',
  children,
  className,
  icon,
  variant = 'default',
}: EmptyProps) {
  return (
    <div
      className={cn(
        'flex w-full flex-col items-center justify-center text-center',
        variant === 'default'
          ? 'min-h-[220px] rounded-lg border border-dashed border-border bg-card/40 px-6 py-10'
          : 'px-4 py-8',
        className,
      )}
    >
      <div className="flex max-w-lg flex-col items-center gap-2.5">
        <div className="mb-1 flex items-center justify-center text-muted-foreground/60">
          {icon ?? <CircleAlert className="h-10 w-10" aria-hidden="true" />}
        </div>
        <h2 className="font-sans text-lg font-semibold tracking-tight text-foreground sm:text-xl">
          {title}
        </h2>
        <p className="text-balance text-sm text-muted-foreground">
          {description}
        </p>
        {children && (
          <div className="mt-3 flex flex-wrap items-center justify-center gap-2.5">
            {children}
          </div>
        )}
      </div>
    </div>
  );
}

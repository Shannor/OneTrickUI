import type React from 'react';
import { cn } from '~/lib/utils';

export type StatSize = 'default' | 'lg';

interface Props {
  label: string;
  value: React.ReactNode;
  size?: StatSize;
  valueClassName?: string;
  labelClassName?: string;
  className?: string;
}

export const Stat: React.FC<Props> = ({
  label,
  value,
  size = 'default',
  labelClassName,
  valueClassName,
  className,
}) => {
  return (
    <div className={cn('flex flex-col items-start gap-1', className)}>
      <span
        className={cn(
          'text-xs font-semibold uppercase tracking-wider text-muted-foreground',
          labelClassName,
        )}
      >
        {label}
      </span>
      <span
        className={cn(
          'font-bold tabular-nums tracking-tight text-foreground',
          size === 'lg' ? 'text-xl sm:text-2xl' : 'text-lg sm:text-xl',
          valueClassName,
        )}
      >
        {value}
      </span>
    </div>
  );
};

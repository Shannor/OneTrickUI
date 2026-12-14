import type { ReactNode } from 'react';
import { Stat, type StatSize } from '~/components/stat';
import { cn } from '~/lib/utils';

export interface StatItem {
  label: string;
  value: ReactNode;
  valueClassName?: string;
}

interface PerformanceProps {
  stats: StatItem[];
  size?: StatSize;
  className?: string;
}

export function Performance({
  stats,
  size = 'default',
  className,
}: PerformanceProps) {
  if (!stats || stats.length === 0) {
    return null;
  }

  return (
    <div
      className={cn(
        'flex flex-row flex-wrap',
        size === 'lg' ? 'gap-x-6 gap-y-4' : 'gap-x-5 gap-y-3',
        className,
      )}
    >
      {stats.map((stat) => (
        <Stat
          key={stat.label}
          label={stat.label}
          value={stat.value}
          size={size}
          valueClassName={stat.valueClassName}
        />
      ))}
    </div>
  );
}

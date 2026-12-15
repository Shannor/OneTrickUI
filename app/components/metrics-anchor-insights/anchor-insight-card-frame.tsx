import { HelpCircle, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '~/components/ui/tooltip';
import { cn } from '~/lib/utils';

export type InsightCardTone = 'positive' | 'neutral' | 'warning';

export interface AnchorInsightCardFrameProps {
  title: string;
  subtitle?: string;
  tooltip?: string;
  icon: LucideIcon;
  tone?: InsightCardTone;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}

function getHeaderToneClassName(tone: InsightCardTone): string {
  if (tone === 'positive') return 'text-emerald-600 dark:text-emerald-400';
  if (tone === 'warning') return 'text-red-600 dark:text-red-400';
  return 'text-primary';
}

function getAccentBorderClassName(tone: InsightCardTone): string {
  if (tone === 'positive') return 'border-t-emerald-500/70';
  if (tone === 'warning') return 'border-t-red-500/70';
  return 'border-t-primary/70';
}

export function AnchorInsightCardFrame({
  title,
  subtitle,
  tooltip,
  icon: Icon,
  tone = 'neutral',
  action,
  children,
  className,
}: AnchorInsightCardFrameProps) {
  return (
    <article
      className={cn(
        'flex min-w-0 flex-col overflow-hidden rounded-xl border border-border border-t-2 bg-card font-sans',
        getAccentBorderClassName(tone),
        className,
      )}
    >
      <div className="flex items-start justify-between gap-2 border-b border-border/60 px-4 py-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <Icon
              className={cn('h-3.5 w-3.5 shrink-0', getHeaderToneClassName(tone))}
              aria-hidden="true"
            />
            <h2
              className={cn(
                'truncate font-sans text-xs font-bold uppercase tracking-wider',
                getHeaderToneClassName(tone),
              )}
            >
              {title}
            </h2>
            {tooltip && (
              <Tooltip>
                <TooltipTrigger
                  type="button"
                  aria-label={`About ${title}`}
                  className="inline-flex h-11 w-11 -my-3 shrink-0 touch-manipulation items-center justify-center rounded-full text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:my-0 sm:h-5 sm:w-5"
                >
                  <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
                </TooltipTrigger>
                <TooltipContent className="max-w-xs text-xs font-normal leading-relaxed">
                  {tooltip}
                </TooltipContent>
              </Tooltip>
            )}
          </div>
          {subtitle && (
            <p className="mt-0.5 text-xs text-muted-foreground">{subtitle}</p>
          )}
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </div>

      <div className="flex flex-1 flex-col divide-y divide-border/60">
        {children}
      </div>
    </article>
  );
}

import { Info } from 'lucide-react';
import { Button } from '~/components/ui/button';

import { formatMatchCountCompact } from './insight-formatters';

export interface AnchorInsightEmptyReason {
  kind: string;
  label: string;
  detail: string;
}

export interface AnchorInsightsEmptyNoticeProps {
  anchorLabel: string;
  matchCount: number;
  unmetReasons: readonly AnchorInsightEmptyReason[];
  onExpandTimeWindow?: () => void;
  onExpandGameMode?: () => void;
}

export function AnchorInsightsEmptyNotice({
  anchorLabel,
  matchCount,
  unmetReasons,
  onExpandTimeWindow,
  onExpandGameMode,
}: AnchorInsightsEmptyNoticeProps) {
  if (unmetReasons.length === 0) {
    return null;
  }

  return (
    <section
      role="status"
      aria-label="Why anchor gear recommendations are hidden"
      className="flex flex-col gap-2.5 rounded-xl border border-border/80 bg-muted/30 px-4 py-3.5 font-sans"
    >
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-2">
          <Info
            className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground"
            aria-hidden="true"
          />
          <div className="min-w-0">
            <h2 className="font-sans text-xs font-semibold text-foreground sm:text-sm">
              No recommendations unlocked for {anchorLabel} yet
            </h2>
            <p className="text-xs text-muted-foreground">
              Showing {formatMatchCountCompact(matchCount)} in the current
              filter slice. Insights require minimum sample sizes before
              recommending swaps:
            </p>
          </div>
        </div>

        {(onExpandTimeWindow || onExpandGameMode) && (
          <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
            {onExpandTimeWindow && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="min-h-9 sm:min-h-8"
                onClick={onExpandTimeWindow}
              >
                Expand to All Time
              </Button>
            )}
            {onExpandGameMode && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="min-h-9 sm:min-h-8"
                onClick={onExpandGameMode}
              >
                Switch to All Modes
              </Button>
            )}
          </div>
        )}
      </div>

      <ul className="space-y-1 pl-6 text-xs text-muted-foreground">
        {unmetReasons.map((reason) => (
          <li key={reason.kind} className="list-disc">
            <span className="font-semibold text-foreground">
              {reason.label}:
            </span>{' '}
            {reason.detail}
          </li>
        ))}
      </ul>
    </section>
  );
}

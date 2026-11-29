import { Info } from 'lucide-react';

export interface TelemetryTruncationNoticeProps {
  shownCount: number;
  totalCount: number;
}

export function TelemetryTruncationNotice({
  shownCount,
  totalCount,
}: TelemetryTruncationNoticeProps) {
  return (
    <div
      role="status"
      className="flex items-center gap-2 rounded-lg border border-border/60 bg-muted/40 px-3.5 py-2 text-xs text-muted-foreground"
    >
      <Info className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>
        Showing most recent {shownCount.toLocaleString('en-US')} of{' '}
        {totalCount.toLocaleString('en-US')} tracked matches.
      </span>
    </div>
  );
}

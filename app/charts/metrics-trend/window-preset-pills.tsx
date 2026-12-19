import { cn } from '~/lib/utils';

import {
  MEDIUM_MATCH_WINDOW,
  type MatchWindowPreset,
  SHORT_MATCH_WINDOW,
} from './metrics-trend-config';

export interface WindowPresetPillsProps {
  totalMatches: number;
  isHighVolume: boolean;
  allowSummaryPreset?: boolean;
  windowPreset: MatchWindowPreset;
  onSelectPreset: (preset: MatchWindowPreset) => void;
}

export function WindowPresetPills({
  totalMatches,
  isHighVolume,
  allowSummaryPreset = true,
  windowPreset,
  onSelectPreset,
}: WindowPresetPillsProps) {
  const presets: Array<{
    value: MatchWindowPreset;
    label: string;
    min: number;
  }> = isHighVolume
    ? [
        ...(allowSummaryPreset
          ? [{ value: 'summary' as const, label: 'Summary Only', min: 0 }]
          : []),
        {
          value: '10',
          label: `Last ${SHORT_MATCH_WINDOW}g`,
          min: SHORT_MATCH_WINDOW + 1,
        },
        {
          value: '25',
          label: `Last ${MEDIUM_MATCH_WINDOW}g`,
          min: MEDIUM_MATCH_WINDOW + 1,
        },
      ]
    : [
        {
          value: '10',
          label: `Last ${SHORT_MATCH_WINDOW}g`,
          min: SHORT_MATCH_WINDOW + 1,
        },
        {
          value: '25',
          label: `Last ${MEDIUM_MATCH_WINDOW}g`,
          min: MEDIUM_MATCH_WINDOW + 1,
        },
        { value: 'all', label: 'All Matches', min: 0 },
      ];

  const visiblePresets = presets.filter((preset) => totalMatches >= preset.min);
  if (visiblePresets.length <= 1) {
    return null;
  }

  return (
    <div
      role="group"
      aria-label="Match window range"
      className="flex flex-wrap items-center gap-1.5"
    >
      {visiblePresets.map((preset) => {
        const active = windowPreset === preset.value;
        return (
          <button
            key={preset.value}
            type="button"
            aria-pressed={active}
            onClick={() => onSelectPreset(preset.value)}
            className={cn(
              'inline-flex min-h-11 touch-manipulation items-center justify-center whitespace-nowrap rounded-full border px-3 text-xs font-medium transition-colors md:min-h-8 md:px-2.5',
              active
                ? 'border-primary/50 bg-primary/15 font-semibold text-primary'
                : 'border-border/70 bg-secondary/20 text-muted-foreground hover:border-border hover:bg-secondary/50 hover:text-foreground',
            )}
          >
            {preset.label}
          </button>
        );
      })}
    </div>
  );
}

export interface HighVolumeSummaryBarProps {
  totalMatches: number;
  windowPreset: MatchWindowPreset;
  onSelectPreset: (preset: MatchWindowPreset) => void;
}

export function HighVolumeSummaryBar({
  totalMatches,
  windowPreset,
  onSelectPreset,
}: HighVolumeSummaryBarProps) {
  return (
    <div className="flex flex-col justify-between gap-3 rounded-b-xl border-t border-border bg-secondary/20 px-4 py-3.5 text-xs text-muted-foreground sm:px-5 lg:flex-row lg:items-center md:px-6">
      <span>
        Showing summary numbers across{' '}
        <span className="font-semibold text-foreground">{totalMatches}</span>{' '}
        matches. Narrow the date range or inspect a recent match window to plot
        trends.
      </span>
      <WindowPresetPills
        totalMatches={totalMatches}
        isHighVolume
        windowPreset={windowPreset}
        onSelectPreset={onSelectPreset}
      />
    </div>
  );
}

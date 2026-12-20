import { cn } from '~/lib/utils';

import type { MatchWindowPreset, TrendMetricKey } from './metrics-trend-config';
import { TrendLegend } from './trend-legend';
import { WindowPresetPills } from './window-preset-pills';

const COMPACT_METRIC_OPTIONS: ReadonlyArray<{
  key: TrendMetricKey;
  label: string;
}> = [
  { key: 'kd', label: 'K/D' },
  { key: 'kda', label: 'Eff' },
  { key: 'winPct', label: 'Win %' },
  { key: 'combat', label: 'K/D/A' },
];

export interface CompactMetricPickerProps {
  activeMetric: TrendMetricKey;
  onSelectMetric: (metric: TrendMetricKey) => void;
}

export function CompactMetricPicker({
  activeMetric,
  onSelectMetric,
}: CompactMetricPickerProps) {
  return (
    <div
      role="group"
      aria-label="Compact metric selector"
      className="flex flex-wrap items-center gap-1.5"
    >
      {COMPACT_METRIC_OPTIONS.map(({ key, label }) => {
        const active = activeMetric === key;
        return (
          <button
            key={key}
            type="button"
            aria-pressed={active}
            onClick={() => onSelectMetric(key)}
            className={cn(
              'inline-flex min-h-11 touch-manipulation items-center justify-center whitespace-nowrap rounded-lg border px-3 text-xs font-medium transition-colors md:min-h-8 md:px-2.5',
              active
                ? 'border-primary/50 bg-primary/15 font-semibold text-primary'
                : 'border-border/70 bg-secondary/20 text-muted-foreground hover:border-border hover:bg-secondary/50 hover:text-foreground',
            )}
          >
            {label}
          </button>
        );
      })}
    </div>
  );
}

export interface TrendChartHeaderProps {
  title: string;
  subtitle: string;
  activeMetric: TrendMetricKey;
  averageLabel: string;
  totalMatches: number;
  isHighVolume: boolean;
  allowSummaryPreset?: boolean;
  windowPreset: MatchWindowPreset;
  onSelectPreset: (preset: MatchWindowPreset) => void;
  compactMetricPicker?: CompactMetricPickerProps;
}

export function TrendChartHeader({
  title,
  subtitle,
  activeMetric,
  averageLabel,
  totalMatches,
  isHighVolume,
  allowSummaryPreset = true,
  windowPreset,
  onSelectPreset,
  compactMetricPicker,
}: TrendChartHeaderProps) {
  return (
    <div className="flex flex-col gap-3.5">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div className="space-y-1">
          <h4 className="text-base font-semibold tracking-tight text-foreground sm:text-lg">
            {title}
          </h4>
          <p className="text-xs text-muted-foreground">{subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {compactMetricPicker && (
            <CompactMetricPicker
              activeMetric={compactMetricPicker.activeMetric}
              onSelectMetric={compactMetricPicker.onSelectMetric}
            />
          )}

          <WindowPresetPills
            totalMatches={totalMatches}
            isHighVolume={isHighVolume}
            allowSummaryPreset={allowSummaryPreset}
            windowPreset={windowPreset}
            onSelectPreset={onSelectPreset}
          />
        </div>
      </div>

      <TrendLegend activeMetric={activeMetric} averageLabel={averageLabel} />
    </div>
  );
}

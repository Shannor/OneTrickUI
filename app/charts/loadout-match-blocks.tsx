import { useMemo, useState } from 'react';
import {
  type ComparisonSeries,
  LoadoutBreakdownChart,
  LoadoutSeriesSwatch,
  getComparisonMetric,
  getComparisonScale,
} from '~/charts/loadout-breakdown-chart';
import { Button } from '~/components/ui/button';
import {
  type LoadoutMatchHistories,
  buildLoadoutMatchBlocks,
} from '~/lib/loadout-match-history';

const metrics = [
  { key: 'winRate', label: 'Win rate' },
  { key: 'kd', label: 'K/D' },
] as const;
const BLOCKS_PER_PAGE = 6;
type BlockMetric = (typeof metrics)[number]['key'];

export function LoadoutMatchBlocks({
  histories,
  series,
}: {
  histories: LoadoutMatchHistories;
  series: ComparisonSeries[];
}) {
  const [metric, setMetric] = useState<BlockMetric>('winRate');
  const [visibleCount, setVisibleCount] = useState(BLOCKS_PER_PAGE);
  const { blocks, maxKD } = useMemo(() => {
    const matchBlocks = buildLoadoutMatchBlocks(histories);
    let highest = 2;
    for (const block of matchBlocks) {
      for (const totals of block.totals.values()) {
        highest = Math.max(highest, getComparisonMetric('kd', totals) ?? 0);
      }
    }
    return { blocks: matchBlocks, maxKD: Math.ceil(highest) };
  }, [histories]);
  const scale = getComparisonScale(metric, blocks);
  if (metric === 'kd') {
    scale.maximum = maxKD;
    scale.label = `0–${maxKD} K/D · dashed line at 1.00`;
  }

  if (blocks.length === 0) {
    return (
      <p className="pb-3 text-sm text-muted-foreground">
        No matches with a recorded order for these filters.
      </p>
    );
  }

  return (
    <section
      aria-label="Five-match block comparison"
      className="grid gap-3 pb-4"
    >
      <p className="text-sm text-muted-foreground">
        Blocks start at each build’s first matching game.
      </p>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          role="group"
          aria-label="Block metric"
          className="inline-flex gap-1 rounded-lg border bg-secondary/40 p-1"
        >
          {metrics.map(({ key, label }) => (
            <Button
              key={key}
              type="button"
              variant={key === metric ? 'default' : 'ghost'}
              aria-pressed={key === metric}
              onClick={() => setMetric(key)}
            >
              {label}
            </Button>
          ))}
        </div>
        <p className="text-xs text-muted-foreground">{scale.label}</p>
      </div>
      <ol
        aria-label="Builds in each block"
        className="flex flex-wrap gap-x-4 gap-y-1 text-sm"
      >
        {series.map(({ id, label, position }) => (
          <li key={id} className="flex min-w-0 items-baseline gap-1.5">
            <LoadoutSeriesSwatch position={position} />
            <span className="text-muted-foreground">{position + 1}</span>
            <span className="min-w-0 [overflow-wrap:anywhere]">{label}</span>
          </li>
        ))}
      </ol>
      <ul className="divide-y border-y">
        {blocks
          .slice(0, visibleCount)
          .map(({ firstMatch, lastMatch, totals }) => {
            const label =
              firstMatch === lastMatch
                ? `Match #${firstMatch}`
                : `Matches #${firstMatch}–${lastMatch}`;
            return (
              <li
                key={firstMatch}
                className="grid min-w-0 gap-2 py-3 sm:grid-cols-[9rem_minmax(0,1fr)] sm:gap-4"
              >
                <h3 className="text-sm font-medium">{label}</h3>
                <LoadoutBreakdownChart
                  label={label}
                  metric={metric}
                  scale={scale}
                  series={series}
                  totals={totals}
                />
              </li>
            );
          })}
      </ul>
      {visibleCount < blocks.length && (
        <Button
          type="button"
          variant="outline"
          className="justify-self-start"
          onClick={() => setVisibleCount((count) => count + BLOCKS_PER_PAGE)}
        >
          Show more blocks
        </Button>
      )}
    </section>
  );
}

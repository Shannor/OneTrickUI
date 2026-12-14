import type { ComparedLoadout } from '~/api';
import { GearItemPill } from '~/components/gear-item-pill';
import { SubclassDiffBadge } from '~/components/similar-loadouts/subclass-diff-badge';
import { TooltipProvider } from '~/components/ui/tooltip';
import { buildLoadoutComparisonRows } from '~/lib/loadout-comparison';
import { cn } from '~/lib/utils';

export function LoadoutComparisonTable({
  items,
}: {
  items: ComparedLoadout[];
}) {
  const { snapshots, subclasses, gearRows, statRows } =
    buildLoadoutComparisonRows(items);

  return (
    <TooltipProvider>
      <table className="w-full table-fixed border-collapse text-left text-xs sm:text-sm">
        <caption className="sr-only">Gear and class stats by loadout</caption>
        <thead className="border-y">
          <tr>
            <th scope="col" className="w-[25%] py-3 pr-1 sm:w-[20%]">
              Loadout
            </th>
            {snapshots.map((snapshot) => (
              <th
                key={snapshot.id}
                scope="col"
                className="px-1 py-3 font-semibold [overflow-wrap:anywhere] sm:px-3"
              >
                {snapshot.name || 'Loadout'}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y border-t-2">
          {gearRows.map(({ label, gear }) => {
            const differs = gear.some(
              (item) => item?.itemHash !== gear[0]?.itemHash,
            );
            return (
              <tr key={label} className={cn(differs && 'bg-primary/10')}>
                <th scope="row" className="py-2 pr-1 font-medium">
                  {label}
                  {differs && (
                    <span className="sr-only"> varies by loadout</span>
                  )}
                </th>
                {gear.map((item, i) => (
                  <td
                    key={snapshots[i].id}
                    className="px-1 py-2 align-top sm:px-3"
                  >
                    {item ? (
                      <GearItemPill
                        item={item}
                        subtitle=""
                        className="flex-col items-start gap-1 px-0 sm:flex-row sm:items-center [&_span.truncate]:whitespace-normal [&_span.truncate]:[overflow-wrap:anywhere]"
                      />
                    ) : (
                      '—'
                    )}
                    {label === 'Subclass' && i > 0 && subclasses[0] && item && (
                      <div className="mt-1 [&_button]:h-auto [&_button]:min-h-11 [&_button]:whitespace-normal [&_button]:px-1 sm:[&_button]:min-h-7">
                        <SubclassDiffBadge
                          candidate={item}
                          target={subclasses[0]}
                        />
                      </div>
                    )}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
        <tbody className="divide-y border-t-2">
          {statRows.map(({ label, values }) => {
            const differs =
              new Set(values.filter((value) => value !== undefined)).size > 1;
            return (
              <tr key={label} className={cn(differs && 'bg-primary/10')}>
                <th scope="row" className="break-words py-2 pr-1 font-medium">
                  {label}
                  {differs && (
                    <span className="sr-only"> varies by loadout</span>
                  )}
                </th>
                {values.map((value, i) => (
                  <td
                    key={snapshots[i].id}
                    className="px-1 py-2 tabular-nums sm:px-3"
                  >
                    {value ?? '—'}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </TooltipProvider>
  );
}

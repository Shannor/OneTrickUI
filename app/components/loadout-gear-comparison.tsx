import { ChevronDown, Layers } from 'lucide-react';
import type { ComparedLoadout } from '~/api';
import { LoadoutComparisonTable } from '~/components/loadout-comparison-table';
import { MobileLoadoutComparison } from '~/components/mobile-loadout-comparison';

export function LoadoutGearComparison({ items }: { items: ComparedLoadout[] }) {
  return (
    <details className="group/gear rounded-xl border border-primary/40">
      <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 rounded-xl bg-primary/5 px-3 py-2.5 text-foreground transition-colors hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring group-open/gear:rounded-b-none [&::-webkit-details-marker]:hidden">
        <span
          aria-hidden
          className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary"
        >
          <Layers className="size-4" />
        </span>
        <span className="min-w-0 flex-1 font-semibold">
          Compare gear and class stats
        </span>
        <ChevronDown
          aria-hidden
          className="size-5 shrink-0 group-open/gear:rotate-180"
        />
      </summary>
      <div className="border-t px-3 py-4">
        <div className="lg:hidden">
          <MobileLoadoutComparison items={items} />
        </div>
        <div className="hidden lg:block">
          <LoadoutComparisonTable items={items} />
        </div>
      </div>
    </details>
  );
}

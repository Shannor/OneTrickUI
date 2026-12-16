import { Check, LayoutGrid } from 'lucide-react';
import { cn, setBungieUrl } from '~/lib/utils';
import { getWeaponRarityClass } from '~/lib/weapon-rarity';

export interface GearFacetItem {
  value: string;
  label: string;
  subtitle?: string;
  icon?: string;
  darkIconBackdrop?: boolean;
  tierType?: number;
  matchCount: number;
}

function formatMatchCount(count: number): string {
  return `${count} ${count === 1 ? 'match' : 'matches'}`;
}

export function GearFacetItemRow({
  item,
  selected,
  onSelect,
}: {
  item: GearFacetItem;
  selected: boolean;
  onSelect: (value: string) => void;
}) {
  const iconUrl = setBungieUrl(item.icon);
  const rarityClass = getWeaponRarityClass({ tierType: item.tierType });

  return (
    <button
      type="button"
      role="option"
      aria-selected={selected}
      onClick={() => onSelect(item.value)}
      className={cn(
        'flex min-h-11 w-full touch-manipulation items-center justify-between gap-2.5 rounded-md px-2.5 py-2 text-left text-sm transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-9 sm:py-1.5',
        selected && 'bg-accent/70',
      )}
    >
      <span className="flex min-w-0 items-center gap-2">
        {iconUrl && (
          <img
            src={iconUrl}
            alt=""
            className={cn(
              'size-6 shrink-0 rounded object-cover',
              item.darkIconBackdrop &&
                'rounded-full bg-zinc-900 p-0.5 object-contain dark:bg-transparent dark:p-0',
            )}
          />
        )}
        <span className="flex min-w-0 flex-col">
          <span
            className={cn(
              'truncate font-sans font-medium text-foreground',
              rarityClass,
            )}
          >
            {item.label}
          </span>
          {item.subtitle && (
            <span className="truncate font-sans text-xs text-muted-foreground">
              {item.subtitle}
            </span>
          )}
        </span>
      </span>

      <span className="flex shrink-0 items-center gap-1.5">
        <span className="font-sans text-xs tabular-nums text-muted-foreground">
          {formatMatchCount(item.matchCount)}
        </span>
        {selected && (
          <Check className="size-4 shrink-0 text-primary" aria-hidden="true" />
        )}
      </span>
    </button>
  );
}

export function AllItemsOptionRow({
  label,
  selected,
  onSelect,
}: {
  label: string;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <div className="mb-1 border-b border-border/60 pb-1">
      <button
        type="button"
        role="option"
        aria-selected={selected}
        onClick={onSelect}
        className={cn(
          'flex min-h-11 w-full touch-manipulation items-center justify-between gap-2.5 rounded-md px-2.5 py-2 text-left text-sm transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-9 sm:py-1.5',
          selected && 'bg-accent/70 font-medium',
        )}
      >
        <span className="flex min-w-0 items-center gap-2">
          <span
            className={cn(
              'flex size-6 shrink-0 items-center justify-center rounded border',
              selected
                ? 'border-primary/40 bg-primary/15 text-primary'
                : 'border-border/70 bg-secondary/60 text-muted-foreground',
            )}
            aria-hidden="true"
          >
            <LayoutGrid className="size-3.5" />
          </span>
          <span className="truncate font-sans font-medium text-foreground">
            {label}
          </span>
        </span>
        {selected ? (
          <Check className="size-4 shrink-0 text-primary" aria-hidden="true" />
        ) : (
          <span
            aria-hidden="true"
            className="shrink-0 font-sans text-xs text-muted-foreground"
          >
            Show all
          </span>
        )}
      </button>
    </div>
  );
}

import { Zap } from 'lucide-react';
import { Button } from '~/components/ui/button';
import { cn, setBungieUrl } from '~/lib/utils';
import { getWeaponRarityClass } from '~/lib/weapon-rarity';

import type { QuickFilterShortcut } from './launchpad-helpers';

export interface QuickFilterStripProps {
  shortcuts: readonly QuickFilterShortcut[];
  onSelect: (shortcut: QuickFilterShortcut) => void;
}

export function QuickFilterStrip({
  shortcuts,
  onSelect,
}: QuickFilterStripProps) {
  if (shortcuts.length === 0) {
    return null;
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground">
        <Zap className="size-3.5 text-primary" aria-hidden="true" />
        Quick filters
      </span>
      {shortcuts.map((shortcut) => (
        <Button
          key={shortcut.key}
          type="button"
          variant="outline"
          size="sm"
          className="min-h-9 max-w-full gap-1.5 rounded-full px-3 text-xs"
          onClick={() => onSelect(shortcut)}
        >
          {shortcut.icon && (
            <img
              src={setBungieUrl(shortcut.icon)}
              alt=""
              className="size-4 shrink-0 rounded-sm"
              loading="lazy"
            />
          )}
          <span className="font-semibold uppercase tracking-wide text-muted-foreground">
            {shortcut.group}
          </span>
          <span
            className={cn(
              'truncate font-medium',
              getWeaponRarityClass({ tierType: shortcut.tierType }),
            )}
          >
            {shortcut.label}
          </span>
          <span className="tabular-nums text-muted-foreground">
            {shortcut.count}
          </span>
        </Button>
      ))}
    </div>
  );
}

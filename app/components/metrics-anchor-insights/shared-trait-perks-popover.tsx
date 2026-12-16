import { Info } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '~/components/ui/popover';
import type { NormalizedTraitPerk } from '~/lib/metrics-perk-insights';
import { cn, setBungieUrl } from '~/lib/utils';

const HOVER_CLOSE_DELAY_MS = 180;

export interface SharedTraitPerksPopoverProps {
  perks: readonly NormalizedTraitPerk[];
  className?: string;
}

export function SharedTraitPerksPopover({
  perks,
  className,
}: SharedTraitPerksPopoverProps) {
  const [openBy, setOpenBy] = useState<'hover' | 'press' | null>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );
  const contentRef = useRef<HTMLDivElement>(null);
  const wasPressed = useRef(false);
  const titleId = useId();

  useEffect(() => () => clearTimeout(closeTimer.current), []);

  if (perks.length === 0) {
    return null;
  }

  function scheduleClose() {
    clearTimeout(closeTimer.current);
    closeTimer.current = setTimeout(
      () => setOpenBy((open) => (open === 'hover' ? null : open)),
      HOVER_CLOSE_DELAY_MS,
    );
  }

  const label = `+${perks.length} shared`;

  return (
    <Popover open={openBy !== null} onOpenChange={() => setOpenBy(null)}>
      <PopoverTrigger
        type="button"
        aria-label={`View ${perks.length} shared ${perks.length === 1 ? 'trait' : 'traits'} across rolls`}
        className={cn(
          'inline-flex min-h-7 touch-manipulation items-center gap-1 rounded-md border border-dashed border-border/80 px-2 py-0.5 font-sans text-xs font-medium text-muted-foreground transition-colors hover:border-border hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-6',
          className,
        )}
        onPointerEnter={(event) => {
          if (event.pointerType !== 'mouse') return;
          clearTimeout(closeTimer.current);
          setOpenBy((open) => open ?? 'hover');
        }}
        onPointerLeave={scheduleClose}
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          clearTimeout(closeTimer.current);
          if (openBy !== 'press') {
            wasPressed.current = true;
            contentRef.current?.focus({ preventScroll: true });
          }
          setOpenBy(openBy === 'press' ? null : 'press');
        }}
      >
        <span>{label}</span>
        <Info className="h-3 w-3 shrink-0" aria-hidden="true" />
      </PopoverTrigger>
      <PopoverContent
        ref={contentRef}
        aria-labelledby={titleId}
        collisionPadding={12}
        className="w-64 max-w-[calc(100vw-1.5rem)] p-3 font-sans"
        onOpenAutoFocus={(event) => {
          if (!wasPressed.current) event.preventDefault();
        }}
        onCloseAutoFocus={(event) => {
          if (!wasPressed.current) event.preventDefault();
          wasPressed.current = false;
        }}
        onPointerEnter={() => clearTimeout(closeTimer.current)}
        onPointerLeave={scheduleClose}
        onClick={(event) => event.stopPropagation()}
      >
        <h3 id={titleId} className="text-xs font-semibold text-foreground">
          Shared traits across rolls
        </h3>
        <p className="mt-0.5 text-[11px] text-muted-foreground">
          Active on all compared rolls of this weapon:
        </p>
        <ul className="mt-2 space-y-1.5">
          {perks.map((perk) => {
            const iconUrl = setBungieUrl(perk.icon);
            return (
              <li
                key={perk.hash}
                className="flex items-center gap-2 text-xs font-medium text-foreground"
              >
                {iconUrl && (
                  <img
                    src={iconUrl}
                    alt=""
                    className="h-4 w-4 shrink-0 rounded-full bg-zinc-900 p-0.5 object-contain dark:bg-transparent dark:p-0"
                  />
                )}
                <span className="truncate">{perk.name}</span>
              </li>
            );
          })}
        </ul>
      </PopoverContent>
    </Popover>
  );
}

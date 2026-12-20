import { ChevronDown, Search } from 'lucide-react';
import { type ReactNode, useId } from 'react';
import { Input } from '~/components/ui/input';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '~/components/ui/popover';
import { cn } from '~/lib/utils';

export const GEAR_FACET_SEARCH_THRESHOLD = 6;

export interface GearFacetTriggerDisplay {
  prefix: string;
  text: string;
  description?: string;
  icon?: string;
  darkIconBackdrop?: boolean;
  rarityClass?: string;
  isActive: boolean;
}

export interface GearFacetPopoverProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  triggerAriaLabel: string;
  listboxLabel: string;
  trigger: GearFacetTriggerDisplay;
  showSearch: boolean;
  query: string;
  onQueryChange: (value: string) => void;
  searchPlaceholder: string;
  headerSlot?: ReactNode;
  children: ReactNode;
}

export function GearFacetPopover({
  open,
  onOpenChange,
  triggerAriaLabel,
  listboxLabel,
  trigger,
  showSearch,
  query,
  onQueryChange,
  searchPlaceholder,
  headerSlot,
  children,
}: GearFacetPopoverProps) {
  const listId = useId();
  const searchId = useId();
  const descriptionId = useId();

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={triggerAriaLabel}
          aria-describedby={trigger.description ? descriptionId : undefined}
          aria-expanded={open}
          aria-haspopup="listbox"
          aria-controls={open ? listId : undefined}
          className={cn(
            'inline-flex min-h-11 w-full touch-manipulation items-center justify-between gap-2 rounded-md border px-3 py-2 text-left text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 sm:min-h-9 sm:w-auto sm:min-w-[11.5rem] sm:max-w-[16rem] sm:py-1.5',
            trigger.isActive
              ? 'border-primary/50 bg-primary/10 text-foreground'
              : 'border-input bg-background text-foreground hover:bg-secondary/40',
          )}
        >
          <span className="flex min-w-0 items-center gap-2">
            {trigger.icon && (
              <img
                src={trigger.icon}
                alt=""
                className={cn(
                  'size-5 shrink-0 rounded object-cover',
                  trigger.darkIconBackdrop &&
                    'rounded-full bg-zinc-900 object-contain p-0.5 dark:bg-transparent dark:p-0',
                )}
              />
            )}
            <span className="min-w-0">
              <span
                className={cn(
                  'flex min-w-0 items-baseline gap-x-1.5',
                  trigger.description && 'flex-wrap',
                )}
              >
                <span className="shrink-0 font-sans text-xs font-medium text-muted-foreground">
                  {trigger.prefix}
                </span>
                <span
                  className={cn(
                    'truncate font-sans font-medium',
                    trigger.isActive
                      ? (trigger.rarityClass ?? 'text-foreground')
                      : 'text-muted-foreground',
                  )}
                >
                  {trigger.text}
                </span>
              </span>
              {trigger.description && (
                <span
                  id={descriptionId}
                  className="block text-xs text-muted-foreground"
                >
                  {trigger.description}
                </span>
              )}
            </span>
          </span>
          <ChevronDown
            className="size-4 shrink-0 text-muted-foreground"
            aria-hidden="true"
          />
        </button>
      </PopoverTrigger>

      <PopoverContent
        align="start"
        collisionPadding={12}
        className="flex max-h-[min(26rem,var(--radix-popover-content-available-height))] w-80 max-w-[calc(100vw-1.5rem)] flex-col gap-2 overflow-hidden p-2 font-sans"
      >
        {showSearch && (
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              id={searchId}
              type="search"
              value={query}
              onChange={(event) => onQueryChange(event.target.value)}
              placeholder={searchPlaceholder}
              aria-label={searchPlaceholder}
              className="h-9 pl-8 font-sans text-sm"
            />
          </div>
        )}

        {headerSlot}

        <div
          id={listId}
          role="listbox"
          aria-label={listboxLabel}
          className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto overscroll-contain"
        >
          {children}
        </div>
      </PopoverContent>
    </Popover>
  );
}

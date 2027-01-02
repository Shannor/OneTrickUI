import { Button } from '~/components/ui/button';
import { useLoadoutCompareTray } from '~/hooks/use-loadout-compare-tray';
import type { ComparedBuild } from '~/lib/global-loadout-compare';
import { MAX_COMPARED_LOADOUTS } from '~/lib/query-params';
import { cn } from '~/lib/utils';

export function LoadoutCompareToggle({
  build,
  disabled = false,
  className,
}: {
  build: ComparedBuild;
  disabled?: boolean;
  className?: string;
}) {
  const tray = useLoadoutCompareTray();
  if (!tray) return null;

  const selected = tray.builds.some(({ id }) => id === build.id);
  const full = tray.builds.length >= MAX_COMPARED_LOADOUTS;
  const addLabel = full ? 'Compare full' : '+ Compare';

  return (
    <Button
      type="button"
      size="sm"
      variant={selected ? 'secondary' : 'outline'}
      className={cn('min-h-11 touch-manipulation sm:min-h-9', className)}
      aria-pressed={selected}
      disabled={disabled || (!selected && full)}
      onClick={() => tray.toggle(build)}
    >
      {selected ? 'In Compare' : addLabel}
    </Button>
  );
}

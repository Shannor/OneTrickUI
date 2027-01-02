import type { CharacterSnapshot } from '~/api';
import { Button } from '~/components/ui/button';
import { useLoadoutCompareTray } from '~/hooks/use-loadout-compare-tray';
import { MAX_COMPARED_LOADOUTS } from '~/lib/query-params';
import { cn } from '~/lib/utils';

export type CompareSnapshot = Pick<
  CharacterSnapshot,
  'id' | 'name' | 'userId' | 'characterId'
>;

export function LoadoutCompareToggle({
  snapshot,
  disabled = false,
  onAdd,
  className,
}: {
  snapshot: CompareSnapshot;
  disabled?: boolean;
  onAdd?: (snapshotId: string) => void;
  className?: string;
}) {
  const tray = useLoadoutCompareTray();
  if (
    !tray ||
    tray.characterPath !==
      `/profile/${snapshot.userId}/c/${snapshot.characterId}`
  ) {
    return null;
  }

  const selected = tray.builds.some(({ id }) => id === snapshot.id);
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
      onClick={() => {
        if (!selected && onAdd) {
          onAdd(snapshot.id);
          return;
        }
        tray.toggle({ id: snapshot.id, name: snapshot.name });
      }}
    >
      {selected ? 'In Compare' : addLabel}
    </Button>
  );
}

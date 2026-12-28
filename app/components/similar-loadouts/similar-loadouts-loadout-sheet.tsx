import { ArrowRight, SquareLibrary } from 'lucide-react';
import { Link } from 'react-router';
import type {
  CharacterSnapshot,
  ItemSnapshot,
  PlayerStats,
  WeaponInstanceMetrics,
} from '~/api';
import { calculateCombinedStats } from '~/calculations/precision';
import { ArmorSetBonusPill } from '~/components/armor-set-bonuses';
import { GearItemPill } from '~/components/gear-item-pill';
import { LoadoutSnapshotBody } from '~/components/match-scoreboard/participant-loadout-sheet';
import { Button } from '~/components/ui/button';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '~/components/ui/sheet';
import {
  ENERGY_BUCKET,
  KINETIC_BUCKET,
  POWER_BUCKET,
  getExotic,
} from '~/hooks/use-loadout';
import { useIsMobile } from '~/hooks/use-mobile';

export interface SimilarLoadoutSheetProps {
  snapshot: CharacterSnapshot | null;
  statsMap: Record<string, PlayerStats>;
  countMap: Record<string, number>;
  loadoutHref?: string;
  onClose: () => void;
}

function toWeaponPreview(item: ItemSnapshot): WeaponInstanceMetrics {
  const baseInfo = item.details?.baseInfo;
  const icon = baseInfo?.icon ?? '';
  return {
    referenceId: item.itemHash,
    bucketHash: baseInfo?.bucketHash,
    itemTypeDisplayName: baseInfo?.itemTypeDisplayName,
    display: {
      name: baseInfo?.name || item.name || 'Weapon',
      hasIcon: Boolean(icon),
      description: '',
      icon,
    },
    properties: item.details,
  };
}

export function SimilarLoadoutSheet({
  snapshot,
  statsMap,
  countMap,
  loadoutHref,
  onClose,
}: SimilarLoadoutSheetProps) {
  const isMobile = useIsMobile();

  if (!snapshot) {
    return null;
  }

  const stats = calculateCombinedStats(snapshot.id, [], statsMap, countMap);
  const exoticArmor = getExotic(snapshot.loadout).armor;
  const loadoutWeapons = [KINETIC_BUCKET, ENERGY_BUCKET, POWER_BUCKET]
    .map((bucket) => snapshot.loadout?.[bucket])
    .filter((item): item is ItemSnapshot => Boolean(item))
    .map(toWeaponPreview);

  const sheetSide = isMobile ? 'bottom' : 'right';
  const sheetContentClass = isMobile
    ? 'flex max-h-[88dvh] w-full flex-col gap-0 rounded-t-2xl p-0'
    : 'flex h-full w-full flex-col gap-0 p-0 sm:max-w-lg lg:max-w-xl';

  return (
    <Sheet open={true} onOpenChange={(open) => !open && onClose()}>
      <SheetContent
        side={sheetSide}
        className={sheetContentClass}
        data-testid="similar-loadout-sheet"
      >
        <SheetHeader className="shrink-0 space-y-0 border-b px-4 pb-3 pt-3 text-left sm:px-6 sm:pb-4 sm:pt-5">
          {isMobile && (
            <div
              aria-hidden="true"
              className="mx-auto mb-2.5 h-1 w-10 rounded-full bg-muted-foreground/30"
            />
          )}
          <div className="pr-8">
            <SheetTitle className="truncate text-base font-bold leading-tight sm:text-lg">
              {snapshot.name || 'Loadout'}
            </SheetTitle>
            <SheetDescription className="mt-0.5 text-xs tabular-nums text-muted-foreground">
              {stats.matches} Matches · {stats.winPercentage}% Win Rate ·{' '}
              {stats.kd.toFixed(2)} K/D
            </SheetDescription>
          </div>
        </SheetHeader>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">
          <div className="flex flex-col gap-5">
            <LoadoutSnapshotBody
              snapshot={snapshot}
              weapons={loadoutWeapons}
            />

            {exoticArmor && (
              <div className="border-t border-border/60 pt-4">
                <GearItemPill
                  label="Exotic Armor"
                  item={exoticArmor}
                  highlight={true}
                  tooltipHeading="Exotic Armor"
                />
              </div>
            )}

            {snapshot.armorSetBonuses && snapshot.armorSetBonuses.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 border-t border-border/60 pt-4">
                <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Set Bonuses
                </span>
                {snapshot.armorSetBonuses.map((bonus) => (
                  <ArmorSetBonusPill
                    key={String(bonus.setHash)}
                    bonus={bonus}
                    size="sm"
                  />
                ))}
              </div>
            )}
          </div>
        </div>

        {loadoutHref && (
          <div className="shrink-0 border-t bg-background/95 px-4 py-3 sm:px-6 sm:py-4">
            <Button asChild className="w-full gap-1.5">
              <Link to={loadoutHref}>
                <SquareLibrary className="h-4 w-4 shrink-0" />
                <span>Open Full Loadout Page</span>
                <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
              </Link>
            </Button>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}

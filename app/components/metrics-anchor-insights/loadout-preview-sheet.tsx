import { Loader2, SquareLibrary } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { type CharacterSnapshot, getSnapshot } from '~/api';
import { ClassStats } from '~/charts/ClassStats';
import {
  Abilities,
  Aspects,
  Fragments,
  SubClassHeader,
} from '~/components/sub-class';
import { Button } from '~/components/ui/button';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '~/components/ui/sheet';
import { Weapon } from '~/components/weapon';
import { getDetailWeapons } from '~/hooks/use-loadout';
import { useIsMobile } from '~/hooks/use-mobile';
import type { MapFitPivotSuggestion } from '~/lib/recommendations';
import { SubClassProvider } from '~/providers/sub-class-provider';

export interface LoadoutPreviewTarget {
  pivot: MapFitPivotSuggestion;
  location: string;
}

export interface LoadoutPreviewSheetProps {
  target: LoadoutPreviewTarget | null;
  loadoutBasePath?: string;
  onClose: () => void;
}

function LoadoutSnapshotPreviewBody({
  snapshot,
}: {
  snapshot: CharacterSnapshot;
}) {
  const [showClassDetails, setShowClassDetails] = useState(false);

  const statValues = Object.values(snapshot.stats ?? {})
    .filter((stat) => stat.name !== 'Power')
    .map((stat) => ({
      stat: stat.name,
      value: stat.value,
    }));

  const weapons = getDetailWeapons(snapshot.loadout);

  return (
    <div className="flex flex-col gap-5">
      <SubClassProvider snapshot={snapshot}>
        <SubClassHeader
          showMore={showClassDetails}
          onToggleShowMore={() => setShowClassDetails((prev) => !prev)}
        />
        {showClassDetails && (
          <div className="mt-3 flex flex-col gap-4 border-t border-border/60 pt-3">
            <Abilities />
            <Aspects />
            <Fragments />
          </div>
        )}
      </SubClassProvider>

      {statValues.length > 0 && (
        <div className="border-t border-border/60 pt-4">
          <ClassStats data={statValues} />
        </div>
      )}

      {weapons.length > 0 && (
        <div className="flex flex-col gap-5 border-t border-border/60 pt-4 [&_h5]:font-sans [&_h5]:text-base [&_h5]:tracking-tight sm:[&_h5]:text-lg">
          {weapons.map((item, index) => (
            <Weapon
              key={item.itemHash ? String(item.itemHash) : `weapon-${index}`}
              referenceId={item.itemHash}
              properties={item.details}
              stats={item.stats}
              showTitle={true}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export function LoadoutPreviewSheet({
  target,
  loadoutBasePath,
  onClose,
}: LoadoutPreviewSheetProps) {
  const isMobile = useIsMobile();
  const [cachedTarget, setCachedTarget] =
    useState<LoadoutPreviewTarget | null>(target);
  const [cache, setCache] = useState<
    Record<
      string,
      { snapshot: CharacterSnapshot | null; error: string | null }
    >
  >({});

  if (target && target !== cachedTarget) {
    setCachedTarget(target);
  }

  const activeTarget = target ?? cachedTarget;
  const snapshotId = target?.pivot.id;
  const hasEntry = Boolean(snapshotId && snapshotId in cache);

  useEffect(() => {
    if (!snapshotId || hasEntry) {
      return;
    }

    let cancelled = false;

    getSnapshot({ path: { snapshotId } })
      .then(({ data, error: apiError }) => {
        if (cancelled) return;
        setCache((prev) => ({
          ...prev,
          [snapshotId]:
            apiError || !data
              ? {
                  snapshot: null,
                  error: 'Unable to load full details for this loadout.',
                }
              : { snapshot: data, error: null },
        }));
      })
      .catch(() => {
        if (cancelled) return;
        setCache((prev) => ({
          ...prev,
          [snapshotId]: {
            snapshot: null,
            error: 'Unable to load full details for this loadout.',
          },
        }));
      });

    return () => {
      cancelled = true;
    };
  }, [snapshotId, hasEntry]);

  const entry = snapshotId ? cache[snapshotId] : undefined;
  const snapshot = entry?.snapshot ?? null;
  const error = entry?.error ?? null;
  const loading = Boolean(snapshotId && !entry);

  if (!activeTarget) {
    return null;
  }

  const isOpen = target !== null;
  const sheetSide = isMobile ? 'bottom' : 'right';
  const sheetContentClass = isMobile
    ? 'flex max-h-[88dvh] w-full flex-col gap-0 overflow-x-hidden rounded-t-2xl p-0 font-sans'
    : 'flex h-full w-full flex-col gap-0 overflow-x-hidden p-0 font-sans sm:max-w-lg lg:max-w-xl';

  const { pivot, location } = activeTarget;
  const statsSummary = `${pivot.kd.toFixed(2)} K/D · ${pivot.winPct}% W (${pivot.games}m) on ${location}`;
  const loadoutHref = loadoutBasePath ? `${loadoutBasePath}/${pivot.id}` : undefined;

  return (
    <Sheet open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <SheetContent side={sheetSide} className={sheetContentClass}>
        <SheetHeader className="shrink-0 space-y-0 border-b px-4 pb-3 pt-3 text-left sm:px-6 sm:pb-4 sm:pt-5">
          {isMobile && (
            <div
              aria-hidden="true"
              className="mx-auto mb-2.5 h-1 w-10 rounded-full bg-muted-foreground/30"
            />
          )}
          <div className="min-w-0 pr-8">
            <SheetTitle className="truncate font-sans text-xl font-bold leading-tight tracking-tight sm:text-2xl">
              {pivot.name}
            </SheetTitle>
            <SheetDescription className="mt-0.5 truncate text-xs tabular-nums text-muted-foreground">
              {statsSummary}
            </SheetDescription>
          </div>
        </SheetHeader>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">
          {loading && (
            <div className="flex items-center justify-center gap-2 py-12 text-xs text-muted-foreground">
              <Loader2 className="size-4 animate-spin text-primary" aria-hidden="true" />
              Loading loadout details…
            </div>
          )}
          {!loading && error && (
            <p className="py-6 text-center text-xs text-muted-foreground">
              {error}
            </p>
          )}
          {!loading && !error && snapshot && (
            <LoadoutSnapshotPreviewBody key={snapshot.id} snapshot={snapshot} />
          )}
        </div>

        {loadoutHref && (
          <div className="shrink-0 border-t bg-background/95 px-4 py-3 sm:px-6 sm:py-4">
            <Button
              asChild
              variant="default"
              size="sm"
              className="min-h-10 w-full touch-manipulation justify-center text-xs font-semibold"
            >
              <Link to={loadoutHref}>
                <SquareLibrary className="mr-1.5 h-3.5 w-3.5 shrink-0" />
                <span className="truncate">View Loadout</span>
              </Link>
            </Button>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}

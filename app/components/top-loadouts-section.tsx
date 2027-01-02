import { AlertCircleIcon, ArrowRightIcon, SwordsIcon } from 'lucide-react';
import { Suspense } from 'react';
import { Await, Link } from 'react-router';
import type { GetBestPerformingLoadoutsResponse } from '~/api';
import { Empty } from '~/components/empty';
import { LoadoutCard } from '~/components/loadout-card';
import { Badge } from '~/components/ui/badge';
import { Button } from '~/components/ui/button';
import { Card, CardContent } from '~/components/ui/card';
import { Skeleton } from '~/components/ui/skeleton';
import { useLoadoutCompareTray } from '~/hooks/use-loadout-compare-tray';
import { useProfileData } from '~/hooks/use-route-loaders';
import { MAX_COMPARED_LOADOUTS } from '~/lib/query-params';
import { cn } from '~/lib/utils';

export interface TopLoadoutsResult {
  data: GetBestPerformingLoadoutsResponse;
  error?: string;
}

export const EMPTY_TOP_LOADOUTS: GetBestPerformingLoadoutsResponse = {
  items: [],
  count: {},
  stats: {},
};

export function LoadoutCardSkeleton() {
  return (
    <Card
      aria-hidden="true"
      className="flex h-full w-full min-w-0 flex-col overflow-hidden border"
    >
      <CardContent className="flex h-full w-full min-w-0 flex-1 flex-col justify-between gap-4 p-4 sm:p-5">
        <div className="flex w-full min-w-0 flex-col gap-4">
          <div className="flex w-full min-w-0 flex-col gap-2">
            <div className="flex w-full items-center justify-between gap-2">
              <Skeleton className="h-6 w-2/3" />
              <Skeleton className="h-4 w-20 shrink-0" />
            </div>
            <div className="flex items-center gap-2">
              <Skeleton className="h-8 w-8 shrink-0 rounded-md" />
              <Skeleton className="h-4 w-28" />
            </div>
          </div>

          <div className="grid w-full min-w-0 grid-cols-2 gap-x-4 gap-y-2.5">
            {Array.from({ length: 4 }).map((_, idx) => (
              <div key={idx} className="flex min-w-0 flex-col gap-1.5">
                <Skeleton className="h-3.5 w-16" />
                <Skeleton className="h-7 w-14" />
              </div>
            ))}
          </div>

          <div className="flex w-full min-w-0 flex-col gap-3 border-t border-border/40 pt-3.5">
            <Skeleton className="h-3.5 w-24" />
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {Array.from({ length: 4 }).map((_, idx) => (
                <div key={idx} className="flex items-center gap-2.5">
                  <Skeleton className="h-8 w-8 shrink-0 rounded" />
                  <div className="flex flex-1 flex-col gap-1">
                    <Skeleton className="h-3.5 w-24" />
                    <Skeleton className="h-3 w-16" />
                  </div>
                </div>
              ))}
            </div>
            <Skeleton className="h-6 w-28 rounded-full" />
          </div>
        </div>

        <div className="flex min-w-0 items-center justify-end pt-1">
          <Skeleton className="h-4 w-32" />
        </div>
      </CardContent>
    </Card>
  );
}

export function TopLoadoutsSkeletonGrid({ count = 3 }: { count?: number }) {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Loading top loadouts"
      data-testid="top-loadouts-skeleton"
      className="grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-3"
    >
      {Array.from({ length: count }).map((_, idx) => (
        <LoadoutCardSkeleton key={idx} />
      ))}
    </div>
  );
}

export function TopLoadoutsErrorState({
  hasSessions = false,
  browseAllTo,
}: {
  hasSessions?: boolean;
  browseAllTo?: string;
}) {
  const { isOwner } = useProfileData();
  return (
    <Empty
      icon={
        <AlertCircleIcon className="h-12 w-12 self-center text-muted-foreground/60" />
      }
      title="Unable to Load Top Loadouts"
      description="We couldn't load top performing loadouts right now. Please try again later."
    >
      {hasSessions && browseAllTo && (
        <div className="flex flex-wrap items-center justify-center gap-3">
          <Button
            asChild
            variant={isOwner ? 'outline' : 'default'}
            className="min-h-11 touch-manipulation sm:min-h-10"
          >
            <Link to={browseAllTo}>Browse All Loadouts</Link>
          </Button>
        </div>
      )}
    </Empty>
  );
}

function TopLoadoutsHeader({
  viewAllTo,
  showViewAll = false,
}: {
  viewAllTo: string;
  showViewAll?: boolean;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex flex-wrap items-center gap-2.5">
        <h3 className="scroll-m-20 text-2xl font-semibold tracking-tight">
          Top Loadouts
        </h3>
        <Badge
          variant="secondary"
          className="text-xs font-medium uppercase tracking-wider"
        >
          All Modes · Min. 10 Games
        </Badge>
      </div>
      {showViewAll && (
        <Link
          to={viewAllTo}
          className="inline-flex min-h-11 shrink-0 touch-manipulation items-center gap-1 whitespace-nowrap rounded-md px-2.5 py-1.5 text-sm font-semibold text-primary hover:underline sm:min-h-10"
        >
          <span>View all loadouts</span>
          <ArrowRightIcon className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      )}
    </div>
  );
}

function TopLoadoutsContent({
  result,
  hasSessions,
  browseAllTo,
  onSelectLoadout,
}: {
  result?: TopLoadoutsResult;
  hasSessions: boolean;
  browseAllTo: string;
  onSelectLoadout: (snapshotId: string) => void;
}) {
  const { isOwner } = useProfileData();
  const tray = useLoadoutCompareTray();
  if (result?.error) {
    return (
      <TopLoadoutsErrorState
        hasSessions={hasSessions}
        browseAllTo={browseAllTo}
      />
    );
  }

  const topLoadouts = result?.data?.items ?? [];
  const statsRecord = (result?.data?.stats ?? {}) as Record<
    string,
    Record<string, { value?: number }>
  >;
  const countRecord = (result?.data?.count ?? {}) as Record<string, number>;

  if (topLoadouts.length > 0) {
    return (
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-3">
        {topLoadouts.map((snapshot) => {
          const inCompare = tray?.builds.some(({ id }) => id === snapshot.id);
          const compareFull = tray?.builds.length === MAX_COMPARED_LOADOUTS;
          const addCompareLabel = compareFull ? 'Compare full' : '+ Compare';

          return (
            <LoadoutCard
              key={snapshot.id}
              snapshot={snapshot}
              stats={statsRecord[snapshot.id]}
              gamesCount={countRecord[snapshot.id] ?? 0}
              compact
              className={cn(isOwner && inCompare && 'border-primary')}
              onClick={() => onSelectLoadout(snapshot.id)}
              footerAction={
                isOwner &&
                tray && (
                  <Button
                    type="button"
                    size="sm"
                    variant={inCompare ? 'secondary' : 'outline'}
                    className="min-h-11"
                    aria-pressed={Boolean(inCompare)}
                    disabled={!inCompare && compareFull}
                    onClick={() =>
                      tray.toggle({ id: snapshot.id, name: snapshot.name })
                    }
                  >
                    {inCompare ? 'In Compare' : addCompareLabel}
                  </Button>
                )
              }
            />
          );
        })}
      </div>
    );
  }

  return (
    <Empty
      icon={
        <SwordsIcon className="h-12 w-12 self-center text-muted-foreground/60" />
      }
      title={isOwner ? 'Get in the Crucible!' : 'No Top Loadouts Yet'}
      description={
        isOwner
          ? 'Play at least 10 games with a loadout so your top builds will start showing up!'
          : 'This Guardian has not recorded 10 or more games with a single loadout on this character yet.'
      }
    >
      {hasSessions && (
        <div className="flex flex-wrap items-center justify-center gap-3">
          <Button
            asChild
            variant={isOwner ? 'outline' : 'default'}
            className="min-h-11 touch-manipulation sm:min-h-10"
          >
            <Link to={browseAllTo}>Browse All Loadouts</Link>
          </Button>
        </div>
      )}
    </Empty>
  );
}

export interface TopLoadoutsSectionProps {
  loadouts: TopLoadoutsResult | Promise<TopLoadoutsResult>;
  hasSessions: boolean;
  userId?: string;
  characterId?: string;
  onSelectLoadout: (snapshotId: string) => void;
}

export function TopLoadoutsSection({
  loadouts,
  hasSessions,
  userId,
  characterId,
  onSelectLoadout,
}: TopLoadoutsSectionProps) {
  const viewAllTo =
    userId && characterId
      ? `/profile/${userId}/c/${characterId}/loadouts`
      : 'loadouts';
  const browseAllTo =
    userId && characterId
      ? `/profile/${userId}/c/${characterId}/loadouts?minimum=0`
      : 'loadouts?minimum=0';

  return (
    <section className="flex flex-col gap-4">
      <Suspense
        key={`${userId ?? ''}:${characterId ?? ''}`}
        fallback={
          <>
            <TopLoadoutsHeader viewAllTo={viewAllTo} />
            <TopLoadoutsSkeletonGrid />
          </>
        }
      >
        <Await
          resolve={loadouts}
          errorElement={
            <>
              <TopLoadoutsHeader viewAllTo={viewAllTo} />
              <TopLoadoutsErrorState
                hasSessions={hasSessions}
                browseAllTo={browseAllTo}
              />
            </>
          }
        >
          {(resolved) => {
            const topLoadouts = resolved?.data?.items ?? [];
            const hasLoadouts = !resolved?.error && topLoadouts.length > 0;

            return (
              <>
                <TopLoadoutsHeader
                  viewAllTo={viewAllTo}
                  showViewAll={hasLoadouts}
                />
                <TopLoadoutsContent
                  result={resolved}
                  hasSessions={hasSessions}
                  browseAllTo={browseAllTo}
                  onSelectLoadout={onSelectLoadout}
                />
              </>
            );
          }}
        </Await>
      </Suspense>
    </section>
  );
}

import { type ReactNode, useEffect } from 'react';
import { Link, useFetcher } from 'react-router';
import type { BaselineMatchStats, EquippedBuildItem } from '~/api';
import { cn } from '~/lib/utils';
import type { loader } from '~/routes/home-context';

const checkedAtFormat = new Intl.DateTimeFormat('en-US', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'UTC',
});
const winRateFormat = new Intl.NumberFormat('en-US', {
  style: 'percent',
  maximumFractionDigits: 1,
});

interface EquippedHomeProps {
  userId: string;
  characterId: string;
  children?: ReactNode;
}

export function EquippedHome({
  userId,
  characterId,
  children,
}: EquippedHomeProps) {
  const { data: buildResult, load: loadBuild } = useFetcher<typeof loader>();
  const { data: baselineResult, load: loadBaseline } =
    useFetcher<typeof loader>();

  useEffect(() => {
    const resource = `/resources/home/${encodeURIComponent(userId)}/${encodeURIComponent(characterId)}`;
    void loadBuild(`${resource}/build`);
    void loadBaseline(`${resource}/baseline`);
  }, [userId, characterId, loadBuild, loadBaseline]);

  const build = buildResult?.section === 'build' ? buildResult.build : null;
  const baseline =
    baselineResult?.section === 'baseline' ? baselineResult.baseline : null;

  return (
    <section
      aria-label="Equipped build"
      className="flex flex-col gap-4 border-b pb-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-2xl tracking-wide">Equipped Build</h2>
          {children && (
            <p className="text-sm text-muted-foreground">
              Start tracking before you queue to see how this build performs.
            </p>
          )}
        </div>
        {children}
      </div>
      {!buildResult && (
        <p role="status" className="text-sm text-muted-foreground">
          Checking equipped gear…
        </p>
      )}
      {buildResult && !build && (
        <p role="status" className="text-sm text-muted-foreground">
          Equipped gear is unavailable.
        </p>
      )}
      {build && (
        <>
          <ul className="grid gap-x-5 gap-y-3 sm:grid-cols-2 xl:grid-cols-3">
            {build.subclass && <BuildItem item={build.subclass} />}
            {build.weapons.map((item) => (
              <BuildItem key={item.bucketHash} item={item} />
            ))}
            {build.exoticArmor.map((item) => (
              <BuildItem key={item.bucketHash} item={item} />
            ))}
          </ul>
          <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 text-xs text-muted-foreground">
            <p>
              Checked{' '}
              <time dateTime={build.checkedAt.toISOString()}>
                {checkedAtFormat.format(build.checkedAt)} UTC
              </time>
            </p>
            {build.matchedSnapshotId && (
              <Link
                to={`loadouts/${encodeURIComponent(build.matchedSnapshotId)}`}
                className="font-medium text-primary underline-offset-4 hover:underline"
              >
                Tracked before
              </Link>
            )}
          </div>
        </>
      )}
      {baseline && <RecentCrucible baseline={baseline} />}
    </section>
  );
}

function BuildItem({ item }: { item: EquippedBuildItem }) {
  return (
    <li className="flex min-w-0 items-center gap-3">
      {item.iconUrl && (
        <img
          src={item.iconUrl}
          alt=""
          width={40}
          height={40}
          className="size-10 shrink-0 rounded-sm"
        />
      )}
      <div className="min-w-0">
        <p
          className={cn(
            'text-sm font-medium',
            item.isExotic && 'text-yellow-700 dark:text-yellow-400',
          )}
        >
          {item.name || 'Unknown item'}
        </p>
        {item.itemType && (
          <p className="text-xs text-muted-foreground">{item.itemType}</p>
        )}
      </div>
    </li>
  );
}

function RecentCrucible({ baseline }: { baseline: BaselineMatchStats }) {
  const { matchesPlayed, kd, winRate } = baseline;
  return (
    <div className="flex flex-wrap items-baseline gap-x-5 gap-y-1 border-t pt-3 text-sm">
      <h3 className="font-medium">Recent Crucible</h3>
      {matchesPlayed === 0 ? (
        <p className="text-muted-foreground">No recent matches</p>
      ) : (
        <dl className="flex flex-wrap gap-x-5 gap-y-1 text-muted-foreground">
          <div className="flex items-baseline gap-1">
            <dt className="order-2">
              {matchesPlayed === 1 ? 'match' : 'matches'}
            </dt>
            <dd className="tabular-nums text-foreground">{matchesPlayed}</dd>
          </div>
          <div className="flex items-baseline gap-1">
            <dt className="order-2">K/D</dt>
            <dd className="tabular-nums text-foreground">{kd.toFixed(2)}</dd>
          </div>
          <div className="flex items-baseline gap-1">
            <dd className="tabular-nums text-foreground">
              {winRateFormat.format(winRate)}
            </dd>
            <dt>win rate</dt>
          </div>
        </dl>
      )}
    </div>
  );
}

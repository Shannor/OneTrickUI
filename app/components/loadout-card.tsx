import {
  ArrowRightIcon,
  CrosshairIcon,
  Gamepad2Icon,
  LayersIcon,
  SwordsIcon,
  TrophyIcon,
} from 'lucide-react';
import type { ReactNode } from 'react';
import type { CharacterSnapshot } from '~/api';
import {
  ArmorSetBonusPill,
  NoArmorSetBonusPill,
} from '~/components/armor-set-bonuses';
import { ArmorStats } from '~/components/armor-stats';
import { FormattedDate } from '~/components/formatted-date';
import { GearItemPill, hasArmorStats } from '~/components/gear-item-pill';
import { SubClassHeader } from '~/components/sub-class/header';
import { Button } from '~/components/ui/button';
import { Card, CardContent } from '~/components/ui/card';
import { TooltipProvider } from '~/components/ui/tooltip';
import { WeaponStats } from '~/components/weapon-stats';
import { getDetailWeapons, getExotic, isExoticItem } from '~/hooks/use-loadout';
import { EVEN_WIN_RATE_PCT } from '~/lib/metrics';
import {
  SEMANTIC_TEXT_CLASSES,
  getEfficiencyColorClass,
  getKdColorClass,
  getWinRateColorClass,
} from '~/lib/semantic-colors';
import { cn } from '~/lib/utils';
import { getRarityTextClass, getSnapshotItemRarity } from '~/lib/weapon-rarity';
import { SubClassProvider } from '~/providers/sub-class-provider';

export interface LoadoutCardProps {
  snapshot: CharacterSnapshot;
  stats?: {
    kd?: { value?: number };
    kda?: { value?: number };
    standing?: { value?: number };
  };
  gamesCount?: number;
  similarCount?: number;
  onSimilarClick?: (snapshot: CharacterSnapshot) => void;
  onClick?: () => void;
  compact?: boolean;
  footerAction?: ReactNode;
  className?: string;
}

export function LoadoutCard({
  snapshot,
  stats,
  gamesCount = 0,
  similarCount = 0,
  onSimilarClick,
  onClick,
  compact = false,
  footerAction,
  className,
}: LoadoutCardProps) {
  return (
    <TooltipProvider>
      <Card
        tabIndex={onClick ? 0 : undefined}
        className={cn(
          'group flex h-full w-full min-w-0 cursor-pointer flex-col overflow-hidden border transition-all duration-200 hover:border-primary hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
          className,
        )}
        onClick={onClick}
        onKeyDown={(e) => {
          if (
            onClick &&
            e.target === e.currentTarget &&
            (e.key === 'Enter' || e.key === ' ')
          ) {
            e.preventDefault();
            onClick();
          }
        }}
      >
        <CardContent
          className={cn(
            'flex h-full w-full min-w-0 flex-1 flex-col justify-between gap-4 p-4 sm:p-5',
            !compact && 'md:p-6 lg:p-7',
          )}
        >
          <div className="flex w-full min-w-0 flex-col gap-4">
            <LoadoutCardHeader
              snapshot={snapshot}
              similarCount={similarCount}
              onSimilarClick={onSimilarClick}
              compact={compact}
            />
            <LoadoutCardSummary
              stats={stats}
              gamesCount={gamesCount}
              compact={compact}
            />
            <div className="flex w-full min-w-0 flex-col gap-3 border-t border-border/40 pt-3.5">
              <LoadoutCardGear snapshot={snapshot} compact={compact} />
              <LoadoutCardSetBonuses snapshot={snapshot} compact={compact} />
            </div>
          </div>
          {footerAction ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div onClick={(event) => event.stopPropagation()}>
                {footerAction}
              </div>
              <LoadoutCardFooter />
            </div>
          ) : (
            <LoadoutCardFooter />
          )}
        </CardContent>
      </Card>
    </TooltipProvider>
  );
}

export function LoadoutCardHeader({
  snapshot,
  similarCount = 0,
  onSimilarClick,
  compact = false,
}: {
  snapshot: CharacterSnapshot;
  similarCount?: number;
  onSimilarClick?: (snapshot: CharacterSnapshot) => void;
  compact?: boolean;
}) {
  return (
    <div className="flex w-full min-w-0 flex-col gap-1.5">
      <div className="flex min-w-0 flex-col gap-1">
        <div className="flex w-full min-w-0 flex-col items-start gap-1.5 sm:flex-row sm:items-center sm:justify-between sm:gap-2">
          <h3
            className={cn(
              'w-full min-w-0 truncate font-bold tracking-tight text-foreground transition-colors group-hover:text-primary sm:w-auto sm:flex-1',
              compact ? 'text-lg sm:text-xl' : 'text-lg sm:text-xl lg:text-2xl',
            )}
          >
            {snapshot.name || 'Loadout'}
          </h3>
          {(similarCount > 0 || snapshot.createdAt) && (
            <div className="flex w-full flex-wrap items-center justify-between gap-2 sm:w-auto sm:shrink-0 sm:justify-end">
              {similarCount > 0 && (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  data-testid="similar-loadouts-trigger"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSimilarClick?.(snapshot);
                  }}
                  className="h-8 min-h-8 touch-manipulation gap-1.5 rounded-full px-3 py-1 text-xs font-semibold sm:h-7 sm:min-h-0 sm:px-2.5 sm:py-0.5"
                >
                  <LayersIcon className="h-3.5 w-3.5 text-primary" />
                  <span>{similarCount} Similar</span>
                </Button>
              )}
              {snapshot.createdAt && (
                <span className="shrink-0 text-xs text-muted-foreground sm:text-sm">
                  <FormattedDate
                    date={snapshot.createdAt}
                    formatStr="MMM d, yyyy"
                  />
                </span>
              )}
            </div>
          )}
        </div>
        {snapshot.description && (
          <p
            className={cn(
              'line-clamp-2 text-xs text-muted-foreground sm:text-sm',
              !compact && 'lg:text-base',
            )}
          >
            {snapshot.description}
          </p>
        )}
      </div>
      <SubClassProvider snapshot={snapshot}>
        <SubClassHeader />
      </SubClassProvider>
    </div>
  );
}

export function LoadoutCardSummary({
  stats,
  gamesCount,
  compact = false,
}: {
  stats?: {
    kd?: { value?: number };
    kda?: { value?: number };
    standing?: { value?: number };
  };
  gamesCount: number;
  compact?: boolean;
}) {
  const kd = stats?.kd?.value ?? 0;
  const kda = stats?.kda?.value ?? 0;
  const winRatio = stats?.standing?.value ?? 0;
  const winPercentage = Math.round(winRatio * 100);
  const isPositiveWinRate = winPercentage >= EVEN_WIN_RATE_PCT;
  const hasStats = gamesCount > 0 || stats != null;
  const statValueBaseClassName = cn(
    'font-bold tabular-nums tracking-tight',
    compact ? 'text-lg sm:text-xl' : 'text-xl sm:text-2xl',
  );

  return (
    <div
      className={cn(
        'grid w-full min-w-0 grid-cols-2 gap-x-4 gap-y-3',
        !compact && 'sm:grid-cols-4 sm:gap-x-6',
      )}
    >
      <div className="flex min-w-0 flex-col gap-0.5">
        <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          <Gamepad2Icon className="h-3.5 w-3.5 shrink-0 text-primary" />
          Matches
        </span>
        <div className="flex flex-wrap items-baseline gap-2">
          <span className={cn(statValueBaseClassName, 'text-foreground')}>
            {gamesCount}
          </span>
        </div>
      </div>

      <div className="flex min-w-0 flex-col gap-0.5">
        <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          <TrophyIcon className="h-3.5 w-3.5 shrink-0 text-primary" />
          Win Rate
        </span>
        <div className="flex flex-wrap items-baseline gap-1.5">
          <span
            className={cn(
              statValueBaseClassName,
              hasStats
                ? getWinRateColorClass(winPercentage)
                : 'text-foreground',
            )}
          >
            {winPercentage}%
          </span>
          <span
            className={cn(
              'text-xs font-semibold',
              isPositiveWinRate
                ? SEMANTIC_TEXT_CLASSES.positive
                : SEMANTIC_TEXT_CLASSES.negative,
            )}
          >
            {isPositiveWinRate ? 'Positive' : 'Negative'}
          </span>
        </div>
      </div>

      <div className="flex min-w-0 flex-col gap-0.5">
        <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          <CrosshairIcon className="h-3.5 w-3.5 shrink-0 text-primary" />
          K/D
        </span>
        <div className="flex flex-wrap items-baseline gap-2">
          <span
            className={cn(
              statValueBaseClassName,
              hasStats ? getKdColorClass(kd) : 'text-foreground',
            )}
          >
            {kd.toFixed(2)}
          </span>
        </div>
      </div>

      <div className="flex min-w-0 flex-col gap-0.5">
        <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          <SwordsIcon className="h-3.5 w-3.5 shrink-0 text-primary" />
          Efficiency
        </span>
        <div className="flex flex-wrap items-baseline gap-2">
          <span
            className={cn(
              statValueBaseClassName,
              hasStats ? getEfficiencyColorClass(kda) : 'text-foreground',
            )}
          >
            {kda.toFixed(2)}
          </span>
        </div>
      </div>
    </div>
  );
}

export function LoadoutCardGear({
  snapshot,
  compact = false,
}: {
  snapshot: CharacterSnapshot;
  compact?: boolean;
}) {
  const weapons = getDetailWeapons(snapshot.loadout);
  const { armor: exoticArmor } = getExotic(snapshot.loadout);

  const gearItems = [...weapons, ...(exoticArmor ? [exoticArmor] : [])];

  if (gearItems.length === 0) return null;

  return (
    <div className="flex w-full min-w-0 flex-col gap-2">
      <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        Gear & Weapons
      </span>
      <div
        className={cn(
          'grid grid-cols-1 gap-2 sm:grid-cols-2',
          !compact && 'lg:grid-cols-4',
        )}
      >
        {gearItems.map((item) => {
          const isExotic = isExoticItem(item);
          const name = item.details?.baseInfo?.name || 'Gear Item';
          const rarityClass = getRarityTextClass(getSnapshotItemRarity(item));

          return (
            <GearItemPill
              key={`${item.itemHash}-${name}`}
              item={item}
              size={compact ? 'sm' : 'md'}
              highlight={isExotic || undefined}
              tooltipContent={
                <div className="flex flex-col gap-2">
                  <span className={cn('text-sm font-bold', rarityClass)}>
                    {name}
                  </span>
                  {item.details?.stats &&
                    (hasArmorStats(item) ? (
                      <ArmorStats stats={item.details.stats} />
                    ) : (
                      <WeaponStats stats={item.details.stats} />
                    ))}
                </div>
              }
            />
          );
        })}
      </div>
    </div>
  );
}

export function LoadoutCardSetBonuses({
  snapshot,
  compact = false,
}: {
  snapshot: CharacterSnapshot;
  compact?: boolean;
}) {
  const bonuses = snapshot.armorSetBonuses ?? [];

  return (
    <div
      data-testid="loadout-card-set-bonuses"
      className="flex min-w-0 flex-wrap items-center gap-2"
    >
      {bonuses.length > 0 ? (
        bonuses.map((bonus) => (
          <ArmorSetBonusPill
            key={String(bonus.setHash)}
            bonus={bonus}
            size={compact ? 'sm' : 'md'}
          />
        ))
      ) : (
        <NoArmorSetBonusPill size={compact ? 'sm' : 'md'} />
      )}
    </div>
  );
}

export function LoadoutCardFooter() {
  return (
    <div className="flex min-h-8 min-w-0 items-center justify-end gap-1.5 pt-1 text-sm font-semibold text-primary transition-all group-hover:translate-x-0.5">
      <span className="truncate">View Loadout Details</span>
      <ArrowRightIcon className="h-4 w-4 shrink-0 transition-transform group-hover:translate-x-1" />
    </div>
  );
}

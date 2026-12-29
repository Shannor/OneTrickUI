import { AlertTriangleIcon, ChevronDown, Columns2 } from 'lucide-react';
import type {
  ArmorSetBonusSummary,
  ComparisonPerk,
  ItemSnapshot,
  SimilarSnapshotItem,
  SlotComparison,
} from '~/api';
import { getGearItemName } from '~/components/gear-item-pill';
import { Badge } from '~/components/ui/badge';
import {
  ENERGY_BUCKET,
  KINETIC_BUCKET,
  POWER_BUCKET,
  getExotic,
} from '~/hooks/use-loadout';
import {
  SEMANTIC_TEXT_CLASSES,
} from '~/lib/semantic-colors';
import { cn, setBungieUrl } from '~/lib/utils';

import {
  type PrimaryTargetComparison,
  extractClassStatMap,
  getCandidateComparisonNotes,
} from './similar-loadouts-utils';

export interface SimilarLoadoutsComparePanelProps {
  targetComparison: PrimaryTargetComparison;
  item: SimilarSnapshotItem;
}

function ComparePerkChips({
  perks,
  highlightedHashes,
  highlightClassName,
  emptyText = 'None',
}: {
  perks?: ComparisonPerk[];
  highlightedHashes?: Set<string>;
  highlightClassName: string;
  emptyText?: string;
}) {
  if (!perks || perks.length === 0) {
    return <span className="text-xs text-muted-foreground">{emptyText}</span>;
  }

  return (
    <ul className="flex flex-wrap gap-1.5">
      {perks.map((perk) => {
        const key = String(perk.hash);
        const isHighlighted = highlightedHashes?.has(key) ?? false;
        const iconUrl = setBungieUrl(perk.icon);

        return (
          <li
            key={key}
            data-changed={isHighlighted ? 'true' : undefined}
            className={cn(
              'inline-flex items-center gap-1.5 rounded border px-1.5 py-0.5 text-xs',
              isHighlighted
                ? highlightClassName
                : 'border-border/60 bg-muted/30 text-foreground',
            )}
          >
            {iconUrl && (
              <img
                src={iconUrl}
                alt=""
                aria-hidden="true"
                className="h-4 w-4 shrink-0 rounded-sm bg-zinc-900 p-0.5 object-contain"
              />
            )}
            <span className="break-words">{perk.name}</span>
          </li>
        );
      })}
    </ul>
  );
}

function UnavailableValue() {
  return (
    <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-800 dark:text-amber-300">
      <AlertTriangleIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      Unavailable
    </span>
  );
}

function SlotCompareRow({
  label,
  targetItem,
  candidateItem,
  comparison,
  emptyText = 'None',
}: {
  label: string;
  targetItem?: ItemSnapshot;
  candidateItem?: ItemSnapshot;
  comparison?: SlotComparison;
  emptyText?: string;
}) {
  const unavailable = !comparison || !comparison.available;
  const differs = comparison ? comparison.available && !comparison.match : false;

  const removedHashes = new Set(
    (comparison?.removed ?? []).map((perk) => String(perk.hash)),
  );
  const addedHashes = new Set(
    (comparison?.added ?? []).map((perk) => String(perk.hash)),
  );

  const isTargetDeltaOnly =
    Boolean(comparison) &&
    comparison?.target === undefined &&
    comparison?.removed !== undefined;
  const isCandidateDeltaOnly =
    Boolean(comparison) &&
    comparison?.candidate === undefined &&
    comparison?.added !== undefined;

  let diffState: 'unavailable' | 'differ' | 'match' = 'match';
  if (unavailable) {
    diffState = 'unavailable';
  } else if (differs) {
    diffState = 'differ';
  }

  return (
    <div
      data-testid={`compare-row-${label.toLowerCase().replace(/\s+/g, '-')}`}
      data-diff-state={diffState}
      className={cn(
        'grid grid-cols-1 gap-2 py-2.5 sm:grid-cols-[7.5rem_minmax(0,1fr)_minmax(0,1fr)] sm:items-start sm:gap-3',
        differs && '-mx-2 rounded-sm bg-violet-500/5 px-2',
        unavailable && '-mx-2 rounded-sm bg-amber-500/5 px-2',
      )}
    >
      <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
        <span>{label}</span>
        {differs && (
          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-violet-500" />
        )}
        {unavailable && (
          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500" />
        )}
      </div>

      <div className="flex min-w-0 flex-col gap-1">
        <span className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground sm:hidden">
          Primary Target
        </span>
        {targetItem && (
          <span className="truncate text-xs font-medium text-foreground">
            {getGearItemName(targetItem)}
          </span>
        )}
        {unavailable && <UnavailableValue />}
        {!unavailable && comparison && (
          <>
            {isTargetDeltaOnly && (
              <span className="text-[11px] font-medium text-muted-foreground">
                Removed
              </span>
            )}
            <ComparePerkChips
              perks={comparison.target ?? comparison.removed}
              highlightedHashes={differs ? removedHashes : undefined}
              highlightClassName="border-red-500/40 bg-red-500/10 font-medium text-red-900 dark:text-red-200"
              emptyText={isTargetDeltaOnly ? 'No removed items' : emptyText}
            />
          </>
        )}
      </div>

      <div className="flex min-w-0 flex-col gap-1">
        <span className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground sm:hidden">
          This Loadout
        </span>
        {candidateItem && (
          <span className="truncate text-xs font-medium text-foreground">
            {getGearItemName(candidateItem)}
          </span>
        )}
        {unavailable && <UnavailableValue />}
        {!unavailable && comparison && (
          <>
            {isCandidateDeltaOnly && (
              <span className="text-[11px] font-medium text-muted-foreground">
                Added
              </span>
            )}
            <ComparePerkChips
              perks={comparison.candidate ?? comparison.added}
              highlightedHashes={differs ? addedHashes : undefined}
              highlightClassName="border-emerald-500/40 bg-emerald-500/10 font-medium text-emerald-900 dark:text-emerald-200"
              emptyText={isCandidateDeltaOnly ? 'No added items' : emptyText}
            />
          </>
        )}
      </div>
    </div>
  );
}

function ArmorSetList({ sets }: { sets?: ArmorSetBonusSummary[] }) {
  if (!sets || sets.length === 0) {
    return (
      <span className="text-xs text-muted-foreground">
        No equipped armor sets
      </span>
    );
  }
  return (
    <ul className="flex flex-col gap-0.5 text-xs text-foreground">
      {sets.map((set) => (
        <li key={String(set.setHash)} className="flex items-baseline gap-1.5">
          <span className="min-w-0 break-words font-medium">{set.setName}</span>
          <span className="shrink-0 tabular-nums text-muted-foreground">
            ({set.pieceCount}pc)
          </span>
        </li>
      ))}
    </ul>
  );
}

export function SimilarLoadoutsComparePanel({
  targetComparison,
  item,
}: SimilarLoadoutsComparePanelProps) {
  const {
    exoticArmor: targetExotic,
    powerWeapon: targetPower,
    kineticWeapon: targetKinetic,
    energyWeapon: targetEnergy,
    classStatMap: targetClassStats,
  } = targetComparison;
  const { snapshot } = item;
  const notes = getCandidateComparisonNotes(item, targetComparison, true);
  const diffCount = notes.filter((n) => n.kind === 'diff').length;
  const unavailableCount = notes.filter((n) => n.kind === 'unavailable').length;
  const hasAttention = diffCount > 0 || unavailableCount > 0;

  const candidateExotic = getExotic(snapshot.loadout).armor;
  const candidatePower = snapshot.loadout?.[POWER_BUCKET];

  const candidateClassStats = extractClassStatMap(snapshot);
  const statDiffEntries = Object.entries(item.statDiffs ?? {}).filter(
    ([key, val]) => key !== 'Power' && val !== 0,
  );

  let summaryBadgeText = 'All matched';
  if (diffCount > 0 && unavailableCount > 0) {
    summaryBadgeText = `${diffCount} ${diffCount === 1 ? 'diff' : 'diffs'} · ${unavailableCount} unavailable`;
  } else if (diffCount > 0) {
    summaryBadgeText = `${diffCount} ${diffCount === 1 ? 'difference' : 'differences'}`;
  } else if (unavailableCount > 0) {
    summaryBadgeText = `${unavailableCount} unavailable`;
  }

  let summaryBadgeClasses = 'border-border/70 text-muted-foreground';
  if (diffCount > 0) {
    summaryBadgeClasses =
      'border-violet-500/40 bg-violet-500/10 text-violet-800 dark:text-violet-300';
  } else if (unavailableCount > 0) {
    summaryBadgeClasses =
      'border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300';
  }

  return (
    <details
      open={hasAttention}
      data-testid={`compare-panel-${snapshot.id}`}
      className="group/compare border-t border-border/50 pt-1"
    >
      <summary className="flex min-h-9 cursor-pointer list-none items-center justify-between gap-2 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary [&::-webkit-details-marker]:hidden">
        <span className="inline-flex min-w-0 items-center gap-2">
          <Columns2
            aria-hidden="true"
            className="h-3.5 w-3.5 shrink-0"
          />
          <span className="truncate font-semibold text-foreground">
            Compare with Primary
          </span>
          <Badge
            variant="outline"
            className={cn(
              'shrink-0 px-1.5 py-0 text-[11px] font-medium',
              summaryBadgeClasses,
            )}
          >
            {summaryBadgeText}
          </Badge>
        </span>
        <ChevronDown
          aria-hidden="true"
          className="h-4 w-4 shrink-0 transition-transform group-open/compare:rotate-180"
        />
      </summary>

      <div className="divide-y divide-border/50 pt-1">
        <div className="hidden grid-cols-[7.5rem_minmax(0,1fr)_minmax(0,1fr)] gap-3 border-b border-border/50 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground sm:grid">
          <span>Slot</span>
          <span>Primary Target</span>
          <span>This Loadout</span>
        </div>

        <SlotCompareRow
          label="Kinetic"
          targetItem={targetKinetic}
          candidateItem={snapshot.loadout?.[KINETIC_BUCKET]}
          comparison={item.weaponTraits?.kinetic}
          emptyText="No active traits"
        />

        <SlotCompareRow
          label="Energy"
          targetItem={targetEnergy}
          candidateItem={snapshot.loadout?.[ENERGY_BUCKET]}
          comparison={item.weaponTraits?.energy}
          emptyText="No active traits"
        />

        <SlotCompareRow
          label="Super"
          comparison={item.subclass?.super}
        />
        <SlotCompareRow
          label="Aspects"
          comparison={item.subclass?.aspects}
        />
        <SlotCompareRow
          label="Fragments"
          comparison={item.subclass?.fragments}
        />

        <div
          data-testid="compare-row-armor-sets"
          className={cn(
            'grid grid-cols-1 gap-2 py-2.5 sm:grid-cols-[7.5rem_minmax(0,1fr)_minmax(0,1fr)] sm:items-start sm:gap-3',
            (!item.armorSets || !item.armorSets.available) &&
              '-mx-2 rounded-sm bg-amber-500/5 px-2',
            item.armorSets?.available &&
              (!item.armorSets.bonusMatch || !item.armorSets.pieceMatch) &&
              '-mx-2 rounded-sm bg-sky-500/5 px-2',
          )}
        >
          <div className="text-xs font-semibold text-foreground">
            Armor Sets
          </div>
          <div className="flex min-w-0 flex-col gap-1">
            <span className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground sm:hidden">
              Primary Target
            </span>
            {item.armorSets?.available ? (
              <ArmorSetList sets={item.armorSets.targetSets} />
            ) : (
              <UnavailableValue />
            )}
          </div>
          <div className="flex min-w-0 flex-col gap-1">
            <span className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground sm:hidden">
              This Loadout
            </span>
            {item.armorSets?.available ? (
              <ArmorSetList sets={item.armorSets.candidateSets} />
            ) : (
              <UnavailableValue />
            )}
          </div>
        </div>

        <div
          data-testid="compare-row-exotic-armor"
          className={cn(
            'grid grid-cols-1 gap-2 py-2.5 sm:grid-cols-[7.5rem_minmax(0,1fr)_minmax(0,1fr)] sm:items-start sm:gap-3',
            !item.exoticArmorMatch && '-mx-2 rounded-sm bg-yellow-500/5 px-2',
          )}
        >
          <div className="text-xs font-semibold text-foreground">
            Exotic Armor
          </div>
          <div className="min-w-0 text-xs text-foreground">
            <span className="mr-1.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground sm:hidden">
              Primary:
            </span>
            {targetExotic ? getGearItemName(targetExotic) : 'None'}
          </div>
          <div className="min-w-0 text-xs text-foreground">
            <span className="mr-1.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground sm:hidden">
              Candidate:
            </span>
            {candidateExotic ? getGearItemName(candidateExotic) : 'None'}
          </div>
        </div>

        <div
          data-testid="compare-row-power-weapon"
          className={cn(
            'grid grid-cols-1 gap-2 py-2.5 sm:grid-cols-[7.5rem_minmax(0,1fr)_minmax(0,1fr)] sm:items-start sm:gap-3',
            !item.powerWeaponMatch && '-mx-2 rounded-sm bg-slate-500/5 px-2',
          )}
        >
          <div className="text-xs font-semibold text-foreground">
            Power Weapon
          </div>
          <div className="min-w-0 text-xs text-foreground">
            <span className="mr-1.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground sm:hidden">
              Primary:
            </span>
            {targetPower ? getGearItemName(targetPower) : 'None'}
          </div>
          <div className="min-w-0 text-xs text-foreground">
            <span className="mr-1.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground sm:hidden">
              Candidate:
            </span>
            {candidatePower ? getGearItemName(candidatePower) : 'None'}
          </div>
        </div>

        {statDiffEntries.length > 0 && (
          <div
            data-testid="compare-row-class-stats"
            className="grid grid-cols-1 gap-2 py-2.5 sm:grid-cols-[7.5rem_minmax(0,1fr)_minmax(0,1fr)] sm:items-start sm:gap-3"
          >
            <div className="text-xs font-semibold text-foreground">
              Stat Diffs
            </div>
            <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs tabular-nums text-muted-foreground">
              {statDiffEntries.map(([statName]) => (
                <span key={statName}>
                  {statName}:{' '}
                  <strong className="font-medium text-foreground">
                    {targetClassStats[statName] ?? '—'}
                  </strong>
                </span>
              ))}
            </div>
            <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs tabular-nums text-muted-foreground">
              {statDiffEntries.map(([statName, delta]) => (
                <span key={statName}>
                  {statName}:{' '}
                  <strong className="font-medium text-foreground">
                    {candidateClassStats[statName] ?? '—'}
                  </strong>{' '}
                  <span
                    className={
                      delta > 0
                        ? SEMANTIC_TEXT_CLASSES.positive
                        : SEMANTIC_TEXT_CLASSES.negative
                    }
                  >
                    ({delta > 0 ? `+${delta}` : delta})
                  </span>
                </span>
              ))}
            </div>
          </div>
        )}
      </div>
    </details>
  );
}

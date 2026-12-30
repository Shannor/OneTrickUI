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
  ARMOR_MOD_SLOTS,
  type PrimaryTargetComparison,
  extractClassStatMap,
  getCandidateComparisonNotes,
} from './similar-loadouts-utils';

export interface SimilarLoadoutsComparePanelProps {
  targetComparison: PrimaryTargetComparison;
  item: SimilarSnapshotItem;
}

function countPerkHashes(perks?: ComparisonPerk[]): Map<string, number> {
  const counts = new Map<string, number>();
  if (!perks) return counts;
  for (const perk of perks) {
    const key = String(perk.hash);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}

function getMatchingPerks(
  target?: ComparisonPerk[],
  removed?: ComparisonPerk[],
): ComparisonPerk[] {
  if (!target || target.length === 0) return [];
  const removedCounts = countPerkHashes(removed);
  const matching: ComparisonPerk[] = [];
  for (const perk of target) {
    const key = String(perk.hash);
    const remaining = removedCounts.get(key) ?? 0;
    if (remaining > 0) {
      removedCounts.set(key, remaining - 1);
      continue;
    }
    matching.push(perk);
  }
  return matching;
}

function ComparePerkChips({
  perks,
  highlightedCounts,
  highlightClassName,
  emptyText = 'None',
}: {
  perks?: ComparisonPerk[];
  highlightedCounts?: Map<string, number>;
  highlightClassName: string;
  emptyText?: string;
}) {
  if (!perks || perks.length === 0) {
    return <span className="text-xs text-muted-foreground">{emptyText}</span>;
  }

  const remainingHighlights = highlightedCounts
    ? new Map(highlightedCounts)
    : undefined;

  return (
    <ul className="flex flex-wrap gap-1.5">
      {perks.map((perk, index) => {
        const key = String(perk.hash);
        const remaining = remainingHighlights?.get(key) ?? 0;
        const isHighlighted = remaining > 0;
        if (isHighlighted && remainingHighlights) {
          remainingHighlights.set(key, remaining - 1);
        }
        const iconUrl = setBungieUrl(perk.icon);

        return (
          <li
            key={`${key}-${index}`}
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
  differRowClassName = 'bg-violet-500/5',
  differDotClassName = 'bg-violet-500',
  compactDelta = false,
}: {
  label: string;
  targetItem?: ItemSnapshot;
  candidateItem?: ItemSnapshot;
  comparison?: SlotComparison;
  emptyText?: string;
  differRowClassName?: string;
  differDotClassName?: string;
  compactDelta?: boolean;
}) {
  const unavailable = !comparison || !comparison.available;
  const differs = comparison ? comparison.available && !comparison.match : false;

  const hasDeltaLists =
    differs &&
    ((comparison?.removed?.length ?? 0) > 0 ||
      (comparison?.added?.length ?? 0) > 0);
  const showDeltaOnly = compactDelta && hasDeltaLists;
  const matchingPerks = showDeltaOnly
    ? getMatchingPerks(comparison?.target, comparison?.removed)
    : [];

  const targetPerks = showDeltaOnly
    ? comparison?.removed
    : (comparison?.target ?? comparison?.removed);
  const candidatePerks = showDeltaOnly
    ? comparison?.added
    : (comparison?.candidate ?? comparison?.added);

  const removedCounts = countPerkHashes(comparison?.removed);
  const addedCounts = countPerkHashes(comparison?.added);

  const isTargetDeltaOnly =
    showDeltaOnly ||
    (Boolean(comparison) &&
      comparison?.target === undefined &&
      comparison?.removed !== undefined);
  const isCandidateDeltaOnly =
    showDeltaOnly ||
    (Boolean(comparison) &&
      comparison?.candidate === undefined &&
      comparison?.added !== undefined);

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
        differs && `-mx-2 rounded-sm ${differRowClassName} px-2`,
        unavailable && '-mx-2 rounded-sm bg-amber-500/5 px-2',
      )}
    >
      <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
        <span>{label}</span>
        {differs && (
          <span
            className={cn(
              'h-1.5 w-1.5 shrink-0 rounded-full',
              differDotClassName,
            )}
          />
        )}
        {unavailable && (
          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500" />
        )}
      </div>

      <div
        className={cn(
          'grid gap-2 sm:contents',
          showDeltaOnly ? 'grid-cols-2' : 'grid-cols-1',
        )}
      >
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
              {isTargetDeltaOnly && !showDeltaOnly && (
                <span className="text-[11px] font-medium text-muted-foreground">
                  Removed
                </span>
              )}
              <ComparePerkChips
                perks={targetPerks}
                highlightedCounts={differs ? removedCounts : undefined}
                highlightClassName="border-red-500/40 bg-red-500/10 font-medium text-red-900 dark:text-red-200"
                emptyText={isTargetDeltaOnly ? 'None removed' : emptyText}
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
              {isCandidateDeltaOnly && !showDeltaOnly && (
                <span className="text-[11px] font-medium text-muted-foreground">
                  Added
                </span>
              )}
              <ComparePerkChips
                perks={candidatePerks}
                highlightedCounts={differs ? addedCounts : undefined}
                highlightClassName="border-emerald-500/40 bg-emerald-500/10 font-medium text-emerald-900 dark:text-emerald-200"
                emptyText={isCandidateDeltaOnly ? 'None added' : emptyText}
              />
            </>
          )}
        </div>
      </div>

      {showDeltaOnly && matchingPerks.length > 0 && (
        <details className="group/mods sm:col-span-2 sm:col-start-2">
          <summary className="inline-flex cursor-pointer list-none items-center gap-1 text-[11px] font-medium text-muted-foreground transition-colors hover:text-foreground [&::-webkit-details-marker]:hidden">
            <span>
              +{matchingPerks.length} matching{' '}
              {matchingPerks.length === 1 ? 'mod' : 'mods'}
            </span>
            <ChevronDown
              aria-hidden="true"
              className="h-3 w-3 transition-transform group-open/mods:rotate-180"
            />
          </summary>
          <div className="pt-1.5">
            <ComparePerkChips
              perks={matchingPerks}
              highlightClassName="border-border/60 bg-muted/30 text-foreground"
            />
          </div>
        </details>
      )}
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
  const changedArmorModSlots = item.armorMods
    ? ARMOR_MOD_SLOTS.filter((slot) => {
        const comparison = item.armorMods?.[slot.key];
        return !comparison || !comparison.available || !comparison.match;
      })
    : [];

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

  const slotRows: { key: string; attention: boolean; node: React.ReactNode }[] =
    [
      {
        key: 'kinetic',
        attention:
          !item.weaponTraits?.kinetic?.available ||
          !item.weaponTraits.kinetic.match,
        node: (
          <SlotCompareRow
            key="kinetic"
            label="Kinetic"
            targetItem={targetKinetic}
            candidateItem={snapshot.loadout?.[KINETIC_BUCKET]}
            comparison={item.weaponTraits?.kinetic}
            emptyText="No active traits"
          />
        ),
      },
      {
        key: 'energy',
        attention:
          !item.weaponTraits?.energy?.available ||
          !item.weaponTraits.energy.match,
        node: (
          <SlotCompareRow
            key="energy"
            label="Energy"
            targetItem={targetEnergy}
            candidateItem={snapshot.loadout?.[ENERGY_BUCKET]}
            comparison={item.weaponTraits?.energy}
            emptyText="No active traits"
          />
        ),
      },
      {
        key: 'super',
        attention:
          !item.subclass?.super?.available || !item.subclass.super.match,
        node: (
          <SlotCompareRow
            key="super"
            label="Super"
            comparison={item.subclass?.super}
          />
        ),
      },
      {
        key: 'aspects',
        attention:
          !item.subclass?.aspects?.available || !item.subclass.aspects.match,
        node: (
          <SlotCompareRow
            key="aspects"
            label="Aspects"
            comparison={item.subclass?.aspects}
          />
        ),
      },
      {
        key: 'fragments',
        attention:
          !item.subclass?.fragments?.available ||
          !item.subclass.fragments.match,
        node: (
          <SlotCompareRow
            key="fragments"
            label="Fragments"
            comparison={item.subclass?.fragments}
          />
        ),
      },
      ...(item.armorMods && changedArmorModSlots.length > 0
        ? changedArmorModSlots.map((slot) => ({
            key: `armor-mod-${slot.key}`,
            attention: true,
            node: (
              <SlotCompareRow
                key={slot.key}
                label={slot.category}
                comparison={item.armorMods?.[slot.key]}
                emptyText="No active mods"
                differRowClassName="bg-teal-500/5"
                differDotClassName="bg-teal-500"
                compactDelta
              />
            ),
          }))
        : [
            {
              key: 'armor-mods',
              attention: !item.armorMods,
              node: (
                <div
                  key="armor-mods"
                  data-testid="compare-row-armor-mods"
                  data-diff-state={item.armorMods ? 'match' : 'unavailable'}
                  className={cn(
                    'grid grid-cols-1 gap-2 py-2.5 sm:grid-cols-[7.5rem_minmax(0,1fr)_minmax(0,1fr)] sm:items-start sm:gap-3',
                    !item.armorMods && '-mx-2 rounded-sm bg-amber-500/5 px-2',
                  )}
                >
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                    <span>Armor Mods</span>
                    {!item.armorMods && (
                      <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500" />
                    )}
                  </div>
                  <div className="min-w-0 text-xs text-muted-foreground sm:col-span-2">
                    {item.armorMods ? (
                      'All active armor mods match across Helmet, Gauntlets, Chest, Legs, and Class Item.'
                    ) : (
                      <UnavailableValue />
                    )}
                  </div>
                </div>
              ),
            },
          ]),
      {
        key: 'armor-sets',
        attention:
          !item.armorSets ||
          !item.armorSets.available ||
          !item.armorSets.bonusMatch ||
          !item.armorSets.pieceMatch,
        node: (
          <div
            key="armor-sets"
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
        ),
      },
      {
        key: 'exotic-armor',
        attention: !item.exoticArmorMatch,
        node: (
          <div
            key="exotic-armor"
            data-testid="compare-row-exotic-armor"
            className={cn(
              'grid grid-cols-1 gap-2 py-2.5 sm:grid-cols-[7.5rem_minmax(0,1fr)_minmax(0,1fr)] sm:items-start sm:gap-3',
              !item.exoticArmorMatch &&
                '-mx-2 rounded-sm bg-yellow-500/5 px-2',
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
        ),
      },
      {
        key: 'power-weapon',
        attention: !item.powerWeaponMatch,
        node: (
          <div
            key="power-weapon"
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
        ),
      },
      ...(statDiffEntries.length > 0
        ? [
            {
              key: 'class-stats',
              attention: true,
              node: (
                <div
                  key="class-stats"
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
              ),
            },
          ]
        : []),
    ];

  const attentionRows = slotRows.filter((row) => row.attention);
  const matchedRows = slotRows.filter((row) => !row.attention);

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

        {attentionRows.length > 0
          ? attentionRows.map((row) => row.node)
          : matchedRows.map((row) => row.node)}

        {attentionRows.length > 0 && matchedRows.length > 0 && (
          <details className="group/matched py-1.5">
            <summary className="flex min-h-8 cursor-pointer list-none items-center justify-between gap-2 py-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary [&::-webkit-details-marker]:hidden">
              <span>Show matched gear ({matchedRows.length})</span>
              <ChevronDown
                aria-hidden="true"
                className="h-3.5 w-3.5 shrink-0 transition-transform group-open/matched:rotate-180"
              />
            </summary>
            <div className="divide-y divide-border/50 pt-1">
              {matchedRows.map((row) => row.node)}
            </div>
          </details>
        )}
      </div>
    </details>
  );
}

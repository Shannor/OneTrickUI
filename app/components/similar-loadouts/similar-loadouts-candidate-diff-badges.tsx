import {
  CheckCircle2,
  ChevronDown,
  InfoIcon,
  ShieldIcon,
  SwordsIcon,
} from 'lucide-react';
import { useState } from 'react';
import type { SimilarSnapshotItem } from '~/api';
import {
  GearItemDetailsSummary,
  getGearItemName,
} from '~/components/gear-item-pill';
import { badgeVariants } from '~/components/ui/badge';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '~/components/ui/tooltip';
import {
  POWER_BUCKET,
  SUBCLASS_BUCKET,
  effectiveInstanceId,
  getExotic,
} from '~/hooks/use-loadout';
import {
  SEMANTIC_BADGE_CLASSES,
  SEMANTIC_TEXT_CLASSES,
} from '~/lib/semantic-colors';
import { cn } from '~/lib/utils';
import {
  RARITY_SURFACE_CLASSES,
  getSnapshotItemRarity,
  getTintedRarityTextClass,
} from '~/lib/weapon-rarity';

import { ArmorModDiffBadge } from './armor-mod-diff-badge';
import { ArmorSetBonusDiffBadge } from './armor-set-bonus-diff-badge';
import {
  ARMOR_MOD_SLOTS,
  type PrimaryTargetComparison,
  extractClassStatMap,
} from './similar-loadouts-utils';
import { SubclassDiffBadge } from './subclass-diff-badge';
import { WeaponTraitDiffBadge } from './weapon-trait-diff-badge';

export interface SimilarLoadoutCandidateDiffBadgesProps {
  item: SimilarSnapshotItem;
  targetComparison: PrimaryTargetComparison;
  similarityV2Enabled?: boolean;
}

export function SimilarLoadoutCandidateDiffBadges({
  item,
  targetComparison,
  similarityV2Enabled = false,
}: SimilarLoadoutCandidateDiffBadgesProps) {
  const {
    exoticArmor: targetExoticArmor,
    powerWeapon: targetPowerWeapon,
    subclass: targetSubclass,
    classStatMap: targetClassStatMap,
    armorSetBonuses: targetArmorSetBonuses,
  } = targetComparison;
  const { snapshot } = item;
  const candidateExotic = getExotic(snapshot.loadout).armor;
  const candidateExoticName = candidateExotic
    ? getGearItemName(candidateExotic)
    : 'No Exotic Armor';
  const targetExoticName = targetExoticArmor
    ? getGearItemName(targetExoticArmor)
    : 'No Exotic Armor';

  const bothLackExoticArmor = !candidateExotic && !targetExoticArmor;
  const isSameExoticNameDiffRoll =
    !item.exoticArmorMatch &&
    !!candidateExotic &&
    !!targetExoticArmor &&
    candidateExoticName === targetExoticName;
  const isSameExoticDiffInstance =
    item.exoticArmorMatch &&
    !!candidateExotic &&
    !!targetExoticArmor &&
    effectiveInstanceId(candidateExotic) !==
      effectiveInstanceId(targetExoticArmor);

  const candidatePower = snapshot.loadout?.[POWER_BUCKET];
  const candidatePowerName = getGearItemName(candidatePower);
  const candidatePowerRarity = getSnapshotItemRarity(candidatePower);
  const candidatePowerRarityClass =
    getTintedRarityTextClass(candidatePowerRarity);
  const targetPowerName = getGearItemName(targetPowerWeapon);
  const isSamePowerNameDiffRoll =
    !item.powerWeaponMatch &&
    !!candidatePower &&
    !!targetPowerWeapon &&
    candidatePowerName === targetPowerName;

  const [showMatchedMobile, setShowMatchedMobile] = useState(false);

  const candClassStatMap = extractClassStatMap(snapshot);
  const statDiffEntries = Object.entries(item.statDiffs ?? {}).filter(
    ([key, val]) => key !== 'Power' && val !== 0,
  );

  const isExoticMatched = Boolean(item.exoticArmorMatch);
  const isKineticMatched = Boolean(
    similarityV2Enabled &&
      item.weaponTraits?.kinetic.available &&
      item.weaponTraits.kinetic.match,
  );
  const isEnergyMatched = Boolean(
    similarityV2Enabled &&
      item.weaponTraits?.energy.available &&
      item.weaponTraits.energy.match,
  );
  const isArmorSetsMatched = Boolean(
    similarityV2Enabled
      ? item.armorSets?.available &&
          item.armorSets.bonusMatch &&
          item.armorSets.pieceMatch
      : item.armorSetBonusMatch,
  );
  const isPowerMatched = Boolean(item.powerWeaponMatch);
  const isSubclassMatched = Boolean(
    similarityV2Enabled &&
      item.subclass?.super.available &&
      item.subclass.super.match &&
      item.subclass.aspects.available &&
      item.subclass.aspects.match &&
      item.subclass.fragments.available &&
      item.subclass.fragments.match,
  );
  const isArmorModsMatched = Boolean(
    similarityV2Enabled &&
      item.armorMods &&
      ARMOR_MOD_SLOTS.every((slot) => {
        const comparison = item.armorMods?.[slot.key];
        return comparison?.available && comparison.match;
      }),
  );

  const matchedBadgeCount = similarityV2Enabled
    ? [
        isExoticMatched,
        isKineticMatched,
        isEnergyMatched,
        isArmorSetsMatched,
        isPowerMatched,
        isSubclassMatched,
        isArmorModsMatched,
      ].filter(Boolean).length
    : 0;

  const mobileMatchClass = (isMatched: boolean) =>
    similarityV2Enabled && isMatched && !showMatchedMobile
      ? 'hidden sm:inline-flex'
      : undefined;

  return (
    <div className="flex flex-wrap items-center gap-2 border-t border-border/50 pt-2.5 text-xs">
      <Tooltip>
        <TooltipTrigger asChild>
          {item.exoticArmorMatch ? (
            <button
              type="button"
              className={cn(
                badgeVariants({ variant: 'secondary' }),
                'group min-h-7 cursor-pointer touch-manipulation gap-1.5 border border-transparent px-2.5 py-1 text-xs font-medium transition-colors hover:border-border hover:bg-secondary/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary sm:min-h-0 sm:gap-1 sm:py-0.5',
                mobileMatchClass(isExoticMatched),
              )}
            >
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 sm:h-3 sm:w-3" />
              <span className="underline decoration-dotted decoration-muted-foreground/60 underline-offset-[3px]">
                {bothLackExoticArmor ? 'No Exotic Armor' : 'Exotic Armor Match'}
              </span>
              {isSameExoticDiffInstance && (
                <span className="text-xs text-muted-foreground sm:text-[10px]">
                  (Different Roll)
                </span>
              )}
              <InfoIcon
                aria-hidden="true"
                className="h-3 w-3 shrink-0 text-muted-foreground opacity-60 transition-opacity group-hover:opacity-100"
              />
            </button>
          ) : (
            <button
              type="button"
              data-diff-kind="exotic"
              className={cn(
                badgeVariants({ variant: 'outline' }),
                'group min-h-7 cursor-pointer touch-manipulation gap-1.5 px-2.5 py-1 text-xs transition-colors hover:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary dark:hover:brightness-110 sm:min-h-0 sm:py-0.5',
                RARITY_SURFACE_CLASSES.exoticBadge,
              )}
            >
              <ShieldIcon className="h-3.5 w-3.5 sm:h-3 sm:w-3" />
              <span className="underline decoration-dotted underline-offset-[3px]">
                Exotic: {candidateExoticName}
              </span>
              {isSameExoticNameDiffRoll && (
                <span className="text-xs opacity-85 sm:text-[10px]">
                  (Different Roll)
                </span>
              )}
              <InfoIcon
                aria-hidden="true"
                className="h-3 w-3 shrink-0 opacity-65 transition-opacity group-hover:opacity-100"
              />
            </button>
          )}
        </TooltipTrigger>
        <TooltipContent className="flex w-[calc(100vw-2rem)] flex-col gap-3 p-3 sm:w-auto sm:max-w-sm">
          <div className="border-b border-border/60 pb-1.5 text-xs font-semibold sm:text-sm">
            {getExoticArmorTooltipHeading({
              bothLackExoticArmor,
              exoticArmorMatch: Boolean(item.exoticArmorMatch),
              isSameExoticDiffInstance,
              isSameExoticNameDiffRoll,
              candidateExoticName,
              targetExoticName,
            })}
          </div>
          <div className="grid grid-cols-1 gap-3">
            <GearItemDetailsSummary
              item={candidateExotic}
              heading="This Loadout's Exotic Armor"
            />
            {(!item.exoticArmorMatch || isSameExoticDiffInstance) && (
              <div className="border-t border-border/50 pt-2">
                <GearItemDetailsSummary
                  item={targetExoticArmor}
                  heading="Primary Target's Exotic Armor"
                />
              </div>
            )}
          </div>
        </TooltipContent>
      </Tooltip>

      {similarityV2Enabled && item.weaponTraits && (
        <>
          <span className={mobileMatchClass(isKineticMatched)}>
            <WeaponTraitDiffBadge
              slotLabel="Kinetic"
              comparison={item.weaponTraits.kinetic}
            />
          </span>
          <span className={mobileMatchClass(isEnergyMatched)}>
            <WeaponTraitDiffBadge
              slotLabel="Energy"
              comparison={item.weaponTraits.energy}
            />
          </span>
        </>
      )}

      <span className={mobileMatchClass(isArmorSetsMatched)}>
        <ArmorSetBonusDiffBadge
          armorSetBonusMatch={item.armorSetBonusMatch}
          candidateBonuses={snapshot.armorSetBonuses}
          targetBonuses={targetArmorSetBonuses}
          armorSets={similarityV2Enabled ? item.armorSets : undefined}
          unavailable={similarityV2Enabled && !item.armorSets}
        />
      </span>

      <Tooltip>
        <TooltipTrigger asChild>
          {item.powerWeaponMatch ? (
            <button
              type="button"
              className={cn(
                badgeVariants({ variant: 'secondary' }),
                'group min-h-7 cursor-pointer touch-manipulation gap-1.5 border border-transparent px-2.5 py-1 text-xs font-medium transition-colors hover:border-border hover:bg-secondary/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary sm:min-h-0 sm:gap-1 sm:py-0.5',
                mobileMatchClass(isPowerMatched),
              )}
            >
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 sm:h-3 sm:w-3" />
              <span className="underline decoration-dotted decoration-muted-foreground/60 underline-offset-[3px]">
                Same Power Weapon
              </span>
              <InfoIcon
                aria-hidden="true"
                className="h-3 w-3 shrink-0 text-muted-foreground opacity-60 transition-opacity group-hover:opacity-100"
              />
            </button>
          ) : (
            <button
              type="button"
              data-diff-kind="power"
              data-rarity={
                candidatePowerRarity !== 'other'
                  ? candidatePowerRarity
                  : undefined
              }
              className={cn(
                badgeVariants({ variant: 'outline' }),
                'group min-h-7 cursor-pointer touch-manipulation gap-1.5 border-slate-400/60 bg-slate-500/10 px-2.5 py-1 text-xs text-foreground transition-colors hover:border-slate-500/80 hover:bg-slate-500/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary dark:border-slate-500/50 dark:bg-slate-500/15 sm:min-h-0 sm:py-0.5',
              )}
            >
              <SwordsIcon className="h-3.5 w-3.5 text-slate-600 dark:text-slate-300 sm:h-3 sm:w-3" />
              <span className="underline decoration-dotted underline-offset-[3px]">
                <span className="text-muted-foreground">Power:</span>{' '}
                <span
                  className={cn('font-semibold', candidatePowerRarityClass)}
                >
                  {candidatePowerName}
                </span>
              </span>
              {isSamePowerNameDiffRoll && (
                <span className="text-xs text-muted-foreground sm:text-[10px]">
                  (Different Roll)
                </span>
              )}
              <InfoIcon
                aria-hidden="true"
                className="h-3 w-3 shrink-0 text-muted-foreground opacity-60 transition-opacity group-hover:opacity-100"
              />
            </button>
          )}
        </TooltipTrigger>
        <TooltipContent className="flex w-[calc(100vw-2rem)] flex-col gap-3 p-3 sm:w-auto sm:max-w-sm">
          <div className="border-b border-border/60 pb-1.5 text-xs font-semibold sm:text-sm">
            {getPowerWeaponTooltipHeading({
              powerWeaponMatch: Boolean(item.powerWeaponMatch),
              isSamePowerNameDiffRoll,
              candidatePowerName,
              targetPowerName,
            })}
          </div>
          <div className="grid grid-cols-1 gap-3">
            <GearItemDetailsSummary
              item={candidatePower}
              heading="This Loadout's Power Weapon"
            />
            {!item.powerWeaponMatch && (
              <div className="border-t border-border/50 pt-2">
                <GearItemDetailsSummary
                  item={targetPowerWeapon}
                  heading="Primary Target's Power Weapon"
                />
              </div>
            )}
          </div>
        </TooltipContent>
      </Tooltip>

      <span className={mobileMatchClass(isSubclassMatched)}>
        <SubclassDiffBadge
          candidate={snapshot.loadout?.[SUBCLASS_BUCKET]}
          target={targetSubclass}
          comparison={similarityV2Enabled ? item.subclass : undefined}
        />
      </span>

      {similarityV2Enabled && (
        <span className={mobileMatchClass(isArmorModsMatched)}>
          <ArmorModDiffBadge armorMods={item.armorMods} />
        </span>
      )}

      {statDiffEntries.length > 0 ? (
        statDiffEntries.map(([statName, delta]) => {
          const targetVal = targetClassStatMap[statName];
          const candVal =
            candClassStatMap[statName] ??
            (targetVal !== undefined ? targetVal + delta : undefined);

          return (
            <Tooltip key={statName}>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  data-delta-sign={delta > 0 ? 'positive' : 'negative'}
                  className={cn(
                    badgeVariants({ variant: 'outline' }),
                    'group min-h-7 cursor-pointer touch-manipulation gap-1 px-2.5 py-1 text-xs tabular-nums transition-colors hover:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary dark:hover:brightness-110 sm:min-h-0 sm:py-0.5',
                    delta > 0
                      ? SEMANTIC_BADGE_CLASSES.positive
                      : SEMANTIC_BADGE_CLASSES.negative,
                  )}
                >
                  <span className="underline decoration-dotted underline-offset-[3px]">
                    {statName} {delta > 0 ? `+${delta}` : delta}
                  </span>
                  <InfoIcon
                    aria-hidden="true"
                    className="h-3 w-3 shrink-0 opacity-60 transition-opacity group-hover:opacity-100"
                  />
                </button>
              </TooltipTrigger>
              <TooltipContent className="flex flex-col gap-1 p-3 text-xs sm:text-sm">
                <span className="font-bold">
                  {statName} Class Stat Difference
                </span>
                {targetVal !== undefined && candVal !== undefined && (
                  <div className="flex items-center justify-between gap-4 text-muted-foreground">
                    <span>Primary: {targetVal}</span>
                    <span>This Loadout: {candVal}</span>
                  </div>
                )}
                <span
                  className={cn(
                    'font-semibold',
                    delta > 0
                      ? SEMANTIC_TEXT_CLASSES.positive
                      : SEMANTIC_TEXT_CLASSES.negative,
                  )}
                >
                  {delta > 0
                    ? `+${delta} higher than Primary Target`
                    : `${delta} lower than Primary Target`}
                </span>
              </TooltipContent>
            </Tooltip>
          );
        })
      ) : (
        <span
          className={cn(
            'text-xs text-muted-foreground sm:text-sm',
            similarityV2Enabled && 'hidden sm:inline',
          )}
        >
          No Stat Changes
        </span>
      )}

      {similarityV2Enabled && matchedBadgeCount > 0 && (
        <button
          type="button"
          aria-expanded={showMatchedMobile}
          onClick={() => setShowMatchedMobile((prev) => !prev)}
          className="inline-flex min-h-7 cursor-pointer touch-manipulation items-center gap-1 rounded-full border border-border/70 bg-muted/30 px-2.5 py-0.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground sm:hidden"
        >
          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
          <span>
            {showMatchedMobile
              ? 'Hide matched'
              : `${matchedBadgeCount} matched`}
          </span>
          <ChevronDown
            aria-hidden="true"
            className={cn(
              'h-3 w-3 transition-transform',
              showMatchedMobile && 'rotate-180',
            )}
          />
        </button>
      )}
    </div>
  );
}

function getExoticArmorTooltipHeading({
  bothLackExoticArmor,
  exoticArmorMatch,
  isSameExoticDiffInstance,
  isSameExoticNameDiffRoll,
  candidateExoticName,
  targetExoticName,
}: {
  bothLackExoticArmor: boolean;
  exoticArmorMatch: boolean;
  isSameExoticDiffInstance: boolean;
  isSameExoticNameDiffRoll: boolean;
  candidateExoticName: string;
  targetExoticName: string;
}): string {
  if (bothLackExoticArmor) {
    return 'Neither loadout has Exotic Armor equipped';
  }
  if (exoticArmorMatch) {
    return isSameExoticDiffInstance
      ? `Same Exotic Armor (${candidateExoticName}), different armor roll`
      : `Same Exotic Armor as Primary (${candidateExoticName})`;
  }
  if (isSameExoticNameDiffRoll) {
    return `Different version / stat roll of ${candidateExoticName}`;
  }
  return `Different Exotic Armor than Primary (${targetExoticName})`;
}

function getPowerWeaponTooltipHeading({
  powerWeaponMatch,
  isSamePowerNameDiffRoll,
  candidatePowerName,
  targetPowerName,
}: {
  powerWeaponMatch: boolean;
  isSamePowerNameDiffRoll: boolean;
  candidatePowerName: string;
  targetPowerName: string;
}): string {
  if (powerWeaponMatch) {
    return `Same Power Weapon as Primary (${candidatePowerName})`;
  }
  if (isSamePowerNameDiffRoll) {
    return `Different roll of ${candidatePowerName}`;
  }
  return `Different Power Weapon than Primary (${targetPowerName})`;
}

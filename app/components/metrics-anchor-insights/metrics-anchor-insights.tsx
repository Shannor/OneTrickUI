import { TooltipProvider } from '~/components/ui/tooltip';
import type {
  AnchorWeaponSlot,
  MapFitPivotSuggestion,
  MetricsAnchorGearInsights,
} from '~/lib/metrics-gear-insights';
import type { WeaponRollComparisonEvaluation } from '~/lib/metrics-perk-insights';

import {
  type AnchorInsightEmptyReason,
  AnchorInsightsEmptyNotice,
} from './anchor-insights-empty-notice';
import { CompanionPairingCard } from './companion-pairing-card';
import { ExoticPairingCard } from './exotic-pairing-card';
import { getInsightGridClassName } from './insight-formatters';
import { MapFitCard } from './map-fit-card';
import { RollComparisonCard } from './roll-comparison-card';
import { formatRollComparisonGap } from './roll-formatters';

export interface MetricsAnchorInsightsProps {
  insights?: MetricsAnchorGearInsights;
  rollComparison?: WeaponRollComparisonEvaluation;
  selectedRollKey?: string;
  loadoutBasePath?: string;
  onSelectPartner?: (slot: AnchorWeaponSlot, itemHash: string) => void;
  onSelectExoticArmor?: (itemHash: string) => void;
  onApplyMapPivot?: (pivot: MapFitPivotSuggestion) => void;
  onSelectRoll?: (rollKey: string) => void;
  onExpandTimeWindow?: () => void;
  onExpandGameMode?: () => void;
}

export function MetricsAnchorInsights({
  insights,
  rollComparison,
  selectedRollKey,
  loadoutBasePath,
  onSelectPartner,
  onSelectExoticArmor,
  onApplyMapPivot,
  onSelectRoll,
  onExpandTimeWindow,
  onExpandGameMode,
}: MetricsAnchorInsightsProps) {
  const readyRollInsight =
    rollComparison?.status === 'ready' ? rollComparison.insight : undefined;

  if (!insights && !readyRollInsight) {
    return null;
  }

  const cardCount =
    Number(Boolean(insights?.companionPairing)) +
    Number(Boolean(insights?.exoticPairing)) +
    Number(Boolean(insights?.mapFit)) +
    Number(Boolean(readyRollInsight));

  if (cardCount === 0 && insights) {
    const unmetReasons: AnchorInsightEmptyReason[] = [...insights.unmetReasons];
    if (rollComparison?.status === 'insufficient_sample') {
      unmetReasons.push(formatRollComparisonGap(rollComparison.gap));
    }

    return (
      <AnchorInsightsEmptyNotice
        anchorLabel={insights.anchorLabel}
        matchCount={insights.matchCount}
        unmetReasons={unmetReasons}
        onExpandTimeWindow={onExpandTimeWindow}
        onExpandGameMode={onExpandGameMode}
      />
    );
  }

  return (
    <TooltipProvider delayDuration={150}>
      <section
        aria-label="Anchor gear insights"
        className={getInsightGridClassName(cardCount)}
      >
        {readyRollInsight && (
          <RollComparisonCard
            insight={readyRollInsight}
            selectedRollKey={selectedRollKey}
            onSelectRoll={onSelectRoll}
          />
        )}
        {insights?.companionPairing && (
          <CompanionPairingCard
            insight={insights.companionPairing}
            onSelectPartner={onSelectPartner}
          />
        )}
        {insights?.exoticPairing && (
          <ExoticPairingCard
            insight={insights.exoticPairing}
            onSelectExoticArmor={onSelectExoticArmor}
          />
        )}
        {insights?.mapFit && (
          <MapFitCard
            insight={insights.mapFit}
            loadoutBasePath={loadoutBasePath}
            onApplyPivot={onApplyMapPivot}
          />
        )}
      </section>
    </TooltipProvider>
  );
}

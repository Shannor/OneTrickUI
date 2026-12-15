import { TooltipProvider } from '~/components/ui/tooltip';
import type {
  AnchorWeaponSlot,
  MapFitPivotSuggestion,
  MetricsAnchorGearInsights,
} from '~/lib/metrics-gear-insights';

import { AnchorInsightsEmptyNotice } from './anchor-insights-empty-notice';
import { CompanionPairingCard } from './companion-pairing-card';
import { ExoticPairingCard } from './exotic-pairing-card';
import { getInsightGridClassName } from './insight-formatters';
import { MapFitCard } from './map-fit-card';

export interface MetricsAnchorInsightsProps {
  insights?: MetricsAnchorGearInsights;
  loadoutBasePath?: string;
  onSelectPartner?: (slot: AnchorWeaponSlot, itemHash: string) => void;
  onSelectExoticArmor?: (itemHash: string) => void;
  onApplyMapPivot?: (pivot: MapFitPivotSuggestion) => void;
  onExpandTimeWindow?: () => void;
  onExpandGameMode?: () => void;
}

export function MetricsAnchorInsights({
  insights,
  loadoutBasePath,
  onSelectPartner,
  onSelectExoticArmor,
  onApplyMapPivot,
  onExpandTimeWindow,
  onExpandGameMode,
}: MetricsAnchorInsightsProps) {
  if (!insights) {
    return null;
  }

  const cardCount =
    Number(Boolean(insights.companionPairing)) +
    Number(Boolean(insights.exoticPairing)) +
    Number(Boolean(insights.mapFit));

  if (cardCount === 0) {
    return (
      <AnchorInsightsEmptyNotice
        anchorLabel={insights.anchorLabel}
        matchCount={insights.matchCount}
        unmetReasons={insights.unmetReasons}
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
        {insights.companionPairing && (
          <CompanionPairingCard
            insight={insights.companionPairing}
            onSelectPartner={onSelectPartner}
          />
        )}
        {insights.exoticPairing && (
          <ExoticPairingCard
            insight={insights.exoticPairing}
            onSelectExoticArmor={onSelectExoticArmor}
          />
        )}
        {insights.mapFit && (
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

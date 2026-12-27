import type { ReactNode } from 'react';
import { TooltipProvider } from '~/components/ui/tooltip';
import type { LoadoutPreviewTarget } from '~/lib/loadout-preview';
import {
  type AnchorWeaponSlot,
  DEFAULT_THRESHOLDS,
  type MapFitPivotSuggestion,
  type WeaponRollComparisonEvaluation,
} from '~/lib/recommendations';

import {
  type AnchorInsightEmptyReason,
  AnchorInsightsEmptyNotice,
} from './anchor-insights-empty-notice';
import { CompanionPairingCard } from './companion-pairing-card';
import { ExoticPairingCard } from './exotic-pairing-card';
import { FramePairingCard } from './frame-pairing-card';
import {
  type MetricsAnchorGearInsights,
  getInsightGridClassName,
} from './insight-formatters';
import { MapFitCard } from './map-fit-card';
import { RollComparisonCard } from './roll-comparison-card';
import { formatRollComparisonGap } from './roll-formatters';

const MIN_FRAME_MAP_MATCHES = DEFAULT_THRESHOLDS.minMapFitGearGames;
const MIN_FRAME_PAIRING_CANDIDATES =
  DEFAULT_THRESHOLDS.minFramePairingCandidates;
const MIN_FRAME_PAIRING_MATCHES = DEFAULT_THRESHOLDS.minFramePairingGames;
const MIN_OTHER_FRAME_MAP_MATCHES =
  DEFAULT_THRESHOLDS.minMapFitBaselineOtherGames;

export interface MetricsAnchorInsightsProps {
  insights?: MetricsAnchorGearInsights;
  frameComparisonControl?: ReactNode;
  showFramePairings?: boolean;
  rollComparison?: WeaponRollComparisonEvaluation;
  selectedRollKey?: string;
  loadoutBasePath?: string;
  onSelectPartner?: (slot: AnchorWeaponSlot, itemHash: string) => void;
  onSelectExoticArmor?: (itemHash: string) => void;
  onApplyMapPivot?: (pivot: MapFitPivotSuggestion) => void;
  onPreviewLoadout?: (target: LoadoutPreviewTarget) => void;
  onSelectRoll?: (rollKey: string) => void;
  onExpandTimeWindow?: () => void;
  onExpandGameMode?: () => void;
}

export function MetricsAnchorInsights({
  insights,
  frameComparisonControl,
  showFramePairings = true,
  rollComparison,
  selectedRollKey,
  loadoutBasePath,
  onSelectPartner,
  onSelectExoticArmor,
  onApplyMapPivot,
  onPreviewLoadout,
  onSelectRoll,
  onExpandTimeWindow,
  onExpandGameMode,
}: MetricsAnchorInsightsProps) {
  const readyRollInsight =
    rollComparison?.status === 'ready' ? rollComparison.insight : undefined;

  if (!insights && !readyRollInsight) {
    return null;
  }

  const archetype = insights?.archetype;
  const framePairings = showFramePairings ? archetype?.pairings : undefined;
  const hasFramePairings =
    framePairings !== undefined && framePairings.length > 0;
  const frameGaps: AnchorInsightEmptyReason[] = [];
  if (framePairings?.length === 0) {
    frameGaps.push({
      kind: 'framePairings',
      label: 'Archetype Pairings',
      detail: `Needs ${MIN_FRAME_PAIRING_CANDIDATES}+ companion frames with ${MIN_FRAME_PAIRING_MATCHES}+ matches each.`,
    });
  }
  if (archetype && archetype.maps.length === 0) {
    frameGaps.push({
      kind: 'frameMapFit',
      label: 'Archetype Map Fit',
      detail: archetype.eligibleMaps
        ? 'The selected frame kept pace with or outperformed other frames on eligible maps.'
        : `Needs ${MIN_FRAME_MAP_MATCHES}+ matches with the selected frame and ${MIN_OTHER_FRAME_MAP_MATCHES}+ with other frames on the same map.`,
    });
  }

  const cardCount =
    Number(hasFramePairings) +
    Number(Boolean(insights?.companionPairing)) +
    Number(Boolean(insights?.exoticPairing)) +
    Number(Boolean(insights?.mapFit)) +
    Number(Boolean(readyRollInsight));

  if (cardCount === 0 && insights) {
    const unmetReasons: AnchorInsightEmptyReason[] = [
      ...frameGaps,
      ...insights.unmetReasons,
    ];
    if (rollComparison?.status === 'insufficient_sample') {
      unmetReasons.push(formatRollComparisonGap(rollComparison.gap));
    }

    return (
      <section aria-label="Anchor gear insights" className="space-y-3">
        {frameComparisonControl}
        <AnchorInsightsEmptyNotice
          anchorLabel={insights.anchorLabel}
          matchCount={insights.matchCount}
          unmetReasons={unmetReasons}
          onExpandTimeWindow={onExpandTimeWindow}
          onExpandGameMode={onExpandGameMode}
        />
      </section>
    );
  }

  return (
    <TooltipProvider delayDuration={150}>
      <section aria-label="Anchor gear insights" className="space-y-3">
        {frameComparisonControl}
        <div className={getInsightGridClassName(cardCount)}>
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
          {insights && hasFramePairings && (
            <FramePairingCard
              anchorLabel={insights.anchorLabel}
              pairings={framePairings}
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
              compareFrames={Boolean(archetype)}
              loadoutBasePath={loadoutBasePath}
              onApplyPivot={onApplyMapPivot}
              onPreviewLoadout={onPreviewLoadout}
            />
          )}
          {frameGaps.length > 0 && (
            <ul className="col-span-full space-y-1 text-xs text-muted-foreground">
              {frameGaps.map(({ kind, label, detail }) => (
                <li key={kind}>
                  <span className="font-semibold">{label}</span> · {detail}
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </TooltipProvider>
  );
}

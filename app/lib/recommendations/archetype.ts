import {
  getFrameFiltersFromScope,
  getWeaponsInFrameScope,
} from './attribution';
import { selectScopedMatches } from './context';
import {
  type MapFitIssue,
  type MapFitPivotSuggestion,
  isMapUnderperforming,
  qualifiesAsMapPivot,
} from './map-fit';
import {
  addMatchToAccumulator,
  compareByKdThenWinPct,
  compareByWinPctThenKd,
  createAccumulator,
  roundTwoDecimals,
  summarizeAccumulator,
} from './stats';
import {
  type AttributedIntrinsicFrame,
  type AttributedWeapon,
  type EvaluationContext,
  type GearScope,
  type IndexedMatch,
  type PerformanceAccumulator,
  RECOMMENDATION_WEAPON_SLOTS,
  type RecommendationWeaponSlot,
} from './types';

export type ArchetypeFrameKey =
  'kineticFrame' | 'energyFrame' | 'powerFrame' | 'intrinsicFrame';

export interface FramePairing extends AttributedIntrinsicFrame {
  readonly games: number;
  readonly winPct: number;
  readonly kd: number;
}

export interface FramePairingGroup {
  readonly slot: RecommendationWeaponSlot;
  readonly frames: readonly FramePairing[];
}

export interface ArchetypeInsights {
  readonly pairings: readonly FramePairingGroup[];
  readonly maps: readonly MapFitIssue[];
  readonly eligibleMaps: number;
}

const MAX_FRAME_PAIRINGS_PER_SLOT = 4;

interface FrameSample {
  frame: AttributedIntrinsicFrame;
  acc: PerformanceAccumulator;
}

interface FrameMapSample {
  selected: PerformanceAccumulator;
  others: PerformanceAccumulator;
  byFrame: Map<string, FrameSample>;
}

function recordFrameSample(
  groups: Map<string, FrameSample>,
  frame: AttributedIntrinsicFrame,
  match: IndexedMatch,
): void {
  const existing = groups.get(frame.hash);
  if (existing) {
    addMatchToAccumulator(existing.acc, match);
    return;
  }
  const acc = createAccumulator();
  addMatchToAccumulator(acc, match);
  groups.set(frame.hash, { frame, acc });
}

function getObservedFrames(
  weapons: readonly AttributedWeapon[],
): Map<string, AttributedIntrinsicFrame> {
  const frames = new Map<string, AttributedIntrinsicFrame>();
  for (const { intrinsicFrame } of weapons) {
    if (intrinsicFrame) {
      frames.set(intrinsicFrame.hash, intrinsicFrame);
    }
  }
  return frames;
}

function resolveFrameKey(slot?: RecommendationWeaponSlot): ArchetypeFrameKey {
  if (slot === 'kinetic') return 'kineticFrame';
  if (slot === 'energy') return 'energyFrame';
  if (slot === 'power') return 'powerFrame';
  return 'intrinsicFrame';
}

function evaluateFrameMaps(
  ctx: EvaluationContext,
  samples: Map<string, FrameMapSample>,
  slot?: RecommendationWeaponSlot,
): { maps: MapFitIssue[]; eligibleMaps: number } {
  const {
    minMapFitGearGames,
    minMapFitBaselineOtherGames,
    maxMapFitInsights,
    mapUnderperformKdDelta,
    mapUnderperformWinPctDelta,
    pivotKdTolerance,
    pivotWinPctTolerance,
  } = ctx.thresholds;

  const maps: MapFitIssue[] = [];
  let eligibleMaps = 0;

  for (const [location, { selected, others, byFrame }] of samples) {
    if (
      selected.games < minMapFitGearGames ||
      others.games < minMapFitBaselineOtherGames
    ) {
      continue;
    }
    eligibleMaps += 1;

    const gear = summarizeAccumulator(selected);
    const baseline = summarizeAccumulator(others);
    const kdDelta = roundTwoDecimals(gear.kd - baseline.kd);
    const winPctDelta = gear.winPct - baseline.winPct;
    if (
      !isMapUnderperforming(
        kdDelta,
        winPctDelta,
        {
          mapUnderperformKdDelta,
          mapUnderperformWinPctDelta,
        },
        gear.losses === 0,
      )
    ) {
      continue;
    }

    const pivots: MapFitPivotSuggestion[] = [];
    for (const { frame, acc } of byFrame.values()) {
      if (acc.games < minMapFitBaselineOtherGames) {
        continue;
      }
      const summary = summarizeAccumulator(acc);
      if (
        qualifiesAsMapPivot(summary, gear, {
          pivotKdTolerance,
          pivotWinPctTolerance,
        })
      ) {
        pivots.push({
          kind: 'intrinsicFrame',
          id: frame.hash,
          name: frame.name,
          icon: frame.icon,
          slot,
          games: summary.games,
          kd: summary.kd,
          winPct: summary.winPct,
        });
      }
    }
    pivots.sort(compareByKdThenWinPct);

    maps.push({
      location,
      gearGames: gear.games,
      gearWins: gear.wins,
      gearLosses: gear.losses,
      gearWinPct: gear.winPct,
      gearKd: gear.kd,
      baselineGames: baseline.games,
      baselineWinPct: baseline.winPct,
      baselineKd: baseline.kd,
      kdDelta,
      winPctDelta,
      pivot: pivots[0],
    });
  }

  maps.sort((a, b) => {
    if (a.kdDelta !== b.kdDelta) return a.kdDelta - b.kdDelta;
    if (a.winPctDelta !== b.winPctDelta) return a.winPctDelta - b.winPctDelta;
    if (b.gearGames !== a.gearGames) return b.gearGames - a.gearGames;
    return a.location.localeCompare(b.location);
  });

  return { maps: maps.slice(0, maxMapFitInsights), eligibleMaps };
}

export function evaluateArchetype(
  ctx: EvaluationContext,
  scope: GearScope,
  frameKey?: ArchetypeFrameKey,
): ArchetypeInsights | undefined {
  const frameFilters = getFrameFiltersFromScope(scope);
  if (frameFilters.length === 0) {
    return undefined;
  }

  const selectedFrame =
    frameFilters.find((item) => resolveFrameKey(item.slot) === frameKey) ??
    frameFilters[0];
  const selectedKey = resolveFrameKey(selectedFrame.slot);
  const withoutFrame: GearScope = { ...scope, [selectedKey]: undefined };

  const matches = selectScopedMatches(ctx, withoutFrame);
  const partners: Record<RecommendationWeaponSlot, Map<string, FrameSample>> = {
    kinetic: new Map(),
    energy: new Map(),
    power: new Map(),
  };
  const maps = new Map<string, FrameMapSample>();

  for (const match of matches) {
    const equipped = match.equippedWeapons ?? [];
    const inScope = getWeaponsInFrameScope(
      equipped,
      withoutFrame,
      selectedFrame.slot,
    );
    const anchors = inScope.filter(
      (item) => item.intrinsicFrame?.hash === selectedFrame.hash,
    );

    if (anchors.length > 0) {
      for (const item of equipped) {
        if (item.slot && item.intrinsicFrame && !anchors.includes(item)) {
          recordFrameSample(partners[item.slot], item.intrinsicFrame, match);
        }
      }
    }

    if (!match.location) {
      continue;
    }
    const frames = getObservedFrames(inScope);
    if (frames.size === 0) {
      continue;
    }
    let mapSample = maps.get(match.location);
    if (!mapSample) {
      mapSample = {
        selected: createAccumulator(),
        others: createAccumulator(),
        byFrame: new Map(),
      };
      maps.set(match.location, mapSample);
    }
    if (anchors.length > 0) {
      addMatchToAccumulator(mapSample.selected, match);
    } else {
      addMatchToAccumulator(mapSample.others, match);
    }
    for (const alternative of frames.values()) {
      if (alternative.hash !== selectedFrame.hash) {
        recordFrameSample(mapSample.byFrame, alternative, match);
      }
    }
  }

  const { minFramePairingGames, minFramePairingCandidates } = ctx.thresholds;
  const pairings = RECOMMENDATION_WEAPON_SLOTS.flatMap((slot) => {
    const frames = [...partners[slot].values()]
      .filter(({ acc }) => acc.games >= minFramePairingGames)
      .map(({ frame, acc }) => {
        const summary = summarizeAccumulator(acc);
        return {
          ...frame,
          games: summary.games,
          winPct: summary.winPct,
          kd: summary.kd,
        };
      })
      .sort(compareByWinPctThenKd)
      .slice(0, MAX_FRAME_PAIRINGS_PER_SLOT);
    return frames.length > 0 ? [{ slot, frames }] : [];
  });

  const frameCount = pairings.reduce(
    (count, { frames }) => count + frames.length,
    0,
  );

  return {
    pairings: frameCount >= minFramePairingCandidates ? pairings : [],
    ...evaluateFrameMaps(ctx, maps, selectedFrame.slot),
  };
}

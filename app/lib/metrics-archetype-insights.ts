import type {
  TelemetryMatch,
  TelemetrySnapshotSummary,
  TelemetryWeaponSummary,
} from '~/api';
import {
  GEAR_WEAPON_SLOTS,
  type GearFilterSelection,
  type GearFrameFilter,
  type GearWeaponSlot,
  getGearFrameFilters,
} from '~/lib/gear-filters';
import { summarizeMatchSamples } from '~/lib/metrics';
import {
  type ResolvedIntrinsicFrame,
  type ResolvedWeaponSlot,
  filterTelemetryMatchesByGear,
  getWeaponsInFrameScope,
  resolveEquippedMatchWeapons,
} from '~/lib/metrics-gear-filters';
import type {
  MapFitIssue,
  MapFitPivotSuggestion,
} from '~/lib/metrics-gear-insights';

export const MIN_FRAME_PAIRING_MATCHES = 5;
export const MIN_FRAME_PAIRING_CANDIDATES = 2;
export const MIN_FRAME_MAP_MATCHES = 3;
export const MIN_OTHER_FRAME_MAP_MATCHES = 2;

const MAX_FRAME_PAIRINGS_PER_SLOT = 4;
const MAX_FRAME_MAPS = 3;
const MAP_KD_DELTA = 0.2;
const MAP_WIN_PCT_DELTA = 15;

interface FrameSample {
  frame: ResolvedIntrinsicFrame;
  matches: TelemetryMatch[];
}

export interface FramePairing extends ResolvedIntrinsicFrame {
  games: number;
  winPct: number;
  kd: number;
}

export interface FramePairingGroup {
  slot: GearWeaponSlot;
  frames: FramePairing[];
}

export interface MetricsArchetypeInsights {
  pairings: FramePairingGroup[];
  maps: MapFitIssue[];
  eligibleMaps: number;
}

interface DeriveMetricsArchetypeInsightsParams {
  baselineMatches: readonly TelemetryMatch[];
  snapshots: Record<string, TelemetrySnapshotSummary>;
  weapons: Record<string, TelemetryWeaponSummary>;
  filters: GearFilterSelection;
  frame?: GearFrameFilter;
}

function recordFrameSample(
  groups: Map<string, FrameSample>,
  frame: ResolvedIntrinsicFrame,
  match: TelemetryMatch,
): void {
  const existing = groups.get(frame.hash);
  if (existing) {
    existing.matches.push(match);
  } else {
    groups.set(frame.hash, { frame, matches: [match] });
  }
}

function getObservedFrames(weapons: readonly ResolvedWeaponSlot[]) {
  const frames = new Map<string, ResolvedIntrinsicFrame>();
  for (const { intrinsicFrame } of weapons) {
    if (intrinsicFrame) {
      frames.set(intrinsicFrame.hash, intrinsicFrame);
    }
  }
  return frames;
}

interface FrameMapSample {
  selected: TelemetryMatch[];
  others: TelemetryMatch[];
  byFrame: Map<string, FrameSample>;
}

function compareFrameResults(
  a: { games: number; winPct: number; kd: number; name: string },
  b: { games: number; winPct: number; kd: number; name: string },
): number {
  return (
    b.winPct - a.winPct ||
    b.kd - a.kd ||
    b.games - a.games ||
    a.name.localeCompare(b.name)
  );
}

function evaluateFrameMaps(
  samples: Map<string, FrameMapSample>,
  slot: GearFrameFilter['slot'],
): {
  maps: MapFitIssue[];
  eligibleMaps: number;
} {
  const maps: MapFitIssue[] = [];
  let eligibleMaps = 0;

  for (const [location, { selected, others, byFrame }] of samples) {
    if (
      selected.length < MIN_FRAME_MAP_MATCHES ||
      others.length < MIN_OTHER_FRAME_MAP_MATCHES
    ) {
      continue;
    }
    eligibleMaps += 1;
    const gear = summarizeMatchSamples(selected);
    const baseline = summarizeMatchSamples(others);
    const kdDelta = Number((gear.kd - baseline.kd).toFixed(2));
    const winPctDelta = gear.winPct - baseline.winPct;
    if (kdDelta > -MAP_KD_DELTA && winPctDelta > -MAP_WIN_PCT_DELTA) {
      continue;
    }

    const pivots: MapFitPivotSuggestion[] = [];
    for (const { frame, matches } of byFrame.values()) {
      if (matches.length < MIN_OTHER_FRAME_MAP_MATCHES) {
        continue;
      }
      const { games, kd, winPct } = summarizeMatchSamples(matches);
      if (kd > gear.kd || (winPct > gear.winPct && kd >= gear.kd - 0.1)) {
        pivots.push({
          kind: 'intrinsicFrame',
          id: frame.hash,
          name: frame.name,
          icon: frame.icon,
          slot,
          games,
          kd,
          winPct,
        });
      }
    }
    pivots.sort((a, b) => b.kd - a.kd || compareFrameResults(a, b));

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

  maps.sort(
    (a, b) =>
      a.kdDelta - b.kdDelta ||
      a.winPctDelta - b.winPctDelta ||
      b.gearGames - a.gearGames ||
      a.location.localeCompare(b.location),
  );
  return { maps: maps.slice(0, MAX_FRAME_MAPS), eligibleMaps };
}

export function deriveMetricsArchetypeInsights({
  baselineMatches,
  snapshots,
  weapons,
  filters,
  frame = getGearFrameFilters(filters)[0],
}: DeriveMetricsArchetypeInsightsParams): MetricsArchetypeInsights | undefined {
  if (!frame) {
    return undefined;
  }

  const withoutFrame = { ...filters, [frame.key]: '' };
  const matches = filterTelemetryMatchesByGear(
    baselineMatches,
    snapshots,
    weapons,
    withoutFrame,
  );
  const partners = {
    kinetic: new Map<string, FrameSample>(),
    energy: new Map<string, FrameSample>(),
    power: new Map<string, FrameSample>(),
  };
  const maps = new Map<string, FrameMapSample>();

  for (const match of matches) {
    const equipped =
      resolveEquippedMatchWeapons(match, snapshots, weapons) ?? [];
    const inScope = getWeaponsInFrameScope(equipped, withoutFrame, frame.slot);
    const anchors = inScope.filter(
      (item) => item.intrinsicFrame?.hash === frame.hash,
    );
    if (anchors.length > 0) {
      for (const item of equipped) {
        const { intrinsicFrame, slot } = item;
        if (slot && intrinsicFrame && !anchors.includes(item)) {
          recordFrameSample(partners[slot], intrinsicFrame, match);
        }
      }
    }

    const location = match.location?.trim();
    if (!location) {
      continue;
    }
    const frames = getObservedFrames(inScope);
    if (frames.size === 0) {
      continue;
    }
    const map = maps.get(location) ?? {
      selected: [],
      others: [],
      byFrame: new Map<string, FrameSample>(),
    };
    maps.set(location, map);
    if (anchors.length > 0) {
      map.selected.push(match);
    } else {
      map.others.push(match);
    }
    for (const alternative of frames.values()) {
      if (alternative.hash !== frame.hash) {
        recordFrameSample(map.byFrame, alternative, match);
      }
    }
  }

  const pairings = GEAR_WEAPON_SLOTS.flatMap((slot) => {
    const frames = [...partners[slot].values()]
      .filter(({ matches }) => matches.length >= MIN_FRAME_PAIRING_MATCHES)
      .map(({ frame, matches }) => {
        const { games, winPct, kd } = summarizeMatchSamples(matches);
        return { ...frame, games, winPct, kd };
      })
      .sort(compareFrameResults)
      .slice(0, MAX_FRAME_PAIRINGS_PER_SLOT);
    return frames.length > 0 ? [{ slot, frames }] : [];
  });
  const frameCount = pairings.reduce(
    (count, { frames }) => count + frames.length,
    0,
  );

  return {
    pairings: frameCount >= MIN_FRAME_PAIRING_CANDIDATES ? pairings : [],
    ...evaluateFrameMaps(maps, frame.slot),
  };
}

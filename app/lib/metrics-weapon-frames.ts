import type {
  TelemetryMatch,
  TelemetrySnapshotSummary,
  TelemetryWeaponSummary,
} from '~/api';
import type { GearWeaponSlot } from '~/lib/gear-filters';
import { summarizeMatchSamples } from '~/lib/metrics';
import {
  type ResolvedWeaponSlot,
  resolveEquippedMatchWeapons,
} from '~/lib/metrics-gear-filters';
import { DEFAULT_THRESHOLDS } from '~/lib/recommendations';

const MIN_FRAME_PAIRING_MATCHES = DEFAULT_THRESHOLDS.minFramePairingGames;

export interface WeaponFramePerformance {
  games: number;
  wins: number;
  kd: number;
}

export interface WeaponFrameGun extends WeaponFramePerformance {
  itemHash: string;
  name: string;
  slot: GearWeaponSlot;
  icon?: string;
  tierType?: number;
}

export interface WeaponFrameBreakdown extends WeaponFramePerformance {
  name: string;
  icon?: string;
  guns: WeaponFrameGun[];
  pairings: WeaponFrameGun[];
}

export interface WeaponTypeBreakdown extends WeaponFramePerformance {
  name: string;
  frameGames: number;
  frames: WeaponFrameBreakdown[];
}

type MatchSamples = Map<string, TelemetryMatch>;
type EquippedWeapon = ResolvedWeaponSlot & { slot: GearWeaponSlot };

interface GunSample {
  weapon: EquippedWeapon;
  matches: MatchSamples;
  variantCounts: Map<string, number>;
}

interface FrameSample {
  name: string;
  icon?: string;
  matches: MatchSamples;
  guns: Map<string, GunSample>;
  pairings: Map<string, GunSample>;
}

interface WeaponTypeSample {
  matches: MatchSamples;
  frameMatches: Set<string>;
  frames: Map<string, FrameSample>;
}

function recordGun(
  guns: Map<string, GunSample>,
  weapon: EquippedWeapon,
  match: TelemetryMatch,
) {
  // Group variants of the same named weapon in the same slot.
  const key = `${weapon.slot}:${weapon.name.toLowerCase()}`;
  let sample = guns.get(key);
  if (!sample) {
    sample = { weapon, matches: new Map(), variantCounts: new Map() };
    guns.set(key, sample);
  }
  sample.matches.set(match.activityId, match);
  if (weapon.itemHash) {
    const nextCount = (sample.variantCounts.get(weapon.itemHash) ?? 0) + 1;
    sample.variantCounts.set(weapon.itemHash, nextCount);
    const currentHash = sample.weapon.itemHash;
    const currentCount = currentHash
      ? (sample.variantCounts.get(currentHash) ?? 0)
      : 0;
    if (nextCount > currentCount) {
      sample.weapon = weapon;
    }
  }
}

function summarize(samples: MatchSamples): WeaponFramePerformance {
  const { games, wins, kd } = summarizeMatchSamples([...samples.values()]);
  return { games, wins, kd };
}

function summarizeWeapons(guns: Map<string, GunSample>, minMatches = 1) {
  return [...guns.values()]
    .filter(({ matches }) => matches.size >= minMatches)
    .map(({ weapon: { itemHash, name, slot, icon, tierType }, matches }) => ({
      itemHash,
      name,
      slot,
      icon,
      tierType,
      ...summarize(matches),
    }));
}

function compareByGames(a: WeaponFrameGun | WeaponFrameBreakdown, b: typeof a) {
  return b.games - a.games || a.name.localeCompare(b.name);
}

function comparePairings(a: WeaponFrameGun, b: WeaponFrameGun) {
  return (
    b.wins / b.games - a.wins / a.games || b.kd - a.kd || compareByGames(a, b)
  );
}

export function deriveWeaponTypeFrames(
  matches: readonly TelemetryMatch[],
  snapshots: Record<string, TelemetrySnapshotSummary>,
  weapons: Record<string, TelemetryWeaponSummary>,
): WeaponTypeBreakdown[] {
  const types = new Map<string, WeaponTypeSample>();

  for (const match of matches) {
    const equipped = (
      resolveEquippedMatchWeapons(match, snapshots, weapons) ?? []
    ).filter((weapon): weapon is EquippedWeapon => weapon.slot !== undefined);
    const anchorsByFrame = new Map<FrameSample, EquippedWeapon[]>();

    for (const weapon of equipped) {
      const { itemTypeDisplayName: typeName, intrinsicFrame } = weapon;
      if (!typeName) continue;
      let type = types.get(typeName);
      if (!type) {
        type = {
          matches: new Map(),
          frameMatches: new Set(),
          frames: new Map(),
        };
        types.set(typeName, type);
      }
      type.matches.set(match.activityId, match);
      if (!intrinsicFrame) continue;

      const frameKey = intrinsicFrame.name.toLowerCase();
      let frame = type.frames.get(frameKey);
      if (!frame) {
        frame = {
          name: intrinsicFrame.name,
          icon: intrinsicFrame.icon,
          matches: new Map(),
          guns: new Map(),
          pairings: new Map(),
        };
        type.frames.set(frameKey, frame);
      }
      type.frameMatches.add(match.activityId);
      frame.matches.set(match.activityId, match);
      recordGun(frame.guns, weapon, match);
      const anchors = anchorsByFrame.get(frame) ?? [];
      anchors.push(weapon);
      anchorsByFrame.set(frame, anchors);
    }

    for (const [frame, anchors] of anchorsByFrame) {
      for (const weapon of equipped) {
        if (!anchors.includes(weapon)) recordGun(frame.pairings, weapon, match);
      }
    }
  }

  return [...types.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name, type]) => ({
      name,
      frameGames: type.frameMatches.size,
      ...summarize(type.matches),
      frames: [...type.frames.values()]
        .map((frame) => ({
          name: frame.name,
          icon: frame.icon,
          ...summarize(frame.matches),
          guns: summarizeWeapons(frame.guns).sort(compareByGames),
          pairings: summarizeWeapons(
            frame.pairings,
            MIN_FRAME_PAIRING_MATCHES,
          ).sort(comparePairings),
        }))
        .sort(compareByGames),
    }));
}

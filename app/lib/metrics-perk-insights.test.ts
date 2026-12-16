import { describe, expect, it } from 'vitest';
import type {
  GameMode,
  TelemetryMatch,
  TelemetrySnapshotSummary,
  TelemetryTraitPerk,
  TelemetryWeaponSummary,
} from '~/api';
import {
  makeTelemetryMatch,
  makeTelemetrySnapshotSummary,
  makeTelemetryTraitPerk,
  makeTelemetryWeaponSummary,
} from '~/test/telemetry-fixtures';

import {
  MIN_ROLL_COMPARISON_GAMES,
  MIN_ROLL_MODE_SPLIT_GAMES,
  buildWeaponRollKey,
  classifyRollModeBucket,
  deriveWeaponRollComparison,
  normalizeWeaponTraitPerks,
} from './metrics-perk-insights';

const SLIDESHOT: TelemetryTraitPerk = makeTelemetryTraitPerk({
  hash: 3161816588n,
  name: 'Slideshot',
  icon: '/perks/slideshot.png',
});
const KILL_CLIP: TelemetryTraitPerk = makeTelemetryTraitPerk({
  hash: 1015611457n,
  name: 'Kill Clip',
  icon: '/perks/kill-clip.png',
});
const PRECISION_INSTRUMENT: TelemetryTraitPerk = makeTelemetryTraitPerk({
  hash: 555281244n,
  name: 'Precision Instrument',
  icon: '/perks/precision-instrument.png',
});
const LONE_WOLF: TelemetryTraitPerk = makeTelemetryTraitPerk({
  hash: 3255172421n,
  name: 'Lone Wolf',
  icon: '/perks/lone-wolf.png',
});
const FIELD_TESTED: TelemetryTraitPerk = makeTelemetryTraitPerk({
  hash: 2120661319n,
  name: 'Field-Tested',
  icon: '/perks/field-tested.png',
});

const ROSE_HASH = 882778888n;
const ROSE_KEY = String(ROSE_HASH);
const MATADOR_HASH = 2563012876n;
const MATADOR_KEY = String(MATADOR_HASH);

const WEAPONS: Record<string, TelemetryWeaponSummary> = {
  [ROSE_KEY]: makeTelemetryWeaponSummary({
    itemHash: ROSE_HASH,
    name: 'Rose',
    itemTypeDisplayName: 'Hand Cannon',
    tierType: 5,
    bucketHash: 1498876634n,
  }),
  [MATADOR_KEY]: makeTelemetryWeaponSummary({
    itemHash: MATADOR_HASH,
    name: 'Matador 64',
    itemTypeDisplayName: 'Shotgun',
    tierType: 5,
    bucketHash: 2465295065n,
  }),
};

let seq = 0;

function makeRollMatch(overrides: {
  snapshotId?: string;
  originalSnapshotId?: string;
  snapshotConfidence?: TelemetryMatch['snapshotConfidence'];
  estimatedGameMode?: GameMode;
  kills: number;
  deaths: number;
  won: boolean;
  weaponKills?: Record<string, number>;
  weaponPrecisionKills?: Record<string, number>;
}): TelemetryMatch {
  seq += 1;
  return makeTelemetryMatch({
    activityId: `roll-match-${seq}`,
    period: new Date(`2026-11-${String((seq % 28) + 1).padStart(2, '0')}T18:00:00Z`),
    snapshotId: overrides.snapshotId,
    originalSnapshotId: overrides.originalSnapshotId,
    snapshotConfidence: overrides.snapshotConfidence ?? 'high',
    estimatedGameMode: overrides.estimatedGameMode ?? 'trials',
    kills: overrides.kills,
    deaths: overrides.deaths,
    won: overrides.won,
    weaponKills: overrides.weaponKills,
    weaponPrecisionKills: overrides.weaponPrecisionKills,
  });
}

describe('metrics-perk-insights', () => {
  describe('classifyRollModeBucket', () => {
    it('buckets Trials and Competitive as 3v3, Quickplay and Iron Banner as 6v6, and leaves unknown modes unbucketed', () => {
      expect(classifyRollModeBucket('trials')).toBe('threeVsThree');
      expect(classifyRollModeBucket('competitive')).toBe('threeVsThree');
      expect(classifyRollModeBucket('quickplay')).toBe('sixVsSix');
      expect(classifyRollModeBucket('ironBanner')).toBe('sixVsSix');
      expect(classifyRollModeBucket('allGameModes')).toBeUndefined();
      expect(classifyRollModeBucket(undefined)).toBeUndefined();
    });
  });

  describe('normalizeWeaponTraitPerks and buildWeaponRollKey', () => {
    it('deduplicates perk hashes, scopes keys by weaponHash, and creates deterministic roll keys regardless of perk ordering', () => {
      const perksA = normalizeWeaponTraitPerks([
        KILL_CLIP,
        SLIDESHOT,
        KILL_CLIP,
        makeTelemetryTraitPerk({ hash: 0n, name: 'Invalid' }),
      ]);
      const perksB = normalizeWeaponTraitPerks([SLIDESHOT, KILL_CLIP]);

      expect(perksA.map((p) => p.name)).toEqual(['Kill Clip', 'Slideshot']);
      expect(buildWeaponRollKey(ROSE_KEY, 'inst-1', perksA)).toBe(
        buildWeaponRollKey(ROSE_KEY, 'inst-1', perksB),
      );
      expect(buildWeaponRollKey(ROSE_KEY, 'inst-1', perksA)).not.toBe(
        buildWeaponRollKey(ROSE_KEY, 'inst-2', perksA),
      );
      // Missing instanceId still distinguishes different weapons with identical trait perk hashes
      expect(buildWeaponRollKey(ROSE_KEY, undefined, perksA)).toBe(
        `${ROSE_KEY}:perks:${String(KILL_CLIP.hash)},${String(SLIDESHOT.hash)}`,
      );
      expect(buildWeaponRollKey(ROSE_KEY, undefined, perksA)).not.toBe(
        buildWeaponRollKey(MATADOR_KEY, undefined, perksA),
      );
      expect(buildWeaponRollKey(ROSE_KEY, 'inst-1', [])).toBeUndefined();
      expect(buildWeaponRollKey('0', 'inst-1', perksA)).toBeUndefined();
    });
  });

  describe('deriveWeaponRollComparison', () => {
    it('compares distinct rolls with 3v3 vs 6v6 mode-specific winner divergence and exact weapon crit kill %', () => {
      const snapshots: Record<string, TelemetrySnapshotSummary> = {
        'snap-pi': makeTelemetrySnapshotSummary({
          id: 'snap-pi',
          name: 'Rose PI',
          kinetic: makeTelemetryWeaponSummary({
            itemHash: ROSE_HASH,
            name: 'Rose',
            instanceId: 'inst-rose-a',
            traitPerks: [SLIDESHOT, PRECISION_INSTRUMENT, FIELD_TESTED],
          }),
        }),
        'snap-kc': makeTelemetrySnapshotSummary({
          id: 'snap-kc',
          name: 'Rose KC',
          kinetic: makeTelemetryWeaponSummary({
            itemHash: ROSE_HASH,
            name: 'Rose',
            instanceId: 'inst-rose-b',
            traitPerks: [
              SLIDESHOT,
              KILL_CLIP,
              makeTelemetryTraitPerk({
                hash: 2999999999n,
                name: 'Field-Tested',
                icon: '/perks/field-tested.png',
              }),
            ],
          }),
        }),
      };

      const matches: TelemetryMatch[] = [
        // Precision Instrument roll: dominant in 3v3 (4/4 wins, 2.0 K/D, 75% crit), weaker in 6v6 (1/3 wins, 1.0 K/D, 60% crit)
        ...Array.from({ length: 4 }, (_, idx) =>
          makeRollMatch({
            snapshotId: 'snap-pi',
            estimatedGameMode: idx < 2 ? 'trials' : 'competitive',
            kills: 16,
            deaths: 8,
            won: true,
            weaponKills: { [ROSE_KEY]: 10 },
            weaponPrecisionKills: { [ROSE_KEY]: 7 + (idx % 2) }, // 7,8,7,8 = 30/40 = 75%
          }),
        ),
        ...Array.from({ length: 3 }, (_, idx) =>
          makeRollMatch({
            snapshotId: 'snap-pi',
            estimatedGameMode: idx === 0 ? 'ironBanner' : 'quickplay',
            kills: 10,
            deaths: 10,
            won: idx === 0,
            weaponKills: { [ROSE_KEY]: 10 },
            weaponPrecisionKills: { [ROSE_KEY]: 6 }, // 18/30 = 60%
          }),
        ),
        // Kill Clip roll: weaker in 3v3 (1/3 wins, 1.0 K/D, 50% crit), dominant in 6v6 (4/4 wins, 2.2 K/D, 55% crit)
        ...Array.from({ length: 3 }, (_, idx) =>
          makeRollMatch({
            snapshotId: 'snap-kc',
            estimatedGameMode: 'trials',
            kills: 10,
            deaths: 10,
            won: idx === 0,
            weaponKills: { [ROSE_KEY]: 10 },
            weaponPrecisionKills: { [ROSE_KEY]: 5 }, // 15/30 = 50%
          }),
        ),
        ...Array.from({ length: 4 }, (_, idx) =>
          makeRollMatch({
            snapshotId: 'snap-kc',
            estimatedGameMode: idx < 2 ? 'quickplay' : 'ironBanner',
            kills: 22,
            deaths: 10,
            won: true,
            weaponKills: { [ROSE_KEY]: 10 },
            weaponPrecisionKills: { [ROSE_KEY]: idx % 2 === 0 ? 5 : 6 }, // 22/40 = 55%
          }),
        ),
      ];

      const result = deriveWeaponRollComparison({
        matches,
        snapshots,
        weapons: WEAPONS,
        anchorWeapons: [{ slot: 'kinetic', weaponHash: ROSE_KEY }],
      });

      expect(result.status).toBe('ready');
      if (result.status !== 'ready') return;

      const { insight } = result;
      expect(insight.weaponName).toBe('Rose');
      expect(insight.qualifyingCount).toBe(2);
      expect(insight.totalAttributedMatches).toBe(14);
      expect(insight.unattributedMatches).toBe(0);

      // Shared traits (Slideshot + Field-Tested) are extracted cleanly so differentiating perks shine
      expect(insight.sharedTraitPerks.map((p) => p.name)).toEqual([
        'Slideshot',
        'Field-Tested',
      ]);

      // Both rolls are 5-2 (71% win), Kill Clip has higher overall K/D (118/70 = 1.69 vs 94/62 = 1.52)
      expect(insight.top.differentiatingPerks.map((p) => p.name)).toEqual([
        'Kill Clip',
      ]);
      expect(insight.top.overall.games).toBe(7);
      expect(insight.top.overall.winPct).toBe(71);
      expect(insight.top.overall.critKillPct).toBe(53); // 37 / 70 = 52.86 -> 53%
      expect(insight.top.overall.weaponKills).toBe(70);
      expect(insight.top.overall.precisionKills).toBe(37);

      expect(insight.alternatives).toHaveLength(1);
      const piRoll = insight.alternatives[0];
      expect(piRoll.differentiatingPerks.map((p) => p.name)).toEqual([
        'Precision Instrument',
      ]);
      expect(piRoll.overall.critKillPct).toBe(69); // 48 / 70 = 68.57 -> 69%
      expect(insight.critKillPctDelta).toBe(53 - 69);

      // Mode-specific winners diverge: Precision Instrument wins 3v3, Kill Clip wins 6v6
      expect(insight.hasModeSplitDivergence).toBe(true);
      expect(insight.threeVsThreeModes).toEqual(['trials', 'competitive']);
      expect(insight.sixVsSixModes).toEqual(['quickplay', 'ironBanner']);
      expect(insight.threeVsThreeWinner?.rollKey).toBe(piRoll.rollKey);
      expect(insight.threeVsThreeWinner?.modes).toEqual([
        'trials',
        'competitive',
      ]);
      expect(insight.threeVsThreeWinner?.winPctDelta).toBe(100 - 33);
      expect(insight.threeVsThreeWinner?.critKillPctDelta).toBe(75 - 50);

      expect(insight.sixVsSixWinner?.rollKey).toBe(insight.top.rollKey);
      expect(insight.sixVsSixWinner?.modes).toEqual([
        'quickplay',
        'ironBanner',
      ]);
      expect(insight.sixVsSixWinner?.winPctDelta).toBe(100 - 33);
      expect(insight.sixVsSixWinner?.critKillPctDelta).toBe(55 - 60);
      expect(insight.top.threeVsThree.modes).toEqual(['trials']);
      expect(piRoll.threeVsThree.modes).toEqual(['trials', 'competitive']);
    });

    it('preserves pre-merge toggled trait perks on the same instanceId via originalSnapshotId', () => {
      const snapshots: Record<string, TelemetrySnapshotSummary> = {
        'snap-merged': makeTelemetrySnapshotSummary({
          id: 'snap-merged',
          name: 'Rose Merged (Kill Clip)',
          kinetic: makeTelemetryWeaponSummary({
            itemHash: ROSE_HASH,
            name: 'Rose',
            instanceId: 'inst-crafted-rose',
            traitPerks: [SLIDESHOT, KILL_CLIP],
          }),
        }),
        'snap-pre-merge-pi': makeTelemetrySnapshotSummary({
          id: 'snap-pre-merge-pi',
          name: 'Rose Original (Precision Instrument)',
          kinetic: makeTelemetryWeaponSummary({
            itemHash: ROSE_HASH,
            name: 'Rose',
            instanceId: 'inst-crafted-rose',
            traitPerks: [SLIDESHOT, PRECISION_INSTRUMENT],
          }),
        }),
      };

      const matches: TelemetryMatch[] = [
        ...Array.from({ length: MIN_ROLL_COMPARISON_GAMES }, () =>
          makeRollMatch({
            snapshotId: 'snap-merged',
            kills: 15,
            deaths: 10,
            won: false,
            weaponKills: { [ROSE_KEY]: 8 },
            weaponPrecisionKills: { [ROSE_KEY]: 4 },
          }),
        ),
        ...Array.from({ length: MIN_ROLL_COMPARISON_GAMES }, () =>
          makeRollMatch({
            snapshotId: 'snap-merged',
            originalSnapshotId: 'snap-pre-merge-pi',
            kills: 18,
            deaths: 9,
            won: true,
            weaponKills: { [ROSE_KEY]: 10 },
            weaponPrecisionKills: { [ROSE_KEY]: 8 },
          }),
        ),
      ];

      const result = deriveWeaponRollComparison({
        matches,
        snapshots,
        weapons: WEAPONS,
        anchorWeapons: [{ slot: 'kinetic', weaponHash: ROSE_KEY }],
      });

      expect(result.status).toBe('ready');
      if (result.status !== 'ready') return;

      expect(result.insight.qualifyingCount).toBe(2);
      expect(result.insight.top.instanceId).toBe('inst-crafted-rose');
      expect(result.insight.top.differentiatingPerks.map((p) => p.name)).toEqual(
        ['Precision Instrument'],
      );
      expect(result.insight.top.overall.winPct).toBe(100);
      expect(result.insight.top.overall.critKillPct).toBe(80);
      expect(
        result.insight.alternatives[0].differentiatingPerks.map((p) => p.name),
      ).toEqual(['Kill Clip']);
      expect(result.insight.alternatives[0].overall.critKillPct).toBe(50);
    });

    it('keeps two different copies (distinct instanceIds) with identical trait perks separate using copyIndex', () => {
      const snapshots: Record<string, TelemetrySnapshotSummary> = {
        'snap-copy-1': makeTelemetrySnapshotSummary({
          id: 'snap-copy-1',
          name: 'Rose Copy A',
          kinetic: makeTelemetryWeaponSummary({
            itemHash: ROSE_HASH,
            name: 'Rose',
            instanceId: 'inst-1',
            traitPerks: [SLIDESHOT, LONE_WOLF],
          }),
        }),
        'snap-copy-2': makeTelemetrySnapshotSummary({
          id: 'snap-copy-2',
          name: 'Rose Copy B',
          kinetic: makeTelemetryWeaponSummary({
            itemHash: ROSE_HASH,
            name: 'Rose',
            instanceId: 'inst-2',
            traitPerks: [SLIDESHOT, LONE_WOLF],
          }),
        }),
      };

      const matches: TelemetryMatch[] = [
        ...Array.from({ length: MIN_ROLL_COMPARISON_GAMES }, () =>
          makeRollMatch({
            snapshotId: 'snap-copy-1',
            kills: 16,
            deaths: 8,
            won: true,
          }),
        ),
        ...Array.from({ length: MIN_ROLL_COMPARISON_GAMES }, () =>
          makeRollMatch({
            snapshotId: 'snap-copy-2',
            kills: 10,
            deaths: 10,
            won: false,
          }),
        ),
      ];

      const result = deriveWeaponRollComparison({
        matches,
        snapshots,
        weapons: WEAPONS,
        anchorWeapons: [{ slot: 'kinetic', weaponHash: ROSE_KEY }],
      });

      expect(result.status).toBe('ready');
      if (result.status !== 'ready') return;

      expect(result.insight.top.copyIndex).toBe(1);
      expect(result.insight.alternatives[0].copyIndex).toBe(2);
      expect(result.insight.top.overall.critKillPct).toBeNull();
    });

    it('clamps precision kills defensively to weapon kills and returns null critKillPct when weapon kills are 0', () => {
      const snapshots: Record<string, TelemetrySnapshotSummary> = {
        'snap-a': makeTelemetrySnapshotSummary({
          id: 'snap-a',
          kinetic: makeTelemetryWeaponSummary({
            itemHash: ROSE_HASH,
            instanceId: 'inst-a',
            traitPerks: [KILL_CLIP],
          }),
        }),
        'snap-b': makeTelemetrySnapshotSummary({
          id: 'snap-b',
          kinetic: makeTelemetryWeaponSummary({
            itemHash: ROSE_HASH,
            instanceId: 'inst-b',
            traitPerks: [LONE_WOLF],
          }),
        }),
      };

      const matches: TelemetryMatch[] = [
        ...Array.from({ length: MIN_ROLL_COMPARISON_GAMES }, () =>
          makeRollMatch({
            snapshotId: 'snap-a',
            kills: 12,
            deaths: 8,
            won: true,
            weaponKills: { [ROSE_KEY]: 4 },
            weaponPrecisionKills: { [ROSE_KEY]: 9 }, // malformed > weaponKills
          }),
        ),
        ...Array.from({ length: MIN_ROLL_COMPARISON_GAMES }, () =>
          makeRollMatch({
            snapshotId: 'snap-b',
            kills: 8,
            deaths: 10,
            won: false,
            weaponKills: undefined,
          }),
        ),
      ];

      const result = deriveWeaponRollComparison({
        matches,
        snapshots,
        weapons: WEAPONS,
        anchorWeapons: [{ slot: 'kinetic', weaponHash: ROSE_KEY }],
      });

      expect(result.status).toBe('ready');
      if (result.status !== 'ready') return;

      expect(result.insight.top.overall.critKillPct).toBe(100);
      expect(result.insight.alternatives[0].overall.critKillPct).toBeNull();
      expect(result.insight.critKillPctDelta).toBeNull();
    });

    it('enforces minimum sample guards for overall rolls and mode split winners', () => {
      const snapshots: Record<string, TelemetrySnapshotSummary> = {
        'snap-legacy': makeTelemetrySnapshotSummary({
          id: 'snap-legacy',
          kinetic: makeTelemetryWeaponSummary({
            itemHash: ROSE_HASH,
            traitPerks: undefined,
          }),
        }),
        'snap-a': makeTelemetrySnapshotSummary({
          id: 'snap-a',
          kinetic: makeTelemetryWeaponSummary({
            itemHash: ROSE_HASH,
            instanceId: 'inst-a',
            traitPerks: [KILL_CLIP],
          }),
        }),
        'snap-b': makeTelemetrySnapshotSummary({
          id: 'snap-b',
          kinetic: makeTelemetryWeaponSummary({
            itemHash: ROSE_HASH,
            instanceId: 'inst-b',
            traitPerks: [PRECISION_INSTRUMENT],
          }),
        }),
      };

      // 1) No trait telemetry
      const noTraits = deriveWeaponRollComparison({
        matches: [makeRollMatch({ snapshotId: 'snap-legacy', kills: 10, deaths: 5, won: true })],
        snapshots,
        weapons: WEAPONS,
        anchorWeapons: [{ slot: 'kinetic', weaponHash: ROSE_KEY }],
      });
      expect(noTraits.status).toBe('insufficient_sample');
      if (noTraits.status === 'insufficient_sample') {
        expect(noTraits.gap.code).toBe('no_trait_telemetry');
        expect(noTraits.gap.unattributedMatches).toBe(1);
      }

      // 2) Single roll recorded
      const singleRoll = deriveWeaponRollComparison({
        matches: Array.from({ length: MIN_ROLL_COMPARISON_GAMES }, () =>
          makeRollMatch({ snapshotId: 'snap-a', kills: 10, deaths: 5, won: true }),
        ),
        snapshots,
        weapons: WEAPONS,
        anchorWeapons: [{ slot: 'kinetic', weaponHash: ROSE_KEY }],
      });
      expect(singleRoll.status).toBe('insufficient_sample');
      if (singleRoll.status === 'insufficient_sample') {
        expect(singleRoll.gap.code).toBe('single_roll_recorded');
      }

      // 3) One roll qualifies, second has fewer than MIN_ROLL_COMPARISON_GAMES
      const singleQualifying = deriveWeaponRollComparison({
        matches: [
          ...Array.from({ length: MIN_ROLL_COMPARISON_GAMES }, () =>
            makeRollMatch({ snapshotId: 'snap-a', kills: 10, deaths: 5, won: true }),
          ),
          ...Array.from({ length: MIN_ROLL_COMPARISON_GAMES - 1 }, () =>
            makeRollMatch({ snapshotId: 'snap-b', kills: 10, deaths: 5, won: true }),
          ),
        ],
        snapshots,
        weapons: WEAPONS,
        anchorWeapons: [{ slot: 'kinetic', weaponHash: ROSE_KEY }],
      });
      expect(singleQualifying.status).toBe('insufficient_sample');
      if (singleQualifying.status === 'insufficient_sample') {
        expect(singleQualifying.gap.code).toBe('single_qualifying_roll');
        expect(singleQualifying.gap.secondRollGames).toBe(
          MIN_ROLL_COMPARISON_GAMES - 1,
        );
      }

      // 4) Both rolls qualify overall, but 6v6 has fewer than MIN_ROLL_MODE_SPLIT_GAMES on roll B
      const partialModes = deriveWeaponRollComparison({
        matches: [
          ...Array.from({ length: MIN_ROLL_MODE_SPLIT_GAMES }, () =>
            makeRollMatch({
              snapshotId: 'snap-a',
              estimatedGameMode: 'trials',
              kills: 15,
              deaths: 8,
              won: true,
            }),
          ),
          ...Array.from({ length: 2 }, () =>
            makeRollMatch({
              snapshotId: 'snap-a',
              estimatedGameMode: 'quickplay',
              kills: 15,
              deaths: 8,
              won: true,
            }),
          ),
          ...Array.from({ length: MIN_ROLL_MODE_SPLIT_GAMES }, () =>
            makeRollMatch({
              snapshotId: 'snap-b',
              estimatedGameMode: 'competitive',
              kills: 10,
              deaths: 10,
              won: false,
            }),
          ),
          ...Array.from({ length: 2 }, () =>
            makeRollMatch({
              snapshotId: 'snap-b',
              estimatedGameMode: 'quickplay',
              kills: 10,
              deaths: 10,
              won: false,
            }),
          ),
        ],
        snapshots,
        weapons: WEAPONS,
        anchorWeapons: [{ slot: 'kinetic', weaponHash: ROSE_KEY }],
      });
      expect(partialModes.status).toBe('ready');
      if (partialModes.status === 'ready') {
        expect(partialModes.insight.threeVsThreeWinner).toBeDefined();
        expect(partialModes.insight.sixVsSixWinner).toBeUndefined();
        expect(partialModes.insight.hasModeSplitDivergence).toBe(false);
      }
    });

    it('returns not_applicable when no anchor weapon is selected and checks secondary anchor slots when primary has no comparison', () => {
      expect(
        deriveWeaponRollComparison({
          matches: [
            makeRollMatch({ snapshotId: 'snap-a', kills: 10, deaths: 5, won: true }),
          ],
          snapshots: {},
          weapons: WEAPONS,
          anchorWeapons: [],
        }),
      ).toEqual({ status: 'not_applicable' });

      const snapshots: Record<string, TelemetrySnapshotSummary> = {
        'snap-mat-a': makeTelemetrySnapshotSummary({
          id: 'snap-mat-a',
          kinetic: WEAPONS[ROSE_KEY],
          energy: makeTelemetryWeaponSummary({
            itemHash: MATADOR_HASH,
            name: 'Matador 64',
            bucketHash: 2465295065n,
            instanceId: 'inst-mat-a',
            traitPerks: [SLIDESHOT],
          }),
        }),
        'snap-mat-b': makeTelemetrySnapshotSummary({
          id: 'snap-mat-b',
          kinetic: WEAPONS[ROSE_KEY],
          energy: makeTelemetryWeaponSummary({
            itemHash: MATADOR_HASH,
            name: 'Matador 64',
            bucketHash: 2465295065n,
            instanceId: 'inst-mat-b',
            traitPerks: [LONE_WOLF],
          }),
        }),
      };

      const matches = [
        ...Array.from({ length: MIN_ROLL_COMPARISON_GAMES }, () =>
          makeRollMatch({ snapshotId: 'snap-mat-a', kills: 15, deaths: 8, won: true }),
        ),
        ...Array.from({ length: MIN_ROLL_COMPARISON_GAMES }, () =>
          makeRollMatch({ snapshotId: 'snap-mat-b', kills: 10, deaths: 10, won: false }),
        ),
      ];

      const result = deriveWeaponRollComparison({
        matches,
        snapshots,
        weapons: WEAPONS,
        anchorWeapons: [
          { slot: 'kinetic', weaponHash: ROSE_KEY },
          { slot: 'energy', weaponHash: MATADOR_KEY },
        ],
      });

      expect(result.status).toBe('ready');
      if (result.status === 'ready') {
        expect(result.insight.weaponHash).toBe(MATADOR_KEY);
        expect(result.insight.slot).toBe('energy');
      }
    });

    it('assigns deterministic copyIndex to Base vs. Enhanced rolls that share identical perk names across different hashes', () => {
      const enhancedSlideshot = makeTelemetryTraitPerk({
        hash: 9990001n,
        name: 'Slideshot',
        icon: '/perks/slideshot-enh.png',
      });
      const enhancedKillClip = makeTelemetryTraitPerk({
        hash: 9990002n,
        name: 'Kill Clip',
        icon: '/perks/kill-clip-enh.png',
      });

      const snapshots: Record<string, TelemetrySnapshotSummary> = {
        'snap-base': makeTelemetrySnapshotSummary({
          id: 'snap-base',
          kinetic: makeTelemetryWeaponSummary({
            itemHash: ROSE_HASH,
            instanceId: 'inst-base',
            traitPerks: [SLIDESHOT, KILL_CLIP],
          }),
        }),
        'snap-enhanced': makeTelemetrySnapshotSummary({
          id: 'snap-enhanced',
          kinetic: makeTelemetryWeaponSummary({
            itemHash: ROSE_HASH,
            instanceId: 'inst-enhanced',
            traitPerks: [enhancedSlideshot, enhancedKillClip],
          }),
        }),
      };

      const matches: TelemetryMatch[] = [
        ...Array.from({ length: MIN_ROLL_COMPARISON_GAMES }, () =>
          makeRollMatch({
            snapshotId: 'snap-enhanced',
            kills: 18,
            deaths: 8,
            won: true,
          }),
        ),
        ...Array.from({ length: MIN_ROLL_COMPARISON_GAMES }, () =>
          makeRollMatch({
            snapshotId: 'snap-base',
            kills: 10,
            deaths: 10,
            won: false,
          }),
        ),
      ];

      const result = deriveWeaponRollComparison({
        matches,
        snapshots,
        weapons: WEAPONS,
        anchorWeapons: [{ slot: 'kinetic', weaponHash: ROSE_KEY }],
      });

      expect(result.status).toBe('ready');
      if (result.status !== 'ready') return;

      expect(result.insight.top.differentiatingPerks).toEqual([]);
      expect(result.insight.alternatives[0].differentiatingPerks).toEqual([]);
      expect(
        [
          result.insight.top.copyIndex,
          result.insight.alternatives[0].copyIndex,
        ].sort(),
      ).toEqual([1, 2]);
    });

    it('retains a mode-winning roll candidate on RollModeWinner even when ranked #5+ overall outside alternatives', () => {
      const perks = [
        makeTelemetryTraitPerk({ hash: 101n, name: 'Perk One' }),
        makeTelemetryTraitPerk({ hash: 102n, name: 'Perk Two' }),
        makeTelemetryTraitPerk({ hash: 103n, name: 'Perk Three' }),
        makeTelemetryTraitPerk({ hash: 104n, name: 'Perk Four' }),
        makeTelemetryTraitPerk({ hash: 105n, name: 'Perk Five Trials' }),
      ];

      const snapshots: Record<string, TelemetrySnapshotSummary> = {};
      for (let idx = 0; idx < perks.length; idx += 1) {
        snapshots[`snap-r${idx + 1}`] = makeTelemetrySnapshotSummary({
          id: `snap-r${idx + 1}`,
          kinetic: makeTelemetryWeaponSummary({
            itemHash: ROSE_HASH,
            instanceId: `inst-r${idx + 1}`,
            traitPerks: [SLIDESHOT, perks[idx]],
          }),
        });
      }

      const matches: TelemetryMatch[] = [
        // Rolls 1..4: strong in 6v6 (5 wins), weak in 3v3 (0/3 wins) -> ranked #1..#4 overall
        ...[0, 1, 2, 3].flatMap((idx) => [
          ...Array.from({ length: 5 }, () =>
            makeRollMatch({
              snapshotId: `snap-r${idx + 1}`,
              estimatedGameMode: 'quickplay',
              kills: 20 - idx,
              deaths: 10,
              won: true,
            }),
          ),
          ...Array.from({ length: 3 }, () =>
            makeRollMatch({
              snapshotId: `snap-r${idx + 1}`,
              estimatedGameMode: 'trials',
              kills: 8,
              deaths: 10,
              won: false,
            }),
          ),
        ]),
        // Roll 5: ranked #5 overall (3/8 = 38% win), but 100% win in Trials (3/3)
        ...Array.from({ length: 3 }, () =>
          makeRollMatch({
            snapshotId: 'snap-r5',
            estimatedGameMode: 'trials',
            kills: 22,
            deaths: 8,
            won: true,
          }),
        ),
        ...Array.from({ length: 5 }, () =>
          makeRollMatch({
            snapshotId: 'snap-r5',
            estimatedGameMode: 'quickplay',
            kills: 8,
            deaths: 12,
            won: false,
          }),
        ),
      ];

      const result = deriveWeaponRollComparison({
        matches,
        snapshots,
        weapons: WEAPONS,
        anchorWeapons: [{ slot: 'kinetic', weaponHash: ROSE_KEY }],
      });

      expect(result.status).toBe('ready');
      if (result.status !== 'ready') return;

      expect(result.insight.qualifyingCount).toBe(5);
      expect(result.insight.alternatives).toHaveLength(3);
      expect(result.insight.threeVsThreeWinner?.candidate.rollKey).toContain(
        'inst-r5',
      );
      expect(
        result.insight.threeVsThreeWinner?.candidate.differentiatingPerks.map(
          (p) => p.name,
        ),
      ).toEqual(['Perk Five Trials']);
      expect(result.insight.hasModeSplitDivergence).toBe(true);
    });
  });
});

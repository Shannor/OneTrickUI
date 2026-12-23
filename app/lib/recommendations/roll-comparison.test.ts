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

import { createEvaluationContext } from './context';
import { evaluateWeaponRollComparison } from './roll-comparison';
import { DEFAULT_THRESHOLDS } from './types';

const MIN_ROLL_COMPARISON_GAMES = DEFAULT_THRESHOLDS.minRollComparisonGames;
const MIN_ROLL_MODE_SPLIT_GAMES = DEFAULT_THRESHOLDS.minRollModeSplitGames;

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
    period: new Date(
      `2026-11-${String((seq % 28) + 1).padStart(2, '0')}T18:00:00Z`,
    ),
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

describe('evaluateWeaponRollComparison', () => {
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
      ...Array.from({ length: 4 }, (_, idx) =>
        makeRollMatch({
          snapshotId: 'snap-pi',
          estimatedGameMode: idx < 2 ? 'trials' : 'competitive',
          kills: 16,
          deaths: 8,
          won: true,
          weaponKills: { [ROSE_KEY]: 10 },
          weaponPrecisionKills: { [ROSE_KEY]: 7 + (idx % 2) },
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
          weaponPrecisionKills: { [ROSE_KEY]: 6 },
        }),
      ),
      ...Array.from({ length: 3 }, (_, idx) =>
        makeRollMatch({
          snapshotId: 'snap-kc',
          estimatedGameMode: 'trials',
          kills: 10,
          deaths: 10,
          won: idx === 0,
          weaponKills: { [ROSE_KEY]: 10 },
          weaponPrecisionKills: { [ROSE_KEY]: 5 },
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
          weaponPrecisionKills: { [ROSE_KEY]: idx % 2 === 0 ? 5 : 6 },
        }),
      ),
    ];

    const ctx = createEvaluationContext({
      matches,
      snapshots,
      weapons: WEAPONS,
    });
    const result = evaluateWeaponRollComparison(ctx, { kinetic: ROSE_KEY });
    expect(result.status).toBe('ready');
    if (result.status !== 'ready') return;

    const { insight } = result;
    expect(insight.weaponName).toBe('Rose');
    expect(insight.qualifyingCount).toBe(2);
    expect(insight.sharedTraitPerks.map((p) => p.name)).toEqual([
      'Slideshot',
      'Field-Tested',
    ]);
    expect(insight.top.differentiatingPerks.map((p) => p.name)).toEqual([
      'Kill Clip',
    ]);
    expect(insight.top.overall.critKillPct).toBe(53);
    expect(insight.alternatives[0].overall.critKillPct).toBe(69);
    expect(insight.critKillPctDelta).toBe(53 - 69);
    expect(insight.hasModeSplitDivergence).toBe(true);
    expect(insight.threeVsThreeWinner?.modes).toEqual([
      'trials',
      'competitive',
    ]);
    expect(insight.sixVsSixWinner?.modes).toEqual(['quickplay', 'ironBanner']);
  });

  it('preserves pre-merge toggled trait perks via originalSnapshotId and strips weaponRoll when comparing siblings', () => {
    const snapshots: Record<string, TelemetrySnapshotSummary> = {
      'snap-merged': makeTelemetrySnapshotSummary({
        id: 'snap-merged',
        kinetic: makeTelemetryWeaponSummary({
          itemHash: ROSE_HASH,
          instanceId: 'inst-crafted-rose',
          traitPerks: [SLIDESHOT, KILL_CLIP],
        }),
      }),
      'snap-pre-merge-pi': makeTelemetrySnapshotSummary({
        id: 'snap-pre-merge-pi',
        kinetic: makeTelemetryWeaponSummary({
          itemHash: ROSE_HASH,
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

    const ctx = createEvaluationContext({
      matches,
      snapshots,
      weapons: WEAPONS,
    });
    const result = evaluateWeaponRollComparison(ctx, {
      kinetic: ROSE_KEY,
      weaponRoll: `${ROSE_KEY}:inst-crafted-rose:${String(KILL_CLIP.hash)},${String(SLIDESHOT.hash)}`,
    });

    expect(result.status).toBe('ready');
    if (result.status !== 'ready') return;
    expect(result.insight.qualifyingCount).toBe(2);
    expect(result.insight.top.differentiatingPerks.map((p) => p.name)).toEqual([
      'Precision Instrument',
    ]);
    expect(result.insight.top.overall.critKillPct).toBe(80);
  });

  it('keeps distinct instanceIds with identical perks separate via copyIndex and enforces sample guards', () => {
    const snapshots: Record<string, TelemetrySnapshotSummary> = {
      'snap-copy-1': makeTelemetrySnapshotSummary({
        id: 'snap-copy-1',
        kinetic: makeTelemetryWeaponSummary({
          itemHash: ROSE_HASH,
          instanceId: 'inst-1',
          traitPerks: [SLIDESHOT, LONE_WOLF],
        }),
      }),
      'snap-copy-2': makeTelemetrySnapshotSummary({
        id: 'snap-copy-2',
        kinetic: makeTelemetryWeaponSummary({
          itemHash: ROSE_HASH,
          instanceId: 'inst-2',
          traitPerks: [SLIDESHOT, LONE_WOLF],
        }),
      }),
      'snap-legacy': makeTelemetrySnapshotSummary({
        id: 'snap-legacy',
        kinetic: makeTelemetryWeaponSummary({
          itemHash: ROSE_HASH,
          traitPerks: undefined,
        }),
      }),
    };

    const copyCtx = createEvaluationContext({
      matches: [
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
      ],
      snapshots,
      weapons: WEAPONS,
    });
    const copyResult = evaluateWeaponRollComparison(copyCtx, {
      kinetic: ROSE_KEY,
    });
    expect(copyResult.status).toBe('ready');
    if (copyResult.status === 'ready') {
      expect(copyResult.insight.top.copyIndex).toBe(1);
      expect(copyResult.insight.alternatives[0].copyIndex).toBe(2);
      expect(copyResult.insight.top.overall.critKillPct).toBeNull();
    }

    const noTraitsCtx = createEvaluationContext({
      matches: [
        makeRollMatch({
          snapshotId: 'snap-legacy',
          kills: 10,
          deaths: 5,
          won: true,
        }),
      ],
      snapshots,
      weapons: WEAPONS,
    });
    const noTraits = evaluateWeaponRollComparison(noTraitsCtx, {
      kinetic: ROSE_KEY,
    });
    expect(noTraits.status).toBe('insufficient_sample');
    if (noTraits.status === 'insufficient_sample') {
      expect(noTraits.gap.code).toBe('no_trait_telemetry');
    }

    const partialModeCtx = createEvaluationContext({
      matches: [
        ...Array.from({ length: MIN_ROLL_MODE_SPLIT_GAMES }, () =>
          makeRollMatch({
            snapshotId: 'snap-copy-1',
            estimatedGameMode: 'trials',
            kills: 15,
            deaths: 8,
            won: true,
          }),
        ),
        ...Array.from({ length: 2 }, () =>
          makeRollMatch({
            snapshotId: 'snap-copy-1',
            estimatedGameMode: 'quickplay',
            kills: 15,
            deaths: 8,
            won: true,
          }),
        ),
        ...Array.from({ length: MIN_ROLL_MODE_SPLIT_GAMES }, () =>
          makeRollMatch({
            snapshotId: 'snap-copy-2',
            estimatedGameMode: 'competitive',
            kills: 10,
            deaths: 10,
            won: false,
          }),
        ),
        ...Array.from({ length: 2 }, () =>
          makeRollMatch({
            snapshotId: 'snap-copy-2',
            estimatedGameMode: 'quickplay',
            kills: 10,
            deaths: 10,
            won: false,
          }),
        ),
      ],
      snapshots,
      weapons: WEAPONS,
    });
    const partial = evaluateWeaponRollComparison(partialModeCtx, {
      kinetic: ROSE_KEY,
    });
    expect(partial.status).toBe('ready');
    if (partial.status === 'ready') {
      expect(partial.insight.threeVsThreeWinner).toBeDefined();
      expect(partial.insight.sixVsSixWinner).toBeUndefined();
      expect(partial.insight.hasModeSplitDivergence).toBe(false);
    }
  });

  it('checks secondary anchor slots and retains mode winners ranked #5+ overall', () => {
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

    const ctx = createEvaluationContext({
      matches: [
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
      ],
      snapshots,
      weapons: WEAPONS,
    });

    const result = evaluateWeaponRollComparison(ctx, { kinetic: ROSE_KEY });
    expect(result.status).toBe('ready');
    if (result.status !== 'ready') return;
    expect(result.insight.qualifyingCount).toBe(5);
    expect(result.insight.alternatives).toHaveLength(3);
    expect(result.insight.threeVsThreeWinner?.candidate.rollKey).toContain(
      'inst-r5',
    );
    expect(result.insight.hasModeSplitDivergence).toBe(true);
  });

  it('keeps unnamed perks distinct in copy grouping and shared/differentiating perk lists', () => {
    const unnamedPerk = makeTelemetryTraitPerk({ hash: 901n, name: '   ' });
    const snapshots: Record<string, TelemetrySnapshotSummary> = {
      'snap-slideshot-only': makeTelemetrySnapshotSummary({
        id: 'snap-slideshot-only',
        kinetic: makeTelemetryWeaponSummary({
          itemHash: ROSE_HASH,
          instanceId: 'inst-solo',
          traitPerks: [SLIDESHOT],
        }),
      }),
      'snap-slideshot-unnamed': makeTelemetrySnapshotSummary({
        id: 'snap-slideshot-unnamed',
        kinetic: makeTelemetryWeaponSummary({
          itemHash: ROSE_HASH,
          instanceId: 'inst-unnamed',
          traitPerks: [SLIDESHOT, unnamedPerk],
        }),
      }),
    };

    const ctx = createEvaluationContext({
      matches: [
        ...Array.from({ length: MIN_ROLL_COMPARISON_GAMES }, () =>
          makeRollMatch({
            snapshotId: 'snap-slideshot-only',
            kills: 15,
            deaths: 10,
            won: false,
          }),
        ),
        ...Array.from({ length: MIN_ROLL_COMPARISON_GAMES }, () =>
          makeRollMatch({
            snapshotId: 'snap-slideshot-unnamed',
            kills: 18,
            deaths: 9,
            won: true,
          }),
        ),
      ],
      snapshots,
      weapons: WEAPONS,
    });

    const result = evaluateWeaponRollComparison(ctx, { kinetic: ROSE_KEY });
    expect(result.status).toBe('ready');
    if (result.status !== 'ready') return;
    expect(result.insight.top.copyIndex).toBeUndefined();
    expect(result.insight.alternatives[0].copyIndex).toBeUndefined();
    expect(result.insight.sharedTraitPerks.map((p) => p.hash)).toEqual([
      String(SLIDESHOT.hash),
    ]);
    expect(result.insight.top.differentiatingPerks.map((p) => p.hash)).toEqual([
      '901',
    ]);
  });

  it('places blank-name perks present on both rolls in sharedTraitPerks and excludes them from differentiatingPerks', () => {
    const unnamedA = makeTelemetryTraitPerk({ hash: 901n, name: '   ' });
    const unnamedB = makeTelemetryTraitPerk({ hash: 902n, name: '' });
    const snapshots: Record<string, TelemetrySnapshotSummary> = {
      'snap-a': makeTelemetrySnapshotSummary({
        id: 'snap-a',
        kinetic: makeTelemetryWeaponSummary({
          itemHash: ROSE_HASH,
          instanceId: 'inst-a',
          traitPerks: [SLIDESHOT, unnamedA],
        }),
      }),
      'snap-b': makeTelemetrySnapshotSummary({
        id: 'snap-b',
        kinetic: makeTelemetryWeaponSummary({
          itemHash: ROSE_HASH,
          instanceId: 'inst-b',
          traitPerks: [KILL_CLIP, unnamedB],
        }),
      }),
    };

    const ctx = createEvaluationContext({
      matches: [
        ...Array.from({ length: MIN_ROLL_COMPARISON_GAMES }, () =>
          makeRollMatch({
            snapshotId: 'snap-a',
            kills: 18,
            deaths: 9,
            won: true,
          }),
        ),
        ...Array.from({ length: MIN_ROLL_COMPARISON_GAMES }, () =>
          makeRollMatch({
            snapshotId: 'snap-b',
            kills: 12,
            deaths: 10,
            won: false,
          }),
        ),
      ],
      snapshots,
      weapons: WEAPONS,
    });

    const result = evaluateWeaponRollComparison(ctx, { kinetic: ROSE_KEY });
    expect(result.status).toBe('ready');
    if (result.status !== 'ready') return;
    expect(result.insight.sharedTraitPerks.map((p) => p.hash)).toEqual(['901']);
    expect(result.insight.top.differentiatingPerks.map((p) => p.name)).toEqual([
      'Slideshot',
    ]);
    expect(
      result.insight.alternatives[0].differentiatingPerks.map((p) => p.name),
    ).toEqual(['Kill Clip']);
  });
});

import { describe, expect, it } from 'vitest';
import { EnergyBucket, KineticBucket } from '~/constants/hashes';
import {
  makeCharacterTelemetry,
  makeTelemetryMatch,
  makeTelemetrySnapshotSummary,
  makeTelemetryTraitPerk,
  makeTelemetryWeaponSummary,
} from '~/test/telemetry-fixtures';

import {
  createEvaluationContext,
  selectBaselineMatches,
  selectScopedMatches,
} from './context';
import { DEFAULT_THRESHOLDS } from './types';

const ROSE_HASH = 882778888n;
const MATADOR_HASH = 2995271001n;
const STOMPEES_HASH = 193869520n;

describe('recommendations/context', () => {
  it('normalizes telemetry in a single pass with clamped crit kills and populated lookup indexes', () => {
    const roseWeapon = makeTelemetryWeaponSummary({
      itemHash: ROSE_HASH,
      name: 'Rose',
      bucketHash: BigInt(KineticBucket),
      tierType: 5,
      instanceId: 'rose-a',
      traitPerks: [
        makeTelemetryTraitPerk({ hash: 11n, name: 'Slideshot' }),
        makeTelemetryTraitPerk({ hash: 22n, name: 'Opening Shot' }),
      ],
      weaponFrame: { hash: 1001n, name: 'Lightweight Frame' },
    });
    const matadorWeapon = makeTelemetryWeaponSummary({
      itemHash: MATADOR_HASH,
      name: 'Matador 64',
      bucketHash: BigInt(EnergyBucket),
      tierType: 5,
      instanceId: 'mat-1',
      traitPerks: [makeTelemetryTraitPerk({ hash: 22n, name: 'Opening Shot' })],
      weaponFrame: { hash: 2002n, name: 'Precision Frame' },
    });

    const mergedSnap = makeTelemetrySnapshotSummary({
      id: 'snap-merged',
      name: 'Merged',
      energy: matadorWeapon,
    });
    const oldSnap = makeTelemetrySnapshotSummary({
      id: 'snap-old',
      name: 'Archived',
      kinetic: roseWeapon,
      exoticArmor: {
        itemHash: STOMPEES_HASH,
        name: 'ST0MP-EE5',
        bucketHash: 20886954n,
        tierType: 6,
      },
    });

    const telemetry = makeCharacterTelemetry({
      matches: [
        makeTelemetryMatch({
          activityId: 'm-1',
          period: new Date('2026-11-20T18:00:00Z'),
          location: 'Javelin-4',
          estimatedGameMode: 'trials',
          snapshotId: 'snap-merged',
          originalSnapshotId: 'snap-old',
          snapshotConfidence: 'high',
          weaponKills: { [String(ROSE_HASH)]: 5, [String(MATADOR_HASH)]: 0 },
          weaponPrecisionKills: {
            [String(ROSE_HASH)]: 9,
            [String(MATADOR_HASH)]: 2,
          },
        }),
        makeTelemetryMatch({
          activityId: 'm-2',
          period: new Date('2026-11-21T18:00:00Z'),
          location: 'Endless Vale',
          estimatedGameMode: 'quickplay',
          snapshotId: 'snap-merged',
          snapshotConfidence: 'high',
          weaponKills: { [String(MATADOR_HASH)]: 4 },
        }),
        makeTelemetryMatch({
          activityId: 'm-3',
          period: new Date('2026-11-22T18:00:00Z'),
          location: 'Javelin-4',
          estimatedGameMode: 'ironBanner',
          snapshotId: 'snap-merged',
          snapshotConfidence: 'noMatch',
        }),
      ],
      snapshots: {
        'snap-merged': mergedSnap,
        'snap-old': oldSnap,
      },
      weapons: {
        [String(ROSE_HASH)]: roseWeapon,
        [String(MATADOR_HASH)]: matadorWeapon,
      },
    });

    const ctx = createEvaluationContext(telemetry);
    expect(ctx.thresholds).toEqual(DEFAULT_THRESHOLDS);
    expect(ctx.hasWeaponTelemetry).toBe(true);

    const first = ctx.matches[0];
    expect(first.modeBucket).toBe('threeVsThree');
    expect(first.totalWeaponKills).toBe(5);
    expect(first.totalPrecisionKills).toBe(5);
    expect(first.weaponKills).toEqual({ [String(ROSE_HASH)]: 5 });
    expect(first.weaponPrecisionKills).toEqual({ [String(ROSE_HASH)]: 5 });
    expect(first.exoticArmor?.name).toBe('ST0MP-EE5');

    expect(ctx.indexes.byLocation.get('Javelin-4')).toEqual([0, 2]);
    expect(ctx.indexes.bySnapshotId.get('snap-merged')).toEqual([0, 1]);
    expect(ctx.indexes.byOriginalSnapshotId.get('snap-old')).toEqual([0]);
    expect(ctx.indexes.byModeBucket.get('threeVsThree')).toEqual([0]);
    expect(ctx.indexes.byModeBucket.get('sixVsSix')).toEqual([1, 2]);
    expect(ctx.indexes.byWeaponHash.get(String(ROSE_HASH))).toEqual([0]);
    expect(ctx.indexes.byExoticHash.get(String(STOMPEES_HASH))).toEqual([0]);
    expect(ctx.indexes.byFrameHash.get('1001')).toEqual([0]);
    expect(ctx.indexes.byTraitPerkKey.get('opening shot')).toEqual([0, 1]);
    expect(ctx.indexes.byRollKey.get(`${ROSE_HASH}:rose-a:11,22`)).toEqual([0]);
    expect(ctx.exoticArmor.get(String(STOMPEES_HASH))?.name).toBe('ST0MP-EE5');
  });

  it('selects baseline and scoped matches using indexes while preserving chronological order', () => {
    const snapA = makeTelemetrySnapshotSummary({
      id: 'snap-a',
      name: 'Build A',
      kinetic: makeTelemetryWeaponSummary({
        itemHash: ROSE_HASH,
        name: 'Rose',
        bucketHash: BigInt(KineticBucket),
        weaponFrame: { hash: 1001n, name: 'Lightweight Frame' },
      }),
    });
    const snapB = makeTelemetrySnapshotSummary({
      id: 'snap-b',
      name: 'Build B',
      kinetic: makeTelemetryWeaponSummary({
        itemHash: MATADOR_HASH,
        name: 'Matador 64',
        bucketHash: BigInt(KineticBucket),
      }),
    });

    const ctx = createEvaluationContext(
      makeCharacterTelemetry({
        matches: [
          makeTelemetryMatch({
            activityId: 'm-1',
            period: new Date('2026-11-10T10:00:00Z'),
            location: 'Javelin-4',
            estimatedGameMode: 'trials',
            snapshotId: 'snap-a',
            snapshotConfidence: 'high',
          }),
          makeTelemetryMatch({
            activityId: 'm-2',
            period: new Date('2026-11-15T10:00:00Z'),
            location: 'Javelin-4',
            estimatedGameMode: 'quickplay',
            snapshotId: 'snap-b',
            originalSnapshotId: 'snap-a',
            snapshotConfidence: 'high',
          }),
          makeTelemetryMatch({
            activityId: 'm-3',
            period: new Date('2026-11-20T10:00:00Z'),
            location: 'Burnout',
            estimatedGameMode: 'trials',
            snapshotId: 'snap-a',
            snapshotConfidence: 'high',
          }),
        ],
        snapshots: { 'snap-a': snapA, 'snap-b': snapB },
      }),
    );

    expect(
      selectBaselineMatches(ctx, {
        location: 'Javelin-4',
        timeWindow: {
          startMs: new Date('2026-11-12T00:00:00Z').getTime(),
          endMs: new Date('2026-11-18T00:00:00Z').getTime(),
        },
      }).map((m) => m.activityId),
    ).toEqual(['m-2']);

    expect(
      selectScopedMatches(ctx, {
        snapshotId: 'snap-a',
      }).map((m) => m.activityId),
    ).toEqual(['m-1', 'm-2', 'm-3']);

    expect(
      selectScopedMatches(ctx, {
        snapshotId: 'snap-a',
        modeBucket: 'threeVsThree',
      }).map((m) => m.activityId),
    ).toEqual(['m-1', 'm-3']);

    expect(
      selectScopedMatches(ctx, {
        kinetic: String(ROSE_HASH),
        kineticFrame: '1001',
        location: 'Javelin-4',
      }).map((m) => m.activityId),
    ).toEqual(['m-1', 'm-2']);
  });

  it('indexes reliable snapshotId and originalSnapshotId even when summaries are missing from input.snapshots', () => {
    const ctx = createEvaluationContext(
      makeCharacterTelemetry({
        matches: [
          makeTelemetryMatch({
            activityId: 'm-missing-primary',
            snapshotId: ' snap-omitted-primary ',
            snapshotConfidence: 'high',
          }),
          makeTelemetryMatch({
            activityId: 'm-missing-original',
            snapshotId: 'snap-present',
            originalSnapshotId: ' snap-omitted-original ',
            snapshotConfidence: 'medium',
          }),
          makeTelemetryMatch({
            activityId: 'm-unreliable',
            snapshotId: 'snap-omitted-primary',
            snapshotConfidence: 'noMatch',
          }),
        ],
        snapshots: {
          'snap-present': makeTelemetrySnapshotSummary({
            id: 'snap-present',
            name: 'Present',
          }),
        },
      }),
    );

    expect(ctx.indexes.bySnapshotId.get('snap-omitted-primary')).toEqual([0]);
    expect(
      ctx.indexes.byOriginalSnapshotId.get('snap-omitted-original'),
    ).toEqual([1]);
    expect(
      selectScopedMatches(ctx, { snapshotId: 'snap-omitted-primary' }).map(
        (m) => m.activityId,
      ),
    ).toEqual(['m-missing-primary']);
    expect(
      selectScopedMatches(ctx, { snapshotId: 'snap-omitted-original' }).map(
        (m) => m.activityId,
      ),
    ).toEqual(['m-missing-original']);
  });

  it('excludes un-snapshotted kill-attributed weapons from byFrameHash', () => {
    const framedRose = makeTelemetryWeaponSummary({
      itemHash: ROSE_HASH,
      name: 'Rose',
      bucketHash: BigInt(KineticBucket),
      tierType: 5,
      weaponFrame: { hash: 1001n, name: 'Lightweight Frame' },
    });

    const ctx = createEvaluationContext(
      makeCharacterTelemetry({
        matches: [
          makeTelemetryMatch({
            activityId: 'm-kill-only',
            snapshotConfidence: 'noMatch',
            weaponKills: { [String(ROSE_HASH)]: 5 },
          }),
          makeTelemetryMatch({
            activityId: 'm-equipped',
            snapshotId: 'snap-equipped',
            snapshotConfidence: 'high',
          }),
        ],
        snapshots: {
          'snap-equipped': makeTelemetrySnapshotSummary({
            id: 'snap-equipped',
            name: 'Equipped',
            kinetic: framedRose,
          }),
        },
        weapons: {
          [String(ROSE_HASH)]: framedRose,
        },
      }),
    );

    expect(ctx.indexes.byWeaponHash.get(String(ROSE_HASH))).toEqual([0, 1]);
    expect(ctx.indexes.byFrameHash.get('1001')).toEqual([1]);
  });
});

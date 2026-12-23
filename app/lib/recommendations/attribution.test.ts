import { describe, expect, it } from 'vitest';
import { EnergyBucket, KineticBucket, PowerBucket } from '~/constants/hashes';
import {
  makeTelemetryMatch,
  makeTelemetrySnapshotSummary,
  makeTelemetryTraitPerk,
  makeTelemetryWeaponSummary,
} from '~/test/telemetry-fixtures';

import {
  buildTraitPerkNameSignature,
  buildTraitPerkSignature,
  buildWeaponRollKey,
  getFrameFiltersFromScope,
  getWeaponsInFrameScope,
  hasActiveGearFacet,
  isReliableSnapshotMatch,
  matchesGearScope,
  normalizeWeaponTraitPerks,
  resolveAttributedWeapon,
  resolveBucketWeaponSlot,
  resolveEffectiveSnapshotId,
  resolveExoticArmor,
  resolveMatchGearSnapshot,
  resolveMatchWeapons,
} from './attribution';
import { createEvaluationContext } from './context';

const ROSE_HASH = 882778888n;
const MATADOR_HASH = 2995271001n;
const HAMMERHEAD_HASH = 603242241n;
const ACE_HASH = 347366834n;
const STOMPEES_HASH = 193869520n;
const CELESTIAL_HASH = 1321354572n;
const LIGHTWEIGHT_FRAME = {
  hash: 1001n,
  name: 'Lightweight Frame',
  icon: '/frames/lightweight.png',
};
const PRECISION_FRAME = {
  hash: 2002n,
  name: 'Precision Frame',
  icon: '/frames/precision.png',
};

describe('recommendations/attribution', () => {
  it('merges pre-merge originalSnapshotId slots over snapshotId and falls back for omitted slots', () => {
    const primarySnap = makeTelemetrySnapshotSummary({
      id: 'snap-merged',
      name: 'Merged Solar',
      isFocused: true,
      kinetic: makeTelemetryWeaponSummary({
        itemHash: ACE_HASH,
        name: 'Ace of Spades',
        bucketHash: BigInt(KineticBucket),
        tierType: 6,
      }),
      energy: makeTelemetryWeaponSummary({
        itemHash: MATADOR_HASH,
        name: 'Matador 64',
        bucketHash: BigInt(EnergyBucket),
        tierType: 5,
      }),
      power: makeTelemetryWeaponSummary({
        itemHash: HAMMERHEAD_HASH,
        name: 'Hammerhead',
        bucketHash: BigInt(PowerBucket),
        tierType: 5,
      }),
      exoticArmor: {
        itemHash: CELESTIAL_HASH,
        name: 'Celestial Nighthawk',
        bucketHash: 3448274439n,
        tierType: 6,
      },
    });

    const originalSnap = makeTelemetrySnapshotSummary({
      id: 'snap-original',
      name: 'Pre-Merge Rose',
      kinetic: makeTelemetryWeaponSummary({
        itemHash: ROSE_HASH,
        name: 'Rose',
        bucketHash: BigInt(KineticBucket),
        tierType: 5,
        instanceId: 'inst-rose-1',
        traitPerks: [
          makeTelemetryTraitPerk({ hash: 11n, name: 'Slideshot' }),
          makeTelemetryTraitPerk({ hash: 22n, name: 'Opening Shot' }),
        ],
        weaponFrame: LIGHTWEIGHT_FRAME,
      }),
      exoticArmor: {
        itemHash: STOMPEES_HASH,
        name: 'ST0MP-EE5',
        bucketHash: 20886954n,
        tierType: 6,
      },
    });

    const snapshots = {
      [primarySnap.id]: primarySnap,
      [originalSnap.id]: originalSnap,
    };

    const match = makeTelemetryMatch({
      snapshotId: primarySnap.id,
      originalSnapshotId: originalSnap.id,
      snapshotConfidence: 'high',
    });

    const resolved = resolveMatchGearSnapshot(match, snapshots);
    expect(resolved?.id).toBe('snap-merged');
    expect(resolved?.name).toBe('Merged Solar');
    expect(resolved?.isFocused).toBe(true);
    expect(resolved?.kinetic?.name).toBe('Rose');
    expect(resolved?.kinetic?.instanceId).toBe('inst-rose-1');
    expect(resolved?.energy?.name).toBe('Matador 64');
    expect(resolved?.power?.name).toBe('Hammerhead');
    expect(resolved?.exoticArmor?.name).toBe('ST0MP-EE5');
  });

  it('uses originalSnapshotId when primary snapshot is missing and rejects unreliable confidence levels', () => {
    const originalSnap = makeTelemetrySnapshotSummary({
      id: 'snap-archived',
      name: 'Archived Build',
      kinetic: makeTelemetryWeaponSummary({
        itemHash: ROSE_HASH,
        name: 'Rose',
      }),
    });
    const snapshots = { [originalSnap.id]: originalSnap };

    const onlyOriginal = makeTelemetryMatch({
      snapshotId: 'snap-deleted',
      originalSnapshotId: originalSnap.id,
      snapshotConfidence: 'medium',
    });
    expect(resolveEffectiveSnapshotId(onlyOriginal, snapshots)).toBe(
      'snap-archived',
    );
    expect(resolveMatchGearSnapshot(onlyOriginal, snapshots)?.name).toBe(
      'Archived Build',
    );

    const unreliable = makeTelemetryMatch({
      snapshotId: originalSnap.id,
      snapshotConfidence: 'noMatch',
    });
    const notFound = makeTelemetryMatch({
      snapshotId: originalSnap.id,
      snapshotConfidence: 'notFound',
    });
    expect(isReliableSnapshotMatch(unreliable)).toBe(false);
    expect(isReliableSnapshotMatch(notFound)).toBe(false);
    expect(resolveMatchGearSnapshot(unreliable, snapshots)).toBeUndefined();
    expect(resolveEffectiveSnapshotId(notFound, snapshots)).toBeUndefined();
  });

  it('prefers verified weaponFrame over deprecated intrinsicFrame and strips frames from Exotics', () => {
    const exoticWeapon = makeTelemetryWeaponSummary({
      itemHash: ACE_HASH,
      name: 'Ace of Spades',
      tierType: 6,
      intrinsicFrame: { hash: 999n, name: 'Memento Mori' },
      weaponFrame: LIGHTWEIGHT_FRAME,
    });
    expect(
      resolveAttributedWeapon(String(ACE_HASH), exoticWeapon).intrinsicFrame,
    ).toBeUndefined();

    const legendaryWithBoth = makeTelemetryWeaponSummary({
      itemHash: ROSE_HASH,
      name: 'Rose',
      tierType: 5,
      intrinsicFrame: PRECISION_FRAME,
      weaponFrame: LIGHTWEIGHT_FRAME,
    });
    expect(
      resolveAttributedWeapon(String(ROSE_HASH), legendaryWithBoth)
        .intrinsicFrame,
    ).toEqual({
      hash: '1001',
      name: 'Lightweight Frame',
      icon: '/frames/lightweight.png',
    });

    const primaryLegacy = makeTelemetryWeaponSummary({
      itemHash: ROSE_HASH,
      name: 'Rose',
      tierType: 5,
      intrinsicFrame: PRECISION_FRAME,
    });
    const dictVerified = makeTelemetryWeaponSummary({
      itemHash: ROSE_HASH,
      name: 'Rose',
      tierType: 5,
      weaponFrame: LIGHTWEIGHT_FRAME,
    });
    expect(
      resolveAttributedWeapon(String(ROSE_HASH), primaryLegacy, dictVerified)
        .intrinsicFrame?.name,
    ).toBe('Lightweight Frame');

    const unknownTier = makeTelemetryWeaponSummary({
      itemHash: ROSE_HASH,
      name: 'Rose',
      tierType: 0,
      weaponFrame: LIGHTWEIGHT_FRAME,
    });
    expect(
      resolveAttributedWeapon(String(ROSE_HASH), unknownTier).intrinsicFrame,
    ).toBeUndefined();
  });

  it('normalizes trait perks, deduplicates hashes, and builds order-independent roll keys', () => {
    const perks = normalizeWeaponTraitPerks([
      makeTelemetryTraitPerk({ hash: 0n, name: 'Invalid' }),
      makeTelemetryTraitPerk({
        hash: 200n,
        name: ' Opening Shot ',
        icon: ' /os.png ',
      }),
      makeTelemetryTraitPerk({ hash: 100n, name: 'Slideshot' }),
      makeTelemetryTraitPerk({ hash: 200n, name: 'Opening Shot Duplicate' }),
    ]);

    expect(perks).toEqual([
      { hash: '200', name: 'Opening Shot', icon: '/os.png' },
      { hash: '100', name: 'Slideshot', icon: '/perks/kill-clip.png' },
    ]);
    expect(buildTraitPerkSignature(perks)).toBe('100,200');
    expect(buildTraitPerkNameSignature(perks)).toBe('opening shot,slideshot');
    expect(buildWeaponRollKey('882778888', 'inst-1', perks)).toBe(
      '882778888:inst-1:100,200',
    );
    expect(buildWeaponRollKey('882778888', undefined, perks)).toBe(
      '882778888:perks:100,200',
    );
    expect(buildWeaponRollKey('0', 'inst-1', perks)).toBeUndefined();
    expect(buildWeaponRollKey('882778888', 'inst-1', [])).toBeUndefined();
  });

  it('normalizes Exotic armor perkHashes and falls back to kill-attributed weapons when un-snapshotted', () => {
    const exotic = resolveExoticArmor({
      itemHash: STOMPEES_HASH,
      name: 'Relativism',
      bucketHash: 1585787867n,
      tierType: 6,
      perkHashes: [300n, 0n, 100n, 300n],
    });
    expect(exotic?.perkHashes).toEqual(['100', '300']);

    const weapons = {
      [String(ROSE_HASH)]: makeTelemetryWeaponSummary({
        itemHash: ROSE_HASH,
        name: 'Rose',
        bucketHash: BigInt(KineticBucket),
      }),
      [String(MATADOR_HASH)]: makeTelemetryWeaponSummary({
        itemHash: MATADOR_HASH,
        name: 'Matador 64',
        bucketHash: BigInt(EnergyBucket),
      }),
    };
    const match = makeTelemetryMatch({
      snapshotConfidence: 'noMatch',
      weaponKills: {
        [String(ROSE_HASH)]: 7,
        [String(MATADOR_HASH)]: 0,
      },
    });

    const resolved = resolveMatchWeapons(match, {}, weapons);
    expect(resolved).toHaveLength(1);
    expect(resolved[0].name).toBe('Rose');
    expect(resolved[0].slot).toBe('kinetic');
    expect(resolveBucketWeaponSlot(BigInt(PowerBucket))).toBe('power');
  });

  it('matches both primary and pre-merge snapshotId in GearScope and prioritizes slot frame filters over legacy intrinsicFrame', () => {
    const primary = makeTelemetrySnapshotSummary({
      id: 'snap-main',
      name: 'Main',
    });
    const archived = makeTelemetrySnapshotSummary({
      id: 'snap-old',
      name: 'Old',
    });
    const ctx = createEvaluationContext({
      matches: [
        makeTelemetryMatch({
          activityId: 'm-1',
          snapshotId: 'snap-main',
          originalSnapshotId: 'snap-old',
          snapshotConfidence: 'high',
        }),
      ],
      snapshots: { 'snap-main': primary, 'snap-old': archived },
      weapons: {},
    });

    expect(matchesGearScope(ctx.matches[0], { snapshotId: 'snap-main' })).toBe(
      true,
    );
    expect(matchesGearScope(ctx.matches[0], { snapshotId: 'snap-old' })).toBe(
      true,
    );
    expect(matchesGearScope(ctx.matches[0], { snapshotId: 'snap-other' })).toBe(
      false,
    );
    expect(hasActiveGearFacet({ snapshotId: 'snap-main' })).toBe(true);
    expect(hasActiveGearFacet({})).toBe(false);

    expect(
      getFrameFiltersFromScope({
        kineticFrame: '1001',
        intrinsicFrame: '9999',
      }),
    ).toEqual([{ slot: 'kinetic', hash: '1001' }]);
    expect(getFrameFiltersFromScope({ intrinsicFrame: '9999' })).toEqual([
      { hash: '9999' },
    ]);
    expect(getFrameFiltersFromScope({ intrinsicFrame: '0' })).toEqual([]);
  });

  it('treats whitespace-only weapon type filters as empty in getWeaponsInFrameScope', () => {
    const equipped = [
      resolveAttributedWeapon(
        String(ROSE_HASH),
        makeTelemetryWeaponSummary({
          itemHash: ROSE_HASH,
          name: 'Rose',
          bucketHash: BigInt(KineticBucket),
          tierType: 5,
          weaponFrame: LIGHTWEIGHT_FRAME,
        }),
        undefined,
        'kinetic',
      ),
    ];

    expect(
      getWeaponsInFrameScope(equipped, {
        kineticType: '   ',
        intrinsicFrame: '1001',
      }),
    ).toEqual(equipped);
  });
});

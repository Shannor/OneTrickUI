import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { KineticBucket } from '~/constants/hashes';
import { parseGearFilters } from '~/lib/gear-filters';
import { UNNAMED_TRAIT_PERK_KEY } from '~/lib/recommendations';
import {
  makeTelemetryMatch,
  makeTelemetrySnapshotSummary,
  makeTelemetryTraitPerk,
  makeTelemetryWeaponSummary,
} from '~/test/telemetry-fixtures';

import {
  toGearScope,
  useAnchorRecommendations,
} from './use-anchor-recommendations';

const ROSE_HASH = 882778888n;
const ROSE_KEY = String(ROSE_HASH);

describe('useAnchorRecommendations', () => {
  it('maps Unknown Perk filter values to UNNAMED_TRAIT_PERK_KEY in toGearScope', () => {
    const scope = toGearScope(
      parseGearFilters(new URLSearchParams('perk=Unknown+Perk')),
    );
    expect(scope.traitPerk).toBe(UNNAMED_TRAIT_PERK_KEY);
  });

  it('normalizes missing trait perk names on mode-winner candidates as well as top and alternatives', () => {
    const snapshots = {
      'snap-a': makeTelemetrySnapshotSummary({
        id: 'snap-a',
        kinetic: makeTelemetryWeaponSummary({
          itemHash: ROSE_HASH,
          name: 'Rose',
          bucketHash: BigInt(KineticBucket),
          instanceId: 'inst-a',
          traitPerks: [makeTelemetryTraitPerk({ hash: 11n, name: '   ' })],
        }),
      }),
      'snap-b': makeTelemetrySnapshotSummary({
        id: 'snap-b',
        kinetic: makeTelemetryWeaponSummary({
          itemHash: ROSE_HASH,
          name: 'Rose',
          bucketHash: BigInt(KineticBucket),
          instanceId: 'inst-b',
          traitPerks: [
            makeTelemetryTraitPerk({ hash: 22n, name: 'Kill Clip' }),
          ],
        }),
      }),
    };

    const matches = [
      ...Array.from({ length: 5 }, (_, idx) =>
        makeTelemetryMatch({
          activityId: `a-${idx}`,
          period: new Date(
            `2026-11-${String(idx + 1).padStart(2, '0')}T12:00:00Z`,
          ),
          estimatedGameMode: 'trials',
          snapshotId: 'snap-a',
          snapshotConfidence: 'high',
          kills: 18,
          deaths: 9,
          won: true,
        }),
      ),
      ...Array.from({ length: 5 }, (_, idx) =>
        makeTelemetryMatch({
          activityId: `b-${idx}`,
          period: new Date(
            `2026-11-${String(idx + 10).padStart(2, '0')}T12:00:00Z`,
          ),
          estimatedGameMode: 'trials',
          snapshotId: 'snap-b',
          snapshotConfidence: 'high',
          kills: 10,
          deaths: 10,
          won: false,
        }),
      ),
    ];

    const { result } = renderHook(() =>
      useAnchorRecommendations({
        matches,
        snapshots,
        weapons: {
          [ROSE_KEY]: makeTelemetryWeaponSummary({
            itemHash: ROSE_HASH,
            name: 'Rose',
            bucketHash: BigInt(KineticBucket),
          }),
        },
        filters: parseGearFilters(new URLSearchParams(`kinetic=${ROSE_KEY}`)),
        timeWindow: {
          start: new Date('2026-10-01T00:00:00Z'),
          end: new Date('2026-12-01T00:00:00Z'),
        },
      }),
    );

    expect(result.current.rollComparison.status).toBe('ready');
    if (result.current.rollComparison.status !== 'ready') return;
    expect(
      result.current.rollComparison.insight.top.traitPerks.map((p) => p.name),
    ).toEqual(['Unknown Perk']);
    expect(
      result.current.rollComparison.insight.threeVsThreeWinner?.candidate.traitPerks.map(
        (p) => p.name,
      ),
    ).toEqual(['Unknown Perk']);
  });
});

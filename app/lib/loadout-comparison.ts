import type { ComparedLoadout } from '~/api';
import { EnergyBucket, KineticBucket, PowerBucket } from '~/constants/hashes';
import { SUBCLASS_BUCKET, getExotic } from '~/hooks/use-loadout';

const weaponRows = [
  ['Kinetic', KineticBucket],
  ['Energy', EnergyBucket],
  ['Power', PowerBucket],
] as const;

export function buildLoadoutComparisonRows(items: ComparedLoadout[]) {
  const snapshots = items.map(({ snapshot }) => snapshot);
  const stats = snapshots.map(({ stats }) => {
    return new Map(
      Object.values(stats ?? {}).map((stat) => [stat.name, stat.value]),
    );
  });
  const statNames = [
    ...new Set(stats.flatMap((values) => [...values.keys()])),
  ].sort();
  const subclasses = snapshots.map(({ loadout }) => loadout[SUBCLASS_BUCKET]);
  const gearRows = [
    ...weaponRows.map(([label, bucket]) => ({
      label,
      gear: snapshots.map(({ loadout }) => loadout[bucket]),
    })),
    { label: 'Subclass', gear: subclasses },
    {
      label: 'Exotic armor',
      gear: snapshots.map(({ loadout }) => getExotic(loadout).armor),
    },
  ];
  const statRows = statNames.map((label) => ({
    label,
    values: stats.map((stat) => stat.get(label)),
  }));

  return { snapshots, subclasses, gearRows, statRows };
}

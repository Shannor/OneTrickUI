import { useState } from 'react';
import type { CharacterSnapshot, WeaponInstanceMetrics } from '~/api';
import { ClassStats } from '~/charts/ClassStats';
import {
  Abilities,
  Aspects,
  Fragments,
  SubClassHeader,
} from '~/components/sub-class';
import { Weapon } from '~/components/weapon';
import { SubClassProvider } from '~/providers/sub-class-provider';

export interface LoadoutSnapshotBodyProps {
  snapshot: CharacterSnapshot;
  weapons?: WeaponInstanceMetrics[];
}

export function LoadoutSnapshotBody({
  snapshot,
  weapons = [],
}: LoadoutSnapshotBodyProps) {
  const [showClassDetails, setShowClassDetails] = useState(false);

  const statValues = Object.values(snapshot.stats ?? {})
    .filter((stat) => stat.name !== 'Power')
    .map((stat) => ({
      stat: stat.name,
      value: stat.value,
    }));

  return (
    <div className="flex flex-col gap-5">
      <SubClassProvider snapshot={snapshot}>
        <SubClassHeader
          showMore={showClassDetails}
          onToggleShowMore={() => setShowClassDetails((prev) => !prev)}
        />
        {showClassDetails && (
          <div className="mt-3 flex flex-col gap-4 border-t border-border/60 pt-3">
            <Abilities />
            <Aspects />
            <Fragments />
          </div>
        )}
      </SubClassProvider>

      {statValues.length > 0 && (
        <div className="border-t border-border/60 pt-4">
          <ClassStats data={statValues} />
        </div>
      )}

      {weapons.length > 0 && (
        <div className="flex flex-col gap-5 border-t border-border/60 pt-4">
          {weapons.map((weapon, index) => (
            <Weapon
              key={
                weapon.referenceId
                  ? String(weapon.referenceId)
                  : `${weapon.display?.name || 'weapon'}-${index}`
              }
              {...weapon}
              showTitle={true}
            />
          ))}
        </div>
      )}
    </div>
  );
}

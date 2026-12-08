import type { SessionLoadout } from '~/api';
import { ClassStats } from '~/charts/ClassStats';
import { Empty } from '~/components/empty';
import { SubclassHeading } from '~/components/sub-class/header';
import { TooltipProvider } from '~/components/ui/tooltip';
import { Weapon } from '~/components/weapon';

export function CondensedLoadout({ loadout }: { loadout: SessionLoadout }) {
  const { subclass, weapons, stats } = loadout;

  return (
    <TooltipProvider>
      <div className="flex flex-col gap-3.5">
        {subclass ? (
          <SubclassHeading
            name={subclass.name}
            icon={subclass.icon}
            superSocket={subclass.super}
          />
        ) : (
          <Empty title="Unknown Subclass" />
        )}
        <div className="flex flex-col divide-y divide-border/40">
          {weapons.map((weapon) => (
            <Weapon
              key={String(weapon.bucketHash)}
              sessionWeapon={weapon}
              hideStats
              compact
            />
          ))}
        </div>
        <ClassStats
          data={stats.map(({ name, value }) => ({ stat: name, value }))}
        />
      </div>
    </TooltipProvider>
  );
}

import type { SessionLoadout } from '~/api';
import { ENERGY_BUCKET, KINETIC_BUCKET } from '~/hooks/use-loadout';

export function getSessionLoadoutCompatibilityKey(
  loadout: SessionLoadout,
): string | null {
  const kinetic = loadout.weapons.find(
    (weapon) => Number(weapon.bucketHash) === KINETIC_BUCKET,
  );
  const energy = loadout.weapons.find(
    (weapon) => Number(weapon.bucketHash) === ENERGY_BUCKET,
  );
  const subclass = loadout.subclass?.itemHash;
  if (!kinetic?.instanceId || !energy?.instanceId || !subclass) return null;
  return `${kinetic.instanceId}:${energy.instanceId}:${subclass}`;
}

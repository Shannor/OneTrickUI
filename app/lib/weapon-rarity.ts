import type { SessionWeaponSummary } from '~/api';

export const EXOTIC_TIER_TYPE = 6;
export const LEGENDARY_TIER_TYPE = 5;

export function getWeaponRarityClass({
  tierType,
  tierTypeName,
}: Pick<SessionWeaponSummary, 'tierType' | 'tierTypeName'>):
  string | undefined {
  const rarity = tierTypeName?.toLowerCase();
  if (tierType === EXOTIC_TIER_TYPE || rarity === 'exotic') {
    return 'text-yellow-700 dark:text-yellow-400';
  }
  if (tierType === LEGENDARY_TIER_TYPE || rarity === 'legendary') {
    return 'text-purple-700 dark:text-purple-400';
  }
  return undefined;
}

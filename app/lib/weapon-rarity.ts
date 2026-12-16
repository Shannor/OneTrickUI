export const EXOTIC_TIER_TYPE = 6;
export const LEGENDARY_TIER_TYPE = 5;

export type ItemRarity = 'exotic' | 'legendary' | 'other';

export interface ItemRarityInput {
  tierType?: number;
  tierTypeName?: string;
}

export interface SnapshotItemRarityInput {
  details?: {
    baseInfo?: ItemRarityInput;
  };
  itemProperties?: {
    baseInfo?: ItemRarityInput;
  };
}

export const RARITY_TEXT_CLASSES = {
  exotic: 'text-yellow-700 dark:text-yellow-400',
  legendary: 'text-purple-700 dark:text-purple-400',
} as const;

export const RARITY_TINTED_TEXT_CLASSES = {
  exotic: 'text-yellow-800 dark:text-yellow-400',
  legendary: 'text-purple-700 dark:text-purple-400',
} as const;

export const RARITY_BORDER_CLASSES = {
  exotic: 'border-yellow-500/50 dark:border-yellow-400/50',
  exoticSolid: 'border-yellow-500 dark:border-yellow-400',
  legendary: 'border-purple-500/40 dark:border-purple-400/40',
} as const;

export const RARITY_SURFACE_CLASSES = {
  exotic:
    'border-yellow-500/40 bg-yellow-500/10 dark:border-yellow-400/40 dark:bg-yellow-500/15',
  exoticHover: 'hover:bg-yellow-500/10',
  exoticBadge:
    'border-yellow-500/50 bg-yellow-500/10 text-yellow-800 dark:border-yellow-400/50 dark:text-yellow-400',
} as const;

export function getItemRarity(input?: ItemRarityInput | null): ItemRarity {
  if (!input) {
    return 'other';
  }
  const rarity = input.tierTypeName?.toLowerCase();
  if (input.tierType === EXOTIC_TIER_TYPE || rarity === 'exotic') {
    return 'exotic';
  }
  if (input.tierType === LEGENDARY_TIER_TYPE || rarity === 'legendary') {
    return 'legendary';
  }
  return 'other';
}

export function getRarityTextClass(rarity: ItemRarity): string | undefined {
  if (rarity === 'exotic') {
    return RARITY_TEXT_CLASSES.exotic;
  }
  if (rarity === 'legendary') {
    return RARITY_TEXT_CLASSES.legendary;
  }
  return undefined;
}

export function getTintedRarityTextClass(
  rarity: ItemRarity,
): string | undefined {
  if (rarity === 'exotic') {
    return RARITY_TINTED_TEXT_CLASSES.exotic;
  }
  if (rarity === 'legendary') {
    return RARITY_TINTED_TEXT_CLASSES.legendary;
  }
  return undefined;
}

export function getSnapshotItemRarity(
  item?: SnapshotItemRarityInput,
): ItemRarity {
  return getItemRarity(
    item?.details?.baseInfo ?? item?.itemProperties?.baseInfo,
  );
}

export function getWeaponRarityClass(
  input?: ItemRarityInput | null,
): string | undefined {
  return getRarityTextClass(getItemRarity(input));
}

import type {
  SessionDetailResponse,
  SessionMatch,
  SessionSummary,
  SessionWeaponSummary,
} from '~/api';

type SessionMatchWithOptionalWeaponKills = Pick<
  SessionMatch,
  'hasPerformance' | 'period' | 'kills'
> &
  Pick<
    SessionMatch,
    'weaponKills' | 'precisionKills' | 'unattributedWeaponKills'
  >;

export interface SessionKillBreakdown {
  totalKills: number;
  weapons: (SessionWeaponSummary & { itemHash?: string })[];
  otherWeaponKills: number;
  abilityKills?: number;
}

export function getSessionSummaryKillBreakdown(
  summary?: SessionSummary,
): SessionKillBreakdown | undefined {
  if (summary?.kills == null || summary.kills <= 0) return undefined;

  const weapons = (summary.topWeapons ?? []).filter(
    ({ kills }) => (kills ?? 0) > 0,
  );
  const visibleWeaponKills = weapons.reduce(
    (total, weapon) => total + (weapon.kills ?? 0),
    0,
  );
  const { weaponKills } = summary;
  if (weapons.length === 0 && weaponKills == null) return undefined;

  return {
    totalKills: summary.kills,
    weapons,
    otherWeaponKills: Math.max(0, (weaponKills ?? 0) - visibleWeaponKills),
    abilityKills:
      weaponKills == null
        ? undefined
        : Math.max(0, summary.kills - weaponKills),
  };
}

export function getSessionMatchKillBreakdown(
  matches: readonly SessionMatchWithOptionalWeaponKills[],
  metadata?: SessionDetailResponse['weaponMetadata'],
  fallback?: SessionSummary,
): SessionKillBreakdown | undefined {
  const weapons = new Map<string, { kills: number; precisionKills: number }>();
  let totalKills = 0;
  let weaponKills = 0;
  let otherWeaponKills = 0;
  let hasTallies = false;
  let missingTallies = false;

  for (const match of matches) {
    if (!match.hasPerformance || !Number.isFinite(match.period.getTime()))
      continue;
    if (match.weaponKills) hasTallies = true;
    else if (match.kills > 0) missingTallies = true;
    totalKills += match.kills;
    otherWeaponKills += match.unattributedWeaponKills ?? 0;

    for (const [hash, kills] of Object.entries(match.weaponKills ?? {})) {
      if (kills <= 0) continue;
      const previous = weapons.get(hash);
      weapons.set(hash, {
        kills: (previous?.kills ?? 0) + kills,
        precisionKills:
          (previous?.precisionKills ?? 0) + (match.precisionKills?.[hash] ?? 0),
      });
      weaponKills += kills;
    }
  }

  if (missingTallies) {
    return fallback?.kills === totalKills
      ? getSessionSummaryKillBreakdown(fallback)
      : undefined;
  }

  if (!hasTallies) return undefined;

  return {
    totalKills,
    weapons: [...weapons.entries()]
      .sort(([, first], [, second]) => second.kills - first.kills)
      .map(([hash, tally]) => ({
        ...metadata?.[hash],
        name: metadata?.[hash]?.name || 'Unknown weapon',
        itemHash: hash,
        ...tally,
      })),
    otherWeaponKills,
    abilityKills: Math.max(0, totalKills - weaponKills - otherWeaponKills),
  };
}

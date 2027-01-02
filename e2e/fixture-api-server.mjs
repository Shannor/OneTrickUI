import http from 'node:http';

const USER_ID = 'smoke-user';
const HUNTER_ID = 'char-hunter';
const WARLOCK_ID = 'char-warlock';
const SESSION_ID = 'sess-smoke-1';
const SNAPSHOT_ID = 'snap-smoke-1';
const ARCHIVED_SNAPSHOT_ID = 'snap-smoke-archived';
const QUIET_SNAPSHOT_ID = 'snap-smoke-quiet';
const DELETED_SNAPSHOT_ID = 'snap-deleted';
const MISSING_TELEMETRY_SNAPSHOT_ID = 'snap-missing-telemetry';

const KINETIC_BUCKET = '1498876634';
const ENERGY_BUCKET = '2465295065';
const POWER_BUCKET = '953998645';
const HELMET_BUCKET = '3448274439';
const GAUNTLETS_BUCKET = '3551918588';
const CHEST_BUCKET = '14239492';
const LEG_BUCKET = '20886954';
const CLASS_ITEM_BUCKET = '1585787867';
const SUBCLASS_BUCKET = '3284755031';

const profile = {
  id: USER_ID,
  displayName: 'Smoke Guardian',
  uniqueName: 'Smoke Guardian#1234',
  membershipId: '4611686018467200001',
  characters: [
    {
      id: HUNTER_ID,
      class: 'Hunter',
      race: 'Human',
      light: 2010,
      emblemURL: '/logo.svg',
      emblemBackgroundURL: '/logo.svg',
      currentTitle: 'Flawless',
      emblemColor: { red: 20, green: 24, blue: 32, alpha: 255 },
    },
    {
      id: WARLOCK_ID,
      class: 'Warlock',
      race: 'Awoken',
      light: 2005,
      emblemURL: '/logo.svg',
      emblemBackgroundURL: '/logo.svg',
      currentTitle: 'Glorious',
      emblemColor: { red: 24, green: 20, blue: 36, alpha: 255 },
    },
  ],
};

function makeWeaponItem({
  itemHash,
  instanceId,
  name,
  itemType,
  tierType,
  tierTypeName,
}) {
  return {
    itemHash,
    instanceId,
    name,
    stats: {
      4043523819: { hash: 4043523819, name: 'Impact', value: 84 },
      1240592695: { hash: 1240592695, name: 'Range', value: 76 },
      155624089: { hash: 155624089, name: 'Stability', value: 68 },
    },
    details: {
      baseInfo: {
        name,
        itemHash,
        instanceId,
        icon: '/logo.svg',
        tierType,
        tierTypeName,
        itemTypeDisplayName: itemType,
      },
      perks: [],
      stats: {
        4043523819: { hash: 4043523819, name: 'Impact', value: 84 },
        1240592695: { hash: 1240592695, name: 'Range', value: 76 },
      },
      sockets: [
        {
          plugHash: itemHash + 1,
          name: 'Slideshot',
          description:
            'Sliding partially reloads this weapon and boosts range.',
          icon: '/logo.svg',
          isVisible: true,
          isEnabled: true,
          itemTypeDisplayName: 'Trait',
        },
      ],
    },
  };
}

function makeArmorItem({ itemHash, instanceId, name, tierType, tierTypeName }) {
  return {
    itemHash,
    instanceId,
    name,
    stats: {
      2996146975: { hash: 2996146975, name: 'Mobility', value: 22 },
      392767087: { hash: 392767087, name: 'Resilience', value: 14 },
      1943323491: { hash: 1943323491, name: 'Recovery', value: 24 },
    },
    details: {
      baseInfo: {
        name,
        itemHash,
        instanceId,
        icon: '/logo.svg',
        tierType,
        tierTypeName,
        itemTypeDisplayName: 'Armor',
      },
      perks: [],
      stats: {
        2996146975: { hash: 2996146975, name: 'Mobility', value: 22 },
        392767087: { hash: 392767087, name: 'Resilience', value: 14 },
        1943323491: { hash: 1943323491, name: 'Recovery', value: 24 },
      },
      sockets: [
        {
          plugHash: itemHash + 10,
          name: 'Solar Targeting',
          description: 'Improved target acquisition, accuracy, and ADS speed.',
          icon: '/logo.svg',
          isVisible: true,
          isEnabled: true,
          itemTypeDisplayName: 'Helmet Armor Mod',
        },
      ],
    },
  };
}

const snapshot = {
  mergedFromIds: [ARCHIVED_SNAPSHOT_ID, QUIET_SNAPSHOT_ID],
  id: SNAPSHOT_ID,
  name: 'Solar Rose Hunter',
  description: 'Trials smoke fixture build',
  userId: USER_ID,
  characterId: HUNTER_ID,
  hash: 'smoke-hash-1',
  createdAt: '2026-12-01T18:00:00Z',
  updatedAt: '2026-12-10T18:00:00Z',
  loadout: {
    [KINETIC_BUCKET]: makeWeaponItem({
      itemHash: 882778888,
      instanceId: 'inst-rose',
      name: 'Rose',
      itemType: 'Hand Cannon',
      tierType: 5,
      tierTypeName: 'Legendary',
    }),
    [ENERGY_BUCKET]: makeWeaponItem({
      itemHash: 2563012876,
      instanceId: 'inst-matador',
      name: 'Matador 64',
      itemType: 'Shotgun',
      tierType: 5,
      tierTypeName: 'Legendary',
    }),
    [POWER_BUCKET]: makeWeaponItem({
      itemHash: 300123456,
      instanceId: 'inst-hammerhead',
      name: 'Hammerhead',
      itemType: 'Machine Gun',
      tierType: 5,
      tierTypeName: 'Legendary',
    }),
    [HELMET_BUCKET]: makeArmorItem({
      itemHash: 4001,
      instanceId: 'inst-helm',
      name: 'Wormhusk Crown',
      tierType: 6,
      tierTypeName: 'Exotic',
    }),
    [GAUNTLETS_BUCKET]: makeArmorItem({
      itemHash: 4002,
      instanceId: 'inst-arms',
      name: 'Atavistic Idol Grips',
      tierType: 5,
      tierTypeName: 'Legendary',
    }),
    [CHEST_BUCKET]: makeArmorItem({
      itemHash: 4003,
      instanceId: 'inst-chest',
      name: 'Atavistic Idol Vest',
      tierType: 5,
      tierTypeName: 'Legendary',
    }),
    [LEG_BUCKET]: makeArmorItem({
      itemHash: 4004,
      instanceId: 'inst-legs',
      name: 'Atavistic Idol Strides',
      tierType: 5,
      tierTypeName: 'Legendary',
    }),
    [CLASS_ITEM_BUCKET]: makeArmorItem({
      itemHash: 4005,
      instanceId: 'inst-cloak',
      name: 'Atavistic Idol Cloak',
      tierType: 5,
      tierTypeName: 'Legendary',
    }),
    [SUBCLASS_BUCKET]: {
      itemHash: 2240888816,
      instanceId: 'inst-solar',
      name: 'Gunslinger',
      stats: {},
      details: {
        baseInfo: {
          name: 'Gunslinger',
          itemHash: 2240888816,
          instanceId: 'inst-solar',
          icon: '/logo.svg',
          tierType: 2,
          tierTypeName: 'Basic',
          itemTypeDisplayName: 'Solar Subclass',
        },
        perks: [],
        stats: {},
        sockets: [
          {
            plugHash: 5001,
            name: 'Blade Barrage',
            description: 'Vault into the air and unleash Solar knives.',
            icon: '/logo.svg',
            isVisible: true,
            isEnabled: true,
            itemTypeDisplayName: 'Super Ability',
          },
          {
            plugHash: 5002,
            name: 'On Your Mark',
            description:
              'Precision final blows grant handling and reload speed.',
            icon: '/logo.svg',
            isVisible: true,
            isEnabled: true,
            itemTypeDisplayName: 'Solar Aspect',
          },
          {
            plugHash: 5003,
            name: 'Ember of Mercy',
            description: 'Reviving an ally grants Restoration.',
            icon: '/logo.svg',
            isVisible: true,
            isEnabled: true,
            itemTypeDisplayName: 'Solar Fragment',
          },
        ],
      },
    },
  },
};

const completedSession = {
  id: SESSION_ID,
  name: 'Friday Trials Card',
  description: 'Smoke fixture session',
  userId: USER_ID,
  characterId: HUNTER_ID,
  status: 'complete',
  startedAt: '2026-12-10T18:00:00Z',
  completedAt: '2026-12-10T19:30:00Z',
  aggregateIds: ['agg-1', 'agg-2'],
  summary: {
    games: 2,
    wins: 2,
    losses: 0,
    kills: 28,
    deaths: 12,
    assists: 10,
    topWeapons: [
      {
        referenceId: 882778888,
        name: 'Rose',
        tierType: 5,
        tierTypeName: 'Legendary',
        kills: 18,
      },
      {
        referenceId: 2563012876,
        name: 'Matador 64',
        tierType: 5,
        tierTypeName: 'Legendary',
        kills: 10,
      },
    ],
  },
};

const sessionDetail = {
  session: completedSession,
  matches: [
    {
      id: 'agg-1',
      activityId: 'inst-match-1',
      period: '2026-12-10T18:15:00Z',
      activity: 'Trials of Osiris',
      location: 'Javelin-4',
      imageUrl: '/logo.svg',
      activityIcon: '/logo.svg',
      isPrivate: false,
      hasPerformance: true,
      confidenceLevel: 'high',
      kills: 15,
      deaths: 6,
      assists: 5,
      won: true,
      snapshotId: SNAPSHOT_ID,
      weaponKills: { 882778888: 10, 2563012876: 5 },
      precisionKills: { 882778888: 7, 2563012876: 0 },
      companions: [],
    },
    {
      id: 'agg-2',
      activityId: 'inst-match-2',
      period: '2026-12-10T18:45:00Z',
      activity: 'Trials of Osiris',
      location: 'Burnout',
      imageUrl: '/logo.svg',
      activityIcon: '/logo.svg',
      isPrivate: false,
      hasPerformance: true,
      confidenceLevel: 'high',
      kills: 13,
      deaths: 6,
      assists: 5,
      won: true,
      snapshotId: SNAPSHOT_ID,
      weaponKills: { 882778888: 8, 2563012876: 5 },
      precisionKills: { 882778888: 5, 2563012876: 0 },
      companions: [],
    },
  ],
  loadouts: {
    [SNAPSHOT_ID]: {
      id: SNAPSHOT_ID,
      name: snapshot.name,
      characterId: HUNTER_ID,
      subclass: {
        itemHash: 2240888816,
        name: 'Gunslinger',
        icon: '/logo.svg',
      },
      weapons: [
        {
          bucketHash: Number(KINETIC_BUCKET),
          itemHash: 882778888,
          instanceId: 'inst-rose',
          name: 'Rose',
          icon: '/logo.svg',
          tierType: 5,
          tierTypeName: 'Legendary',
          itemTypeDisplayName: 'Hand Cannon',
          isEnhanced: false,
          hasActiveCatalyst: false,
        },
        {
          bucketHash: Number(ENERGY_BUCKET),
          itemHash: 2563012876,
          instanceId: 'inst-matador',
          name: 'Matador 64',
          icon: '/logo.svg',
          tierType: 5,
          tierTypeName: 'Legendary',
          itemTypeDisplayName: 'Shotgun',
          isEnhanced: false,
          hasActiveCatalyst: false,
        },
      ],
      stats: [
        { name: 'Health', value: 160, tier: 16 },
        { name: 'Super', value: 80, tier: 8 },
      ],
    },
  },
  companionLoadouts: {},
  weaponMetadata: {
    882778888: {
      name: 'Rose',
      icon: '/logo.svg',
      itemTypeDisplayName: 'Hand Cannon',
      tierType: 5,
      tierTypeName: 'Legendary',
    },
    2563012876: {
      name: 'Matador 64',
      icon: '/logo.svg',
      itemTypeDisplayName: 'Shotgun',
      tierType: 5,
      tierTypeName: 'Legendary',
    },
  },
  participants: {},
};

const telemetry = {
  totalCount: 4,
  truncated: false,
  matches: [
    {
      activityId: 'tel-1',
      period: '2026-12-07T18:00:00Z',
      location: 'Javelin-4',
      activity: 'Trials of Osiris',
      estimatedGameMode: 'trials',
      kills: 14,
      deaths: 7,
      assists: 4,
      won: true,
      snapshotId: SNAPSHOT_ID,
      snapshotConfidence: 'high',
      weaponKills: { 882778888: 9, 2563012876: 5 },
    },
    {
      activityId: 'tel-2',
      period: '2026-12-08T18:00:00Z',
      location: 'Burnout',
      activity: 'Trials of Osiris',
      estimatedGameMode: 'trials',
      kills: 11,
      deaths: 8,
      assists: 5,
      won: false,
      snapshotId: SNAPSHOT_ID,
      snapshotConfidence: 'high',
      weaponKills: { 882778888: 7, 2563012876: 4 },
    },
    {
      activityId: 'tel-3',
      period: '2026-12-09T18:00:00Z',
      location: 'Javelin-4',
      activity: 'Trials of Osiris',
      estimatedGameMode: 'trials',
      kills: 16,
      deaths: 6,
      assists: 6,
      won: true,
      snapshotId: SNAPSHOT_ID,
      snapshotConfidence: 'high',
      weaponKills: { 882778888: 11, 2563012876: 5 },
    },
    {
      activityId: 'tel-4',
      period: '2026-12-10T18:00:00Z',
      location: 'Endless Vale',
      activity: 'Control',
      estimatedGameMode: 'control',
      kills: 20,
      deaths: 10,
      assists: 8,
      won: true,
      snapshotId: SNAPSHOT_ID,
      snapshotConfidence: 'high',
      weaponKills: { 882778888: 14, 2563012876: 6 },
    },
  ],
  snapshots: {
    [SNAPSHOT_ID]: {
      id: SNAPSHOT_ID,
      name: snapshot.name,
      kinetic: {
        itemHash: 882778888,
        name: 'Rose',
        icon: '/logo.svg',
        bucketHash: Number(KINETIC_BUCKET),
        itemTypeDisplayName: 'Hand Cannon',
        tierType: 5,
        traitPerks: [
          { hash: 3161816588, name: 'Slideshot', icon: '/logo.svg' },
        ],
      },
      energy: {
        itemHash: 2563012876,
        name: 'Matador 64',
        icon: '/logo.svg',
        bucketHash: Number(ENERGY_BUCKET),
        itemTypeDisplayName: 'Shotgun',
        tierType: 5,
      },
      exoticArmor: {
        itemHash: 4001,
        name: 'Wormhusk Crown',
        icon: '/logo.svg',
        bucketHash: Number(HELMET_BUCKET),
        itemTypeDisplayName: 'Helmet',
        tierType: 6,
      },
      subclass: {
        itemHash: 2240888816,
        name: 'Gunslinger',
        icon: '/logo.svg',
      },
    },
  },
  weapons: {
    882778888: {
      itemHash: 882778888,
      name: 'Rose',
      icon: '/logo.svg',
      bucketHash: Number(KINETIC_BUCKET),
      itemTypeDisplayName: 'Hand Cannon',
      tierType: 5,
    },
    2563012876: {
      itemHash: 2563012876,
      name: 'Matador 64',
      icon: '/logo.svg',
      bucketHash: Number(ENERGY_BUCKET),
      itemTypeDisplayName: 'Shotgun',
      tierType: 5,
    },
  },
};

const adaptiveFrame = { hash: 601, name: 'Adaptive Frame' };
const precisionFrame = { hash: 602, name: 'Precision Frame' };
const aggressiveFrame = { hash: 603, name: 'Aggressive Frame' };
const lightweightFrame = { hash: 604, name: 'Lightweight Frame' };
const frameLoadout = telemetry.snapshots[SNAPSHOT_ID];

function frameTelemetryMatches(snapshotId, count, kills, won) {
  return Array.from({ length: count }, (_, index) => ({
    ...telemetry.matches[0],
    activityId: `${snapshotId}-${index}`,
    period: new Date(Date.UTC(2026, 11, index + 1, 18)).toISOString(),
    snapshotId,
    kills,
    deaths: 10,
    won,
    weaponKills: undefined,
  }));
}

const frameTelemetry = {
  truncated: false,
  matches: [
    ...frameTelemetryMatches('adaptive-aggressive', 5, 7, false),
    ...frameTelemetryMatches('adaptive-lightweight', 5, 9, false),
    ...frameTelemetryMatches('precision', 3, 20, true),
    ...frameTelemetryMatches('exotic', 1, 3, false),
  ],
  snapshots: {
    'adaptive-aggressive': {
      ...frameLoadout,
      id: 'adaptive-aggressive',
      kinetic: { ...frameLoadout.kinetic, intrinsicFrame: adaptiveFrame },
      energy: { ...frameLoadout.energy, intrinsicFrame: aggressiveFrame },
      power: {
        itemHash: 9003,
        name: 'Heavy Machine Gun',
        itemTypeDisplayName: 'Machine Gun',
        tierType: 5,
        intrinsicFrame: { hash: 605, name: 'Heavy Burst' },
      },
    },
    'adaptive-lightweight': {
      ...frameLoadout,
      id: 'adaptive-lightweight',
      kinetic: { ...frameLoadout.kinetic, intrinsicFrame: adaptiveFrame },
      energy: {
        ...frameLoadout.energy,
        itemHash: 580961571,
        name: 'Prophet of Doom',
        intrinsicFrame: lightweightFrame,
      },
    },
    precision: {
      ...frameLoadout,
      id: 'precision',
      kinetic: {
        ...frameLoadout.kinetic,
        itemHash: 136123659,
        name: 'Posterity',
        intrinsicFrame: precisionFrame,
      },
      energy: { ...frameLoadout.energy, intrinsicFrame: adaptiveFrame },
    },
    exotic: {
      ...frameLoadout,
      id: 'exotic',
      kinetic: {
        ...frameLoadout.kinetic,
        itemHash: 347366834,
        name: 'Ace of Spades',
        tierType: 6,
        intrinsicFrame: { hash: 647617635, name: 'Memento Mori' },
      },
    },
  },
};

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'Content-Length': Buffer.byteLength(body),
  });
  res.end(body);
}

const libraryLoadouts = [
  {
    snapshot,
    games: 7,
    kineticType: 'Hand Cannon',
    energyType: 'Shotgun',
    kineticFrame: '601',
    energyFrame: '603',
  },
  {
    snapshot: {
      ...snapshot,
      id: 'snap-trials-precision',
      name: 'Trials Precision Scout',
      hash: 'smoke-hash-precision',
      createdAt: '2026-12-08T18:00:00Z',
    },
    games: 6,
    kineticType: 'Scout Rifle',
    energyType: 'Shotgun',
    kineticFrame: '602',
    energyFrame: '603',
  },
  {
    snapshot: {
      ...snapshot,
      id: 'snap-control-rose',
      name: 'Control Adaptive Rose',
      description: 'Control smoke fixture build',
      hash: 'smoke-hash-control',
      createdAt: '2026-12-05T18:00:00Z',
    },
    games: 2,
    kineticType: 'Hand Cannon',
    energyType: 'Fusion Rifle',
    kineticFrame: '601',
    energyFrame: '604',
  },
];

const comparisonVariant = {
  ...snapshot,
  id: 'snap-smoke-variant',
  name: 'Solar Rose · Edge Transit',
  hash: 'smoke-hash-variant',
  mergedFromIds: [],
  loadout: {
    ...snapshot.loadout,
    [POWER_BUCKET]: makeWeaponItem({
      itemHash: 3089417789,
      instanceId: 'inst-edge-transit',
      name: 'Edge Transit',
      itemType: 'Grenade Launcher',
      tierType: 5,
      tierTypeName: 'Legendary',
    }),
  },
};

const comparisonStats = {
  [SNAPSHOT_ID]: { matchesPlayed: 12, wins: 9, kills: 36, deaths: 18 },
  [comparisonVariant.id]: { matchesPlayed: 8, wins: 5, kills: 24, deaths: 16 },
};

const overviewComparisonLoadouts = [
  { snapshot, matchesPlayed: 12, kd: 2, winRate: 0.75 },
  {
    snapshot: {
      ...libraryLoadouts[1].snapshot,
      mergedFromIds: [],
      loadout: {
        ...snapshot.loadout,
        [KINETIC_BUCKET]: makeWeaponItem({
          itemHash: 3504336176,
          instanceId: 'inst-scout',
          name: 'Hung Jury SR4',
          itemType: 'Scout Rifle',
          tierType: 5,
          tierTypeName: 'Legendary',
        }),
      },
    },
    matchesPlayed: 10,
    kd: 1.5,
    winRate: 0.6,
  },
];

const sessionMatchSnapshot = overviewComparisonLoadouts[1].snapshot;
const [firstSessionMatch, secondMatch] = sessionDetail.matches;
const overviewScout = sessionMatchSnapshot.loadout[KINETIC_BUCKET];
const secondSessionMatch = {
  ...secondMatch,
  snapshotId: sessionMatchSnapshot.id,
  weaponKills: { [overviewScout.itemHash]: 8, 2563012876: 5 },
  precisionKills: { [overviewScout.itemHash]: 5, 2563012876: 0 },
};
const secondSessionLoadout = {
  ...sessionDetail.loadouts[SNAPSHOT_ID],
  id: sessionMatchSnapshot.id,
  name: sessionMatchSnapshot.name,
  weapons: sessionDetail.loadouts[SNAPSHOT_ID].weapons.map((weapon) =>
    weapon.bucketHash === Number(KINETIC_BUCKET)
      ? {
          ...weapon,
          itemHash: overviewScout.itemHash,
          instanceId: overviewScout.instanceId,
          name: overviewScout.name,
          itemTypeDisplayName: 'Scout Rifle',
        }
      : weapon,
  ),
};

function fixtureSessionActivity(match, build) {
  return {
    activity: {
      ...match,
      instanceId: match.activityId,
      description: match.activity,
      mode: match.activity,
      referenceId: 1,
      activityHash: 1,
    },
    teams: [
      { id: '1', teamName: 'Alpha', score: '5', standing: 'Victory' },
      { id: '2', teamName: 'Bravo', score: '3', standing: 'Defeat' },
    ],
    participants: [
      {
        userId: USER_ID,
        characterId: HUNTER_ID,
        membershipId: profile.membershipId,
        membershipType: 1,
        displayName: profile.displayName,
        displayNameCode: '1234',
        characterClass: 'Hunter',
        emblemIconUrl: '/logo.svg',
        lightLevel: 2010,
        teamId: '1',
        standing: 0,
        completed: true,
        score: { value: 5 },
        sessionId: SESSION_ID,
        snapshotId: build.id,
        confidenceLevel: 'high',
        performance: {
          playerStats: {
            kills: { value: match.kills },
            deaths: { value: match.deaths },
            assists: { value: match.assists },
          },
          weapons: {},
        },
      },
    ],
    snapshots: { [HUNTER_ID]: build },
    users: {},
  };
}

const libraryFrameNames = {
  601: 'Adaptive Frame',
  602: 'Precision Frame',
  603: 'Aggressive Frame',
  604: 'Lightweight Frame',
};
const libraryFrameSlots = ['kineticFrame', 'energyFrame'];
const libraryTypeSlots = ['kineticType', 'energyType'];
const libraryFilterSlots = [...libraryTypeSlots, ...libraryFrameSlots];

function getFixtureSnapshotLibrary(params) {
  const term = (params.get('search') ?? '').trim().toLowerCase();
  const minGames = Number(params.get('minimumGames') ?? 0);
  const breakdownType = (params.get('weaponType') ?? '').trim().toLowerCase();
  const breakdownFrame = (params.get('weaponFrame') ?? '').trim().toLowerCase();
  const matchesBreakdown = (item) => {
    if (!breakdownType) return true;
    return libraryTypeSlots.some((typeSlot, index) => {
      const frameSlot = libraryFrameSlots[index];
      const typeMatches = item[typeSlot].toLowerCase() === breakdownType;
      const frameName = (
        libraryFrameNames[item[frameSlot]] ?? ''
      ).toLowerCase();
      return typeMatches && (!breakdownFrame || frameName === breakdownFrame);
    });
  };
  const searchable = libraryLoadouts.filter(
    (item) =>
      item.games >= minGames &&
      `${item.snapshot.name} ${item.snapshot.description}`
        .toLowerCase()
        .includes(term) &&
      matchesBreakdown(item),
  );
  const matchesFilters = (item, ...excludedSlots) =>
    libraryFilterSlots.every(
      (slot) =>
        excludedSlots.includes(slot) ||
        !params.get(slot) ||
        item[slot] === params.get(slot),
    );
  const frameFacets = Object.fromEntries(
    libraryFrameSlots.map((slot) => {
      const counts = new Map();
      for (const item of searchable) {
        if (matchesFilters(item, slot)) {
          const frame = item[slot];
          counts.set(frame, (counts.get(frame) ?? 0) + 1);
        }
      }
      return [
        slot,
        Array.from(counts, ([value, count]) => ({
          value,
          label: libraryFrameNames[value],
          count,
        })),
      ];
    }),
  );
  const typeFacets = Object.fromEntries(
    libraryTypeSlots.map((slot) => {
      const counts = new Map();
      for (const item of searchable) {
        if (matchesFilters(item, slot)) {
          const type = item[slot];
          counts.set(type, (counts.get(type) ?? 0) + 1);
        }
      }
      return [
        slot,
        Array.from(counts, ([value, count]) => ({
          value,
          label: value,
          count,
        })),
      ];
    }),
  );
  const typeFrameFacets = Object.fromEntries(
    libraryTypeSlots.map((typeSlot, index) => {
      const frameSlot = libraryFrameSlots[index];
      const byType = new Map();
      for (const item of searchable) {
        if (!matchesFilters(item, typeSlot, frameSlot)) {
          continue;
        }
        const type = item[typeSlot];
        const frame = item[frameSlot];
        let entry = byType.get(type);
        if (!entry) {
          entry = { count: 0, frames: new Map() };
          byType.set(type, entry);
        }
        entry.count += 1;
        entry.frames.set(frame, (entry.frames.get(frame) ?? 0) + 1);
      }
      return [
        `${typeSlot}Frames`,
        Array.from(byType, ([type, entry]) => ({
          value: type,
          label: type,
          count: entry.count,
          frames: Array.from(entry.frames, ([frame, count]) => ({
            value: frame,
            label: libraryFrameNames[frame],
            count,
          })),
        })),
      ];
    }),
  );
  const sortSign = params.get('sortDir') === 'asc' ? 1 : -1;
  const items = searchable
    .filter((item) => matchesFilters(item))
    .map(({ snapshot }) => snapshot)
    .sort((a, b) => sortSign * a.createdAt.localeCompare(b.createdAt));
  const count = Number(params.get('count') ?? 10);
  const offset = Number(params.get('page') ?? 0) * count;
  return {
    items: items.slice(offset, offset + count),
    totalCount: items.length,
    unfilteredTotalCount: libraryLoadouts.length,
    facets: {
      kinetic: [],
      energy: [],
      power: [],
      powerType: [],
      exotic: [],
      perk: [],
      intrinsicFrame: [],
      powerFrame: [],
      powerTypeFrames: [],
      ...typeFacets,
      ...frameFacets,
      ...typeFrameFacets,
    },
  };
}

const archivedSnapshot = {
  ...snapshot,
  id: ARCHIVED_SNAPSHOT_ID,
  name: 'Solar Hunter – Edge Transit',
  mergedFromIds: undefined,
  mergedIntoId: SNAPSHOT_ID,
  loadout: {
    ...snapshot.loadout,
    [POWER_BUCKET]: makeWeaponItem({
      itemHash: 568611923,
      instanceId: 'inst-edge-transit',
      name: 'Edge Transit',
      itemType: 'Grenade Launcher',
      tierType: 5,
      tierTypeName: 'Legendary',
    }),
  },
};

const archivedSource = {
  snapshot: archivedSnapshot,
  mergedAt: '2026-12-17T15:00:00Z',
  sourcePostMergeMatches: 7,
  sourcePostMergeLastPlayedAt: '2026-12-26T12:00:00Z',
  primaryPostMergeMatches: 3,
  primaryPostMergeLastPlayedAt: '2026-12-23T12:00:00Z',
  outpacingPrimary: true,
  sourceLifetimeMatches: 16,
  primaryLifetimeMatches: 10,
  exoticArmorMatch: true,
  powerWeaponMatch: false,
  armorSetBonusMatch: true,
  statDiffs: { Mobility: 10 },
};

const mergedGroups = [
  {
    primary: snapshot,
    primaryLifetimeMatches: 10,
    totalBoundMatches: 32,
    hasPostMergeActivity: true,
    hasOutpacingSource: true,
    sources: [
      archivedSource,
      {
        ...archivedSource,
        snapshot: {
          ...snapshot,
          id: QUIET_SNAPSHOT_ID,
          name: 'Quiet Solar Hunter',
          mergedFromIds: undefined,
          mergedIntoId: SNAPSHOT_ID,
        },
        mergedAt: '2026-12-20T15:00:00Z',
        sourcePostMergeMatches: 0,
        sourcePostMergeLastPlayedAt: undefined,
        outpacingPrimary: false,
        sourceLifetimeMatches: 6,
        powerWeaponMatch: true,
        statDiffs: undefined,
      },
    ],
  },
];

export function createFixtureApiServer() {
  const unavailable = new Set();
  return http.createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://127.0.0.1');
    const pathname = url.pathname;

    if (pathname === '/ping') {
      return sendJson(res, 200, { ok: true });
    }

    if (pathname === '/login' && req.method === 'POST') {
      return sendJson(res, 200, {
        id: USER_ID,
        accessToken: 'smoke-access-token',
        tokenType: 'Bearer',
        expiresIn: 3600,
        refreshToken: 'smoke-refresh-token',
        refreshExpiresIn: 3600,
        membershipId: profile.membershipId,
        primaryMembershipId: profile.membershipId,
        timestamp: new Date().toISOString(),
      });
    }

    if (pathname === '/sessions') {
      const status = url.searchParams.get('status');
      if (status === 'pending') {
        return sendJson(res, 200, []);
      }
      return sendJson(res, 200, [completedSession]);
    }

    if (pathname === `/users/${USER_ID}`) {
      return sendJson(res, 200, profile);
    }

    if (pathname === `/users/${USER_ID}/sessions`) {
      return sendJson(res, 200, [completedSession]);
    }

    if (
      pathname === `/users/${USER_ID}/characters/${HUNTER_ID}/equipped-build`
    ) {
      return sendJson(res, 200, {
        checkedAt: firstSessionMatch.period,
        weapons: [
          {
            itemHash: '882778888',
            bucketHash: KINETIC_BUCKET,
            name: 'Rose',
            icon: '/logo.svg',
            isExotic: false,
          },
        ],
        exoticArmor: [],
      });
    }

    if (pathname === '/metrics/best-performing-loadouts') {
      return sendJson(res, 200, {
        items: overviewComparisonLoadouts.map(({ snapshot }) => snapshot),
        count: Object.fromEntries(
          overviewComparisonLoadouts.map(({ snapshot, matchesPlayed }) => [
            snapshot.id,
            matchesPlayed,
          ]),
        ),
        stats: Object.fromEntries(
          overviewComparisonLoadouts.map(({ snapshot, kd, winRate }) => [
            snapshot.id,
            { kd: { value: kd }, standing: { value: winRate } },
          ]),
        ),
      });
    }

    if (
      pathname ===
      `/users/${USER_ID}/characters/${HUNTER_ID}/loadout-comparison`
    ) {
      if (
        ![
          'Bearer smoke-access-token',
          'Bearer dev-local-access-token',
        ].includes(req.headers.authorization)
      ) {
        return sendJson(res, 401, { message: 'Unauthorized' });
      }
      const { matchesPlayed, kills, deaths, wins } =
        comparisonStats[comparisonVariant.id];
      const candidates = [
        ...overviewComparisonLoadouts,
        {
          snapshot: comparisonVariant,
          matchesPlayed,
          kd: kills / deaths,
          winRate: wins / matchesPlayed,
        },
      ];
      const items = [];
      const unavailableSnapshotIds = [];
      for (const id of url.searchParams
        .getAll('snapshotIds')
        .flatMap((ids) => ids.split(','))) {
        const item = candidates.find(
          ({ snapshot }) => snapshot.id === id && !unavailable.has(id),
        );
        if (item) items.push(item);
        else unavailableSnapshotIds.push(id);
      }
      return sendJson(res, 200, {
        items,
        unavailableSnapshotIds,
        splits: items.map(({ snapshot, matchesPlayed, kd, winRate }) => ({
          snapshotId: snapshot.id,
          map: 'Javelin-4',
          gameMode: 'trials',
          fireteamContext: 'solo',
          matchesPlayed,
          wins: Math.round(matchesPlayed * winRate),
          kills: matchesPlayed * 10 * kd,
          deaths: matchesPlayed * 10,
        })),
      });
    }

    if (pathname === `/sessions/${SESSION_ID}`) {
      return sendJson(res, 200, completedSession);
    }

    if (pathname === `/sessions/${SESSION_ID}/detail`) {
      return sendJson(res, 200, {
        ...sessionDetail,
        matches: [firstSessionMatch, secondSessionMatch],
        loadouts: {
          ...sessionDetail.loadouts,
          [sessionMatchSnapshot.id]: secondSessionLoadout,
        },
        weaponMetadata: {
          ...sessionDetail.weaponMetadata,
          [overviewScout.itemHash]: {
            name: overviewScout.name,
            icon: '/logo.svg',
            itemTypeDisplayName: 'Scout Rifle',
            tierType: 5,
          },
        },
      });
    }

    if (pathname === `/activities/${firstSessionMatch.activityId}`) {
      return sendJson(
        res,
        200,
        fixtureSessionActivity(firstSessionMatch, snapshot),
      );
    }

    if (pathname === `/activities/${secondSessionMatch.activityId}`) {
      return sendJson(
        res,
        200,
        fixtureSessionActivity(secondSessionMatch, sessionMatchSnapshot),
      );
    }

    if (pathname === '/snapshots') {
      const library = getFixtureSnapshotLibrary(url.searchParams);
      return sendJson(res, 200, {
        ...library,
        items: library.items.filter(({ id }) => !unavailable.has(id)),
        mergedGroupCount:
          url.searchParams.get('characterId') === HUNTER_ID ? 1 : 0,
      });
    }

    if (
      pathname === `/users/${USER_ID}/characters/${HUNTER_ID}/merged-loadouts`
    ) {
      if (!req.headers.authorization?.startsWith('Bearer ')) {
        return sendJson(res, 401, { message: 'Authentication required' });
      }
      return sendJson(res, 200, { groups: mergedGroups });
    }

    if (pathname === `/snapshots/${ARCHIVED_SNAPSHOT_ID}`) {
      return sendJson(res, 200, archivedSnapshot);
    }

    if (pathname === `/snapshots/${SNAPSHOT_ID}/sessions`) {
      return sendJson(res, 200, { items: [], loadoutStats: {} });
    }

    if (pathname === `/snapshots/${SNAPSHOT_ID}`) {
      if (req.method === 'DELETE') {
        unavailable.add(SNAPSHOT_ID);
        res.writeHead(204).end();
        return;
      }
      return sendJson(res, 200, snapshot);
    }

    if (
      pathname === `/snapshots/${SNAPSHOT_ID}/merge` &&
      req.method === 'POST'
    ) {
      unavailable.add(comparisonVariant.id);
      return sendJson(res, 200, true);
    }

    if (pathname === `/snapshots/${DELETED_SNAPSHOT_ID}`) {
      return sendJson(res, 404, { message: 'Snapshot not found' });
    }

    if (pathname === `/snapshots/${MISSING_TELEMETRY_SNAPSHOT_ID}`) {
      return sendJson(res, 200, {
        ...snapshot,
        id: MISSING_TELEMETRY_SNAPSHOT_ID,
        name: 'Loadout with Missing Telemetry',
      });
    }

    if (pathname === `/snapshots/${MISSING_TELEMETRY_SNAPSHOT_ID}/sessions`) {
      return sendJson(res, 200, { items: [], loadoutStats: {} });
    }

    if (pathname === `/snapshots/${SNAPSHOT_ID}/similar`) {
      if (!unavailable.has(comparisonVariant.id)) {
        return sendJson(res, 200, {
          target: snapshot,
          items: [
            {
              snapshot: comparisonVariant,
              tier: 'high',
              exoticArmorMatch: true,
              powerWeaponMatch: false,
            },
          ],
          stats: Object.fromEntries(
            Object.entries(comparisonStats).map(
              ([id, { kills, deaths, wins, matchesPlayed }]) => [
                id,
                {
                  kills: { value: kills },
                  deaths: { value: deaths },
                  standing: { value: wins / matchesPlayed },
                },
              ],
            ),
          ),
          count: { [SNAPSHOT_ID]: 12, [comparisonVariant.id]: 8 },
        });
      }
      return sendJson(res, 200, {
        target: snapshot,
        items: [],
        stats: {},
        count: {},
      });
    }

    if (pathname === `/users/${USER_ID}/characters/${HUNTER_ID}/telemetry`) {
      const snapshotId = url.searchParams.get('snapshotId');
      if (snapshotId === DELETED_SNAPSHOT_ID) {
        return sendJson(res, 404, { message: 'Snapshot not found' });
      }
      if (snapshotId === MISSING_TELEMETRY_SNAPSHOT_ID) {
        return sendJson(res, 404, { message: 'Loadout telemetry not found' });
      }
      return sendJson(res, 200, telemetry);
    }

    if (pathname === `/users/${USER_ID}/characters/${WARLOCK_ID}/telemetry`) {
      return sendJson(res, 200, frameTelemetry);
    }

    if (pathname === `/users/${USER_ID}/characters/${HUNTER_ID}/baseline`) {
      return sendJson(res, 200, {
        matchesPlayed: 4,
        kd: 1.97,
        winRate: 0.75,
      });
    }

    console.error(`[fixture-api] 404 ${pathname}`);
    return sendJson(res, 404, {
      message: `Unhandled smoke fixture path: ${pathname}`,
    });
  });
}

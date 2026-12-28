import { describe, expect, it } from 'vitest';
import type { CharacterSnapshot, ItemSnapshot, Loadout } from '~/api';
import {
  getExoticCatalystState,
  isEnhancedWeapon,
} from '~/lib/weapon-enhancement';
import {
  makeBaseItemInfo,
  makeSnapshot as makeBaseSnapshot,
  makeItemProperties,
  makeItemSnapshot,
  makeSimilarSnapshot,
} from '~/test/loadout-fixtures';

import {
  CHEST_BUCKET,
  CLASS_ARMOR_BUCKET,
  type DimApiLoadout,
  ENERGY_BUCKET,
  GAUNTLETS_BUCKET,
  HELMET_BUCKET,
  type ItemSnapshotWithLegacyProps,
  KINETIC_BUCKET,
  LEG_BUCKET,
  POWER_BUCKET,
  SUBCLASS_BUCKET,
  buildDimLoadoutUrl,
  buildDimSearchQuery,
  slimSimilarSnapshotPage,
  slimSnapshotForCard,
} from './use-loadout';

function makeItem(
  itemHash: number,
  instanceId = '',
  detailsInstanceId?: string,
): ItemSnapshot {
  const hash = BigInt(itemHash);
  const name = `Item ${itemHash}`;
  return makeItemSnapshot({
    itemHash: hash,
    instanceId,
    name,
    bucketHash: 0n,
    details: makeItemProperties({
      baseInfo: makeBaseItemInfo({
        bucketHash: 0n,
        icon: '',
        instanceId: detailsInstanceId ?? instanceId,
        itemHash: hash,
        itemTypeAndTierDisplayName: '',
        itemTypeDisplayName: '',
        name,
        tierType: 5,
        tierTypeName: 'Legendary',
      }),
    }),
  });
}

describe('buildDimSearchQuery', () => {
  it('returns an empty string when loadout is undefined or empty', () => {
    expect(buildDimSearchQuery(undefined)).toBe('');
    expect(buildDimSearchQuery({})).toBe('');
  });

  it('extracts valid instanceIds for all 3 weapon buckets and 5 armor buckets in order and ignores subclass', () => {
    const loadout: Loadout = {
      [SUBCLASS_BUCKET]: makeItem(3284755031, '9999999999999999999'),
      [CLASS_ARMOR_BUCKET]: makeItem(1008, '6917530200000000008'),
      [LEG_BUCKET]: makeItem(1007, '6917530200000000007'),
      [CHEST_BUCKET]: makeItem(1006, '6917530200000000006'),
      [GAUNTLETS_BUCKET]: makeItem(1005, '6917530200000000005'),
      [HELMET_BUCKET]: makeItem(1004, '6917530200000000004'),
      [POWER_BUCKET]: makeItem(1003, '6917530200000000003'),
      [ENERGY_BUCKET]: makeItem(1002, '6917530200000000002'),
      [KINETIC_BUCKET]: makeItem(1001, '6917530200000000001'),
    };

    expect(buildDimSearchQuery(loadout)).toBe(
      [
        "(id:'6917530200000000001')",
        "(id:'6917530200000000002')",
        "(id:'6917530200000000003')",
        "(id:'6917530200000000004')",
        "(id:'6917530200000000005')",
        "(id:'6917530200000000006')",
        "(id:'6917530200000000007')",
        "(id:'6917530200000000008')",
      ].join(' OR '),
    );
  });

  it('filters out empty strings, "0", and fallback values equal to String(item.itemHash)', () => {
    const loadout: Loadout = {
      [KINETIC_BUCKET]: makeItem(1111, ''),
      [ENERGY_BUCKET]: makeItem(2222, '0', '0'),
      [POWER_BUCKET]: makeItem(3333, '3333', '3333'),
      [HELMET_BUCKET]: makeItem(4444, '6917530200672292224'),
    };

    expect(buildDimSearchQuery(loadout)).toBe("(id:'6917530200672292224')");
  });

  it('uses effectiveInstanceId when top-level instanceId falls back to itemHash', () => {
    const legacyArmorItem: ItemSnapshotWithLegacyProps = {
      ...makeItem(5555, '5555', '5555'),
      itemProperties: {
        baseInfo: {
          instanceId: '6917530199974468997',
        },
      },
    };

    const loadout: Loadout = {
      [KINETIC_BUCKET]: makeItem(1111, '1111', '6917530200672292224'),
      [HELMET_BUCKET]: legacyArmorItem,
    };

    expect(buildDimSearchQuery(loadout)).toBe(
      "(id:'6917530200672292224') OR (id:'6917530199974468997')",
    );
  });
});

function parseDimLoadoutUrl(url: string | null): DimApiLoadout {
  expect(url).not.toBeNull();
  const parsed = new URL(url!);
  expect(parsed.origin).toBe('https://app.destinyitemmanager.com');
  expect(parsed.pathname).toBe('/loadouts');
  const encoded = parsed.searchParams.get('loadout');
  expect(encoded).toBeTruthy();
  return JSON.parse(encoded!) as DimApiLoadout;
}

function makeSnapshot(
  loadout: Loadout,
  overrides: Partial<CharacterSnapshot> = {},
): CharacterSnapshot {
  return makeBaseSnapshot({
    name: 'Trials Precision Build',
    description: 'High impact pulse + sidearm',
    loadout,
    ...overrides,
  });
}

describe('buildDimLoadoutUrl', () => {
  it('returns null when snapshot is missing, loadout is empty, or no valid item hashes exist', () => {
    expect(buildDimLoadoutUrl({ snapshot: undefined })).toBeNull();
    expect(buildDimLoadoutUrl({ snapshot: null })).toBeNull();
    expect(buildDimLoadoutUrl({ snapshot: makeSnapshot({}) })).toBeNull();
    expect(
      buildDimLoadoutUrl({
        snapshot: makeSnapshot({
          [KINETIC_BUCKET]: makeItem(0, '6917530200000000001'),
        }),
      }),
    ).toBeNull();
  });

  it('builds a valid DIM URL with all 3 weapons, 5 armor pieces, subclass, metadata, and class mapping', () => {
    const loadout: Loadout = {
      [KINETIC_BUCKET]: makeItem(1001, '6917530200000000001'),
      [ENERGY_BUCKET]: makeItem(1002, '6917530200000000002'),
      [POWER_BUCKET]: makeItem(1003, '6917530200000000003'),
      [HELMET_BUCKET]: makeItem(1004, '6917530200000000004'),
      [GAUNTLETS_BUCKET]: makeItem(1005, '6917530200000000005'),
      [CHEST_BUCKET]: makeItem(1006, '6917530200000000006'),
      [LEG_BUCKET]: makeItem(1007, '6917530200000000007'),
      [CLASS_ARMOR_BUCKET]: makeItem(1008, '6917530200000000008'),
      [SUBCLASS_BUCKET]: makeItem(2240888816, '6917529759372517206'),
    };

    const payload = parseDimLoadoutUrl(
      buildDimLoadoutUrl({
        snapshot: makeSnapshot(loadout),
        characterClass: 'Hunter',
      }),
    );

    expect(payload).toEqual({
      id: 'onetrick',
      name: 'Trials Precision Build',
      notes: 'High impact pulse + sidearm',
      classType: 1,
      clearSpace: false,
      equipped: [
        { id: '6917530200000000001', hash: 1001 },
        { id: '6917530200000000002', hash: 1002 },
        { id: '6917530200000000003', hash: 1003 },
        { id: '6917530200000000004', hash: 1004 },
        { id: '6917530200000000005', hash: 1005 },
        { id: '6917530200000000006', hash: 1006 },
        { id: '6917530200000000007', hash: 1007 },
        { id: '6917530200000000008', hash: 1008 },
        { id: '0', hash: 2240888816 },
      ],
      unequipped: [],
    });
  });

  it('maps Titan -> 0, Hunter -> 1, Warlock -> 2, and unknown/missing classes -> 3', () => {
    const snapshot = makeSnapshot({
      [KINETIC_BUCKET]: makeItem(1001, '6917530200000000001'),
    });

    expect(
      parseDimLoadoutUrl(
        buildDimLoadoutUrl({ snapshot, characterClass: 'Titan' }),
      ).classType,
    ).toBe(0);
    expect(
      parseDimLoadoutUrl(
        buildDimLoadoutUrl({ snapshot, characterClass: '  hunter ' }),
      ).classType,
    ).toBe(1);
    expect(
      parseDimLoadoutUrl(
        buildDimLoadoutUrl({ snapshot, characterClass: 'WARLOCK' }),
      ).classType,
    ).toBe(2);
    expect(
      parseDimLoadoutUrl(
        buildDimLoadoutUrl({ snapshot, characterClass: 'Unknown' }),
      ).classType,
    ).toBe(3);
    expect(parseDimLoadoutUrl(buildDimLoadoutUrl({ snapshot })).classType).toBe(
      3,
    );
  });

  it('falls back to "1 Trick Loadout" when name is blank and omits empty notes', () => {
    const snapshot = makeSnapshot(
      { [KINETIC_BUCKET]: makeItem(1001, '6917530200000000001') },
      { name: '   ', description: '   ' },
    );

    const payload = parseDimLoadoutUrl(buildDimLoadoutUrl({ snapshot }));
    expect(payload.name).toBe('1 Trick Loadout');
    expect('notes' in payload).toBe(false);
  });

  it('uses "0" for uninstanced, hash-fallback, or non-numeric IDs, and exports only weapon hashes for viewers', () => {
    const loadout: Loadout = {
      [KINETIC_BUCKET]: makeItem(1001, '6917530200000000001'),
      [ENERGY_BUCKET]: makeItem(1002, ''),
      [POWER_BUCKET]: makeItem(1003, '1003', '1003'),
      [HELMET_BUCKET]: makeItem(1004, 'inst-not-numeric'),
    };
    const snapshot = makeSnapshot(loadout);

    const ownerPayload = parseDimLoadoutUrl(
      buildDimLoadoutUrl({ snapshot, isOwner: true }),
    );
    expect(ownerPayload.equipped).toEqual([
      { id: '6917530200000000001', hash: 1001 },
      { id: '0', hash: 1002 },
      { id: '0', hash: 1003 },
      { id: '0', hash: 1004 },
    ]);

    const viewerPayload = parseDimLoadoutUrl(
      buildDimLoadoutUrl({
        snapshot,
        isOwner: false,
        characterClass: 'Hunter',
      }),
    );
    expect(viewerPayload.equipped).toEqual([
      { id: '0', hash: 1001 },
      { id: '0', hash: 1002 },
      { id: '0', hash: 1003 },
    ]);
    expect(viewerPayload.parameters).toBeUndefined();
  });

  it('carries Exotic armor, active set bonus thresholds, mods, and subclass sockets into shared templates', () => {
    const exotic = makeItem(1005, '6917530200000000005');
    exotic.details.baseInfo.tierType = 6;
    const helmet = makeItem(1004, '6917530200000000004');
    helmet.details.sockets = [
      {
        plugHash: 987,
        name: 'Targeting',
        description: '',
        itemTypeDisplayName: 'Helmet Armor Mod',
        isEnabled: true,
        isVisible: true,
      },
    ];
    const subclass = makeItem(1006);
    subclass.details.sockets = [
      {
        plugHash: 678,
        name: 'Grenade',
        description: '',
        itemTypeDisplayName: 'Grenade Ability',
        isEnabled: true,
        isVisible: true,
      },
    ];
    const snapshot = {
      ...makeSnapshot({
        [HELMET_BUCKET]: helmet,
        [CHEST_BUCKET]: exotic,
        [SUBCLASS_BUCKET]: subclass,
      }),
      armorSetBonuses: [
        { setHash: 123n, setName: 'First', activeCount: 3, activePerks: [] },
        { setHash: 456n, setName: 'Second', activeCount: 5, activePerks: [] },
        { setHash: 789n, setName: 'Inactive', activeCount: 1, activePerks: [] },
      ],
    };

    const template = parseDimLoadoutUrl(
      buildDimLoadoutUrl({
        snapshot,
        isOwner: false,
        characterClass: 'Hunter',
      }),
    );
    expect(template.equipped).toEqual([
      { id: '0', hash: 1006, socketOverrides: { 4: 678 } },
    ]);
    expect(template.parameters).toEqual({
      autoStatMods: false,
      exoticArmorHash: 1005,
      setBonuses: { 123: 2, 456: 4 },
      mods: [987],
    });
    expect(
      parseDimLoadoutUrl(buildDimLoadoutUrl({ snapshot })).parameters,
    ).toEqual({ mods: [987] });
  });

  it('hides shared templates when the snapshot character class is unavailable', () => {
    const snapshot = makeSnapshot({ [KINETIC_BUCKET]: makeItem(1001) });
    expect(buildDimLoadoutUrl({ snapshot, isOwner: false })).toBeNull();
    expect(
      buildDimLoadoutUrl({
        snapshot,
        isOwner: false,
        characterClass: 'Unknown',
      }),
    ).toBeNull();
    expect(buildDimLoadoutUrl({ snapshot, isOwner: true })).not.toBeNull();
  });

  it('extracts active armor mod hashes across armor buckets while preserving duplicates and excluding empty, disabled, hidden, non-mod, and weapon mod sockets', () => {
    const kinetic = makeItem(1001, '6917530200000000001');
    kinetic.details.sockets = [
      {
        plugHash: 1588595445,
        name: 'Counterbalance Stock',
        description: '',
        isEnabled: true,
        isVisible: true,
        itemTypeDisplayName: 'Weapon Mod',
      },
    ];

    const helmet = makeItem(1004, '6917530200000000004');
    helmet.details.sockets = [
      {
        plugHash: 1180408010,
        name: 'Health Mod',
        description: '',
        isEnabled: true,
        isVisible: true,
        itemTypeDisplayName: 'General Armor Mod',
      },
      {
        plugHash: 1589556860,
        name: 'Void Targeting',
        description: '',
        isEnabled: true,
        isVisible: true,
        itemTypeDisplayName: 'Helmet Armor Mod',
      },
      {
        plugHash: 1078080765,
        name: 'Empty Mod Socket',
        description: '',
        isEnabled: true,
        isVisible: true,
        itemTypeDisplayName: 'Helmet Armor Mod',
      },
      {
        plugHash: 2689748170,
        name: 'Shader',
        description: '',
        isEnabled: true,
        isVisible: true,
        itemTypeDisplayName: 'Shader',
      },
      {
        plugHash: 999999,
        name: 'Disabled Mod',
        description: '',
        isEnabled: false,
        isVisible: true,
        itemTypeDisplayName: 'Helmet Armor Mod',
      },
      {
        plugHash: 888888,
        name: 'Hidden Mod',
        description: '',
        isEnabled: true,
        isVisible: false,
        itemTypeDisplayName: 'Helmet Armor Mod',
      },
    ];

    const legs = makeItem(1007, '6917530200000000007');
    legs.details.sockets = [
      {
        plugHash: 1180408010,
        name: 'Health Mod',
        description: '',
        isEnabled: true,
        isVisible: true,
        itemTypeDisplayName: 'General Armor Mod',
      },
      {
        plugHash: 4087056174,
        name: 'Recuperation',
        description: '',
        isEnabled: true,
        isVisible: true,
        itemTypeDisplayName: 'Leg Armor Mod',
      },
    ];

    const payload = parseDimLoadoutUrl(
      buildDimLoadoutUrl({
        snapshot: makeSnapshot({
          [KINETIC_BUCKET]: kinetic,
          [HELMET_BUCKET]: helmet,
          [LEG_BUCKET]: legs,
        }),
        characterClass: 'Hunter',
      }),
    );

    expect(payload.parameters).toEqual({
      mods: [1180408010, 1589556860, 1180408010, 4087056174],
    });
  });

  it('includes socketOverrides for standard 3.0 subclass abilities, aspects (5-6), and fragments (7-12) while skipping empty/disabled slots', () => {
    const gunslinger = makeItem(2240888816, '6917529759372517206');
    gunslinger.details.sockets = [
      {
        plugHash: 3636300852,
        name: "Acrobat's Dodge",
        description: '',
        isEnabled: true,
        isVisible: true,
        itemTypeDisplayName: 'Class Ability',
      },
      {
        plugHash: 1128768655,
        name: 'Strafe Jump',
        description: '',
        isEnabled: true,
        isVisible: true,
        itemTypeDisplayName: 'Movement Ability',
      },
      {
        plugHash: 375052471,
        name: 'Blade Barrage',
        description: '',
        isEnabled: true,
        isVisible: true,
        itemTypeDisplayName: 'Super Ability',
      },
      {
        plugHash: 4016776973,
        name: 'Proximity Explosive Knife',
        description: '',
        isEnabled: true,
        isVisible: true,
        itemTypeDisplayName: 'Solar Melee',
      },
      {
        plugHash: 2946990961,
        name: 'Tripmine Grenade',
        description: '',
        isEnabled: true,
        isVisible: true,
        itemTypeDisplayName: 'Solar Grenade',
      },
      {
        plugHash: 3066103999,
        name: 'On Your Mark',
        description: '',
        isEnabled: true,
        isVisible: true,
        itemTypeDisplayName: 'Solar Aspect',
      },
      {
        plugHash: 3066103997,
        name: 'Crackshot',
        description: '',
        isEnabled: true,
        isVisible: true,
        itemTypeDisplayName: 'Solar Aspect',
      },
      {
        plugHash: 1051276351,
        name: 'Ember of Searing',
        description: '',
        isEnabled: true,
        isVisible: true,
        itemTypeDisplayName: 'Solar Fragment',
      },
      {
        plugHash: 362132295,
        name: 'Ember of Beams',
        description: '',
        isEnabled: true,
        isVisible: true,
        itemTypeDisplayName: 'Solar Fragment',
      },
      {
        plugHash: 4180586737,
        name: 'Ember of Mercy',
        description: '',
        isEnabled: true,
        isVisible: true,
        itemTypeDisplayName: 'Solar Fragment',
      },
      {
        plugHash: 424005861,
        name: 'Empty Fragment Socket',
        description: '',
        isEnabled: true,
        isVisible: true,
        itemTypeDisplayName: 'Solar Fragment',
      },
      {
        plugHash: 424005861,
        name: 'Empty Fragment Socket',
        description: '',
        isEnabled: false,
        isVisible: true,
        itemTypeDisplayName: '',
      },
    ];

    const payload = parseDimLoadoutUrl(
      buildDimLoadoutUrl({
        snapshot: makeSnapshot({ [SUBCLASS_BUCKET]: gunslinger }),
        characterClass: 'Hunter',
      }),
    );

    expect(payload.equipped).toEqual([
      {
        id: '0',
        hash: 2240888816,
        socketOverrides: {
          0: 3636300852,
          1: 1128768655,
          2: 375052471,
          3: 4016776973,
          4: 2946990961,
          5: 3066103999,
          6: 3066103997,
          7: 1051276351,
          8: 362132295,
          9: 4180586737,
        },
      },
    ]);
  });

  it('maps Prismatic subclass socketOverrides with Transcendence (5), Prismatic Grenade (6), aspects (7-8), and fragments (9-14)', () => {
    const prismaticHunter = makeItem(4282591831, '6917529759372517999');
    prismaticHunter.details.sockets = [
      {
        plugHash: 2711519340,
        name: "Gambler's Dodge",
        description: '',
        isEnabled: true,
        isVisible: true,
        itemTypeDisplayName: 'Class Ability',
      },
      {
        plugHash: 1588878496,
        name: 'Blink',
        description: '',
        isEnabled: true,
        isVisible: true,
        itemTypeDisplayName: 'Movement Ability',
      },
      {
        plugHash: 2370269388,
        name: "Storm's Edge",
        description: '',
        isEnabled: true,
        isVisible: true,
        itemTypeDisplayName: 'Arc Super | Light Ability',
      },
      {
        plugHash: 2657901006,
        name: 'Withering Blade',
        description: '',
        isEnabled: true,
        isVisible: true,
        itemTypeDisplayName: 'Stasis Melee | Darkness Ability',
      },
      {
        plugHash: 1225978592,
        name: 'Grapple',
        description: '',
        isEnabled: true,
        isVisible: true,
        itemTypeDisplayName: 'Strand Grenade | Darkness Ability',
      },
      {
        plugHash: 1190101211,
        name: 'Transcendence',
        description: '',
        isEnabled: true,
        isVisible: true,
        itemTypeDisplayName: 'Utility Ability',
      },
      {
        plugHash: 1005476557,
        name: 'Hailfire Spike',
        description: '',
        isEnabled: true,
        isVisible: true,
        itemTypeDisplayName: 'Prismatic Grenade',
      },
      {
        plugHash: 2835214902,
        name: "Winter's Shroud",
        description: '',
        isEnabled: true,
        isVisible: true,
        itemTypeDisplayName: 'Stasis Aspect | Darkness Ability',
      },
      {
        plugHash: 2835214897,
        name: 'Threaded Specter',
        description: '',
        isEnabled: true,
        isVisible: true,
        itemTypeDisplayName: 'Strand Aspect | Darkness Ability',
      },
      {
        plugHash: 2626922122,
        name: 'Facet of Hope',
        description: '',
        isEnabled: true,
        isVisible: true,
        itemTypeDisplayName: 'Prismatic Fragment',
      },
      {
        plugHash: 2626922124,
        name: 'Facet of Courage',
        description: '',
        isEnabled: true,
        isVisible: true,
        itemTypeDisplayName: 'Prismatic Fragment',
      },
      {
        plugHash: 2626922126,
        name: 'Facet of Dawn',
        description: '',
        isEnabled: true,
        isVisible: true,
        itemTypeDisplayName: 'Prismatic Fragment',
      },
      {
        plugHash: 124726496,
        name: 'Facet of Blessing',
        description: '',
        isEnabled: true,
        isVisible: true,
        itemTypeDisplayName: 'Prismatic Fragment',
      },
      {
        plugHash: 124726499,
        name: 'Facet of Ruin',
        description: '',
        isEnabled: true,
        isVisible: true,
        itemTypeDisplayName: 'Prismatic Fragment',
      },
      {
        plugHash: 124726502,
        name: 'Facet of Sacrifice',
        description: '',
        isEnabled: true,
        isVisible: true,
        itemTypeDisplayName: 'Prismatic Fragment',
      },
    ];

    const payload = parseDimLoadoutUrl(
      buildDimLoadoutUrl({
        snapshot: makeSnapshot({ [SUBCLASS_BUCKET]: prismaticHunter }),
        characterClass: 'Hunter',
      }),
    );

    expect(payload.equipped).toEqual([
      {
        id: '0',
        hash: 4282591831,
        socketOverrides: {
          0: 2711519340,
          1: 1588878496,
          2: 2370269388,
          3: 2657901006,
          4: 1225978592,
          5: 1190101211,
          6: 1005476557,
          7: 2835214902,
          8: 2835214897,
          9: 2626922122,
          10: 2626922124,
          11: 2626922126,
          12: 124726496,
          13: 124726499,
          14: 124726502,
        },
      },
    ]);
  });

  it('maps sparse subclass sockets to their canonical Bungie socket index instead of raw array position', () => {
    const slimSubclass = makeItem(2240888816, '6917529759372517206');
    slimSubclass.details.sockets = [
      {
        plugHash: 375052471,
        name: 'Blade Barrage',
        description: '',
        isEnabled: true,
        isVisible: true,
        itemTypeDisplayName: 'Super Ability',
      },
    ];

    const payload = parseDimLoadoutUrl(
      buildDimLoadoutUrl({
        snapshot: makeSnapshot({ [SUBCLASS_BUCKET]: slimSubclass }),
        characterClass: 'Hunter',
      }),
    );

    expect(payload.equipped).toEqual([
      {
        id: '0',
        hash: 2240888816,
        socketOverrides: {
          2: 375052471,
        },
      },
    ]);
  });
});

describe('slimSnapshotForCard & slimSimilarSnapshotPage', () => {
  it('preserves a single minimal enhanced socket on enhanced weapons while stripping non-enhanced sockets', () => {
    const enhancedKinetic = makeItem(1001, '6917530200000000001');
    enhancedKinetic.details.baseInfo.bucketHash = BigInt(KINETIC_BUCKET);
    enhancedKinetic.details.sockets = [
      {
        plugHash: 11,
        name: 'Smallbore',
        description: 'Verbose barrel description',
        icon: '/smallbore.png',
        isEnabled: true,
        isVisible: true,
        itemTypeDisplayName: 'Barrel',
      },
      {
        plugHash: 12,
        name: 'Slideshot',
        description: 'Verbose enhanced perk description',
        icon: '/slideshot.png',
        isEnabled: true,
        isVisible: true,
        itemTypeDisplayName: 'Enhanced Trait',
        itemTypeTieredDisplayName: 'Common Enhanced Trait',
      },
      {
        plugHash: 13,
        name: 'Opening Shot',
        description: 'Another enhanced perk description',
        icon: '/opening-shot.png',
        isEnabled: true,
        isVisible: true,
        itemTypeDisplayName: 'Enhanced Trait',
        itemTypeTieredDisplayName: 'Common Enhanced Trait',
      },
    ];

    const baseEnergy = makeItem(1002, '6917530200000000002');
    baseEnergy.details.baseInfo.bucketHash = BigInt(ENERGY_BUCKET);
    baseEnergy.details.sockets = [
      {
        plugHash: 21,
        name: 'Threat Detector',
        description: 'Base perk description',
        icon: '/td.png',
        isEnabled: true,
        isVisible: true,
        itemTypeDisplayName: 'Trait',
      },
    ];

    const exoticArmor = makeItem(1004, '6917530200000000004');
    exoticArmor.details.baseInfo.bucketHash = BigInt(HELMET_BUCKET);
    exoticArmor.details.baseInfo.tierType = 6;
    exoticArmor.details.baseInfo.tierTypeName = 'Exotic';
    exoticArmor.details.sockets = [
      {
        plugHash: 41,
        name: 'Tier 5 Upgrade',
        description: 'Armor tier',
        icon: '/tier5.png',
        isEnabled: true,
        isVisible: false,
        itemTypeDisplayName: '',
      },
    ];

    const snapshot = makeSnapshot(
      {
        [KINETIC_BUCKET]: enhancedKinetic,
        [ENERGY_BUCKET]: baseEnergy,
        [HELMET_BUCKET]: exoticArmor,
      },
      {
        id: 'snap-1',
        name: 'Enhanced Loadout',
      },
    );

    const slimmed = slimSnapshotForCard(snapshot);
    const slimKinetic = slimmed.loadout?.[KINETIC_BUCKET];
    const slimEnergy = slimmed.loadout?.[ENERGY_BUCKET];
    const slimArmor = slimmed.loadout?.[HELMET_BUCKET];

    expect(slimKinetic?.details?.sockets).toEqual([
      {
        plugHash: 12,
        name: 'Slideshot',
        description: '',
        icon: '',
        isEnabled: true,
        isVisible: true,
        itemTypeDisplayName: 'Enhanced Trait',
        itemTypeTieredDisplayName: 'Common Enhanced Trait',
      },
    ]);
    expect(isEnhancedWeapon(slimKinetic)).toBe(true);

    expect(slimEnergy?.details?.sockets).toEqual([]);
    expect(isEnhancedWeapon(slimEnergy)).toBe(false);

    expect(slimArmor?.details?.sockets).toEqual([]);
    expect(isEnhancedWeapon(slimArmor)).toBe(false);

    const similarPage = slimSimilarSnapshotPage({
      target: snapshot,
      items: [makeSimilarSnapshot({ snapshot })],
    });

    expect(isEnhancedWeapon(similarPage.target.loadout?.[KINETIC_BUCKET])).toBe(
      true,
    );
    expect(
      isEnhancedWeapon(similarPage.items[0].snapshot.loadout?.[KINETIC_BUCKET]),
    ).toBe(true);
  });

  it('preserves minimal active and empty Exotic catalyst marker sockets in slimmed snapshots', () => {
    const activeCatalystExotic = makeItem(2001, '6917530200000000011');
    activeCatalystExotic.details.baseInfo.bucketHash = BigInt(KINETIC_BUCKET);
    activeCatalystExotic.details.baseInfo.tierType = 6;
    activeCatalystExotic.details.baseInfo.tierTypeName = 'Exotic';
    activeCatalystExotic.details.sockets = [
      {
        plugHash: 101,
        name: 'Memento Mori',
        description: 'Intrinsic perk',
        icon: '/intrinsic.png',
        isEnabled: true,
        isVisible: true,
        itemTypeDisplayName: 'Intrinsic',
      },
      {
        plugHash: 3947093900,
        name: 'Ace of Spades Catalyst',
        description: 'Verbose catalyst description',
        icon: '/ace-catalyst.png',
        isEnabled: true,
        isVisible: true,
        itemTypeDisplayName: '',
      },
    ];

    const emptyCatalystExotic = makeItem(2002, '6917530200000000012');
    emptyCatalystExotic.details.baseInfo.bucketHash = BigInt(POWER_BUCKET);
    emptyCatalystExotic.details.baseInfo.tierType = 6;
    emptyCatalystExotic.details.baseInfo.tierTypeName = 'Exotic';
    emptyCatalystExotic.details.sockets = [
      {
        plugHash: 1498917124,
        name: 'Empty Catalyst Socket',
        description: 'Empty slot',
        icon: '/empty.png',
        isEnabled: true,
        isVisible: true,
        itemTypeDisplayName: '',
      },
    ];

    const snapshot = makeSnapshot(
      {
        [KINETIC_BUCKET]: activeCatalystExotic,
        [POWER_BUCKET]: emptyCatalystExotic,
      },
      {
        id: 'snap-catalyst',
        name: 'Exotic Catalyst Loadout',
      },
    );

    const slimmed = slimSnapshotForCard(snapshot);
    const slimKinetic = slimmed.loadout?.[KINETIC_BUCKET];
    const slimPower = slimmed.loadout?.[POWER_BUCKET];

    expect(slimKinetic?.details?.sockets).toEqual([
      {
        plugHash: 3947093900,
        name: 'Ace of Spades Catalyst',
        description: '',
        icon: '',
        isEnabled: true,
        isVisible: true,
        itemTypeDisplayName: '',
        itemTypeTieredDisplayName: '',
      },
    ]);
    expect(getExoticCatalystState(slimKinetic)).toBe('active');

    expect(slimPower?.details?.sockets).toEqual([
      {
        plugHash: 1498917124,
        name: 'Empty Catalyst Socket',
        description: '',
        icon: '',
        isEnabled: true,
        isVisible: true,
        itemTypeDisplayName: '',
        itemTypeTieredDisplayName: '',
      },
    ]);
    expect(getExoticCatalystState(slimPower)).toBe('empty');

    const similarPage = slimSimilarSnapshotPage({
      target: snapshot,
      items: [makeSimilarSnapshot({ snapshot })],
    });

    expect(
      getExoticCatalystState(similarPage.target.loadout?.[KINETIC_BUCKET]),
    ).toBe('active');
    expect(
      getExoticCatalystState(
        similarPage.items[0].snapshot.loadout?.[POWER_BUCKET],
      ),
    ).toBe('empty');
  });

  it('preserves active weapon trait sockets for Kinetic and Energy in slimSimilarSnapshotPage only', () => {
    const kinetic = makeItem(3001, '6917530200000000021');
    kinetic.details.baseInfo.bucketHash = BigInt(KINETIC_BUCKET);
    kinetic.details.sockets = [
      {
        plugHash: 201,
        name: 'Lone Wolf',
        description: 'Verbose trait description',
        icon: '/lone-wolf.png',
        isEnabled: true,
        isVisible: true,
        itemTypeDisplayName: 'Trait',
        itemTypeTieredDisplayName: 'Common Trait',
      },
      {
        plugHash: 202,
        name: 'Nadir Focus',
        description: 'Origin trait description',
        icon: '/nadir.png',
        isEnabled: true,
        isVisible: true,
        itemTypeDisplayName: 'Origin Trait',
        itemTypeTieredDisplayName: 'Common Origin Trait',
      },
      {
        plugHash: 203,
        name: 'Empty Trait Socket',
        description: 'Empty',
        icon: '/empty.png',
        isEnabled: true,
        isVisible: true,
        itemTypeDisplayName: 'Trait',
      },
      {
        plugHash: 204,
        name: 'Disabled Perk',
        description: 'Inactive option',
        icon: '/disabled.png',
        isEnabled: false,
        isVisible: true,
        itemTypeDisplayName: 'Trait',
      },
    ];

    const snapshot = makeSnapshot(
      {
        [KINETIC_BUCKET]: kinetic,
      },
      { id: 'snap-traits', name: 'Trait Loadout' },
    );

    const cardSlim = slimSnapshotForCard(snapshot);
    expect(cardSlim.loadout?.[KINETIC_BUCKET]?.details?.sockets).toEqual([]);

    const defaultSimilarPage = slimSimilarSnapshotPage({
      target: snapshot,
      items: [makeSimilarSnapshot({ snapshot })],
    });
    expect(
      defaultSimilarPage.target.loadout?.[KINETIC_BUCKET]?.details?.sockets,
    ).toEqual([]);

    const similarPage = slimSimilarSnapshotPage(
      {
        target: snapshot,
        items: [makeSimilarSnapshot({ snapshot })],
      },
      { includeWeaponTraits: true },
    );
    expect(
      similarPage.target.loadout?.[KINETIC_BUCKET]?.details?.sockets,
    ).toEqual([
      {
        plugHash: 201,
        name: 'Lone Wolf',
        description: '',
        icon: '/lone-wolf.png',
        isEnabled: true,
        isVisible: true,
        itemTypeDisplayName: 'Trait',
        itemTypeTieredDisplayName: 'Common Trait',
      },
      {
        plugHash: 202,
        name: 'Nadir Focus',
        description: '',
        icon: '/nadir.png',
        isEnabled: true,
        isVisible: true,
        itemTypeDisplayName: 'Origin Trait',
        itemTypeTieredDisplayName: 'Common Origin Trait',
      },
    ]);
  });
});

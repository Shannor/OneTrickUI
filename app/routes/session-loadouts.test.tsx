import '@testing-library/jest-dom';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CharacterSnapshot, SessionLoadout } from '~/api';
import { MergeLoadoutDialog } from '~/components/merge-loadout-dialog';
import {
  ENERGY_BUCKET,
  KINETIC_BUCKET,
  SUBCLASS_BUCKET,
  areSnapshotsCompatible,
  effectiveInstanceId,
} from '~/hooks/use-loadout';

import { SessionLoadouts } from './session-loadouts';

beforeAll(() => {
  if (!Element.prototype.hasPointerCapture) {
    Element.prototype.hasPointerCapture = () => false;
  }
  if (!Element.prototype.setPointerCapture) {
    Element.prototype.setPointerCapture = () => {};
  }
  if (!Element.prototype.releasePointerCapture) {
    Element.prototype.releasePointerCapture = () => {};
  }
  if (!Element.prototype.scrollIntoView) {
    Element.prototype.scrollIntoView = () => {};
  }
});

async function selectCompatibleOption(
  user: ReturnType<typeof userEvent.setup>,
  optionTextMatch: RegExp,
) {
  const trigger = screen.getByRole('combobox');
  trigger.focus();
  await user.keyboard('{ArrowDown}');
  await user.click(screen.getByRole('option', { name: optionTextMatch }));
}

const mockUseSessionData = vi.fn();
const mockUseProfileData = vi.fn();

vi.mock('~/hooks/use-route-loaders', () => ({
  useSessionData: () => mockUseSessionData(),
  useProfileData: () => mockUseProfileData(),
}));

vi.mock('~/components/condensed-loadout', () => ({
  CondensedLoadout: ({ loadout }: { loadout: SessionLoadout }) => (
    <div data-testid={`condensed-${loadout.id}`}>{loadout.name}</div>
  ),
}));

function makeSnapshot({
  id,
  name,
  kineticInstanceId = '6917529000000000001',
  kineticTopInstanceId,
  kineticUseItemProperties = false,
  energyInstanceId = '6917529000000000002',
  subclassHash = 3284755031n,
}: {
  id: string;
  name: string;
  kineticInstanceId?: string;
  kineticTopInstanceId?: string;
  kineticUseItemProperties?: boolean;
  energyInstanceId?: string;
  subclassHash?: bigint;
}): CharacterSnapshot {
  const kineticHash = 111111n;
  const energyHash = 222222n;

  const kineticItem: any = {
    itemHash: kineticHash,
    instanceId: kineticTopInstanceId ?? kineticInstanceId,
    name: 'Rose',
    details: {
      baseInfo: {
        name: 'Rose',
        itemHash: kineticHash,
        instanceId: kineticUseItemProperties
          ? String(kineticHash)
          : kineticInstanceId,
        tierType: 5,
        tierTypeName: 'Legendary',
      },
      perks: [],
      stats: {},
    },
  };

  if (kineticUseItemProperties) {
    kineticItem.itemProperties = {
      baseInfo: {
        instanceId: kineticInstanceId,
      },
    };
  }

  return {
    id,
    name,
    userId: 'user-1',
    characterId: 'char-1',
    hash: `hash-${id}`,
    createdAt: new Date('2025-01-01T00:00:00Z'),
    updatedAt: new Date('2025-01-01T00:00:00Z'),
    loadout: {
      [KINETIC_BUCKET]: kineticItem,
      [ENERGY_BUCKET]: {
        itemHash: energyHash,
        instanceId: energyInstanceId,
        name: 'Matador 64',
        details: {
          baseInfo: {
            name: 'Matador 64',
            itemHash: energyHash,
            instanceId: energyInstanceId,
            tierType: 5,
            tierTypeName: 'Legendary',
          },
          perks: [],
          stats: {},
        },
      } as any,
      [SUBCLASS_BUCKET]: {
        itemHash: subclassHash,
        instanceId: String(subclassHash),
        name: 'Solar Hunter',
        details: {
          baseInfo: {
            name: 'Solar Hunter',
            itemHash: subclassHash,
            instanceId: String(subclassHash),
            tierType: 2,
            tierTypeName: 'Basic',
          },
          perks: [],
          stats: {},
        },
      } as any,
    },
  };
}

function toLoadout(snapshot: CharacterSnapshot): SessionLoadout {
  return {
    id: snapshot.id,
    name: snapshot.name ?? '',
    characterId: snapshot.characterId,
    weapons: [KINETIC_BUCKET, ENERGY_BUCKET].map((bucket) => {
      const weapon = snapshot.loadout[bucket];
      return {
        bucketHash: BigInt(bucket),
        itemHash: weapon.itemHash,
        instanceId: effectiveInstanceId(weapon),
        name: weapon.name,
        tierType: 5,
        isEnhanced: false,
        catalystState: 'none',
        sockets: [],
      };
    }),
    subclass: {
      itemHash: snapshot.loadout[SUBCLASS_BUCKET].itemHash,
      name: 'Hunter',
    },
    stats: [],
  };
}

describe('effectiveInstanceId & SessionLoadouts compatibility filtering', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseProfileData.mockReturnValue({
      type: 'owner',
      profile: { id: 'user-1' },
    });
  });

  it('effectiveInstanceId matches across server-tick and backend snapshot shapes', () => {
    const serverTickSnap = makeSnapshot({
      id: 'snap-tick',
      name: 'Server Tick Loadout',
      kineticInstanceId: '6917529999999999999',
      kineticTopInstanceId: '111111',
      kineticUseItemProperties: true,
    });

    const backendSnap = makeSnapshot({
      id: 'snap-backend',
      name: 'Backend Loadout',
      kineticInstanceId: '6917529999999999999',
      kineticTopInstanceId: '6917529999999999999',
    });

    expect(effectiveInstanceId(serverTickSnap.loadout[KINETIC_BUCKET])).toBe(
      '6917529999999999999',
    );
    expect(effectiveInstanceId(backendSnap.loadout[KINETIC_BUCKET])).toBe(
      '6917529999999999999',
    );
    expect(areSnapshotsCompatible(serverTickSnap, backendSnap)).toBe(true);
  });

  it('excludes loadouts with different Subclass or weapons and disables Merge button when none are compatible', () => {
    const baseSnap = makeSnapshot({
      id: 'snap-1',
      name: 'Solar Rose Loadout',
    });
    const compatibleSnap = makeSnapshot({
      id: 'snap-2',
      name: 'Solar Rose Variant',
    });
    const differentSubclassSnap = makeSnapshot({
      id: 'snap-3',
      name: 'Void Rose Loadout',
      subclassHash: 999999999n,
    });

    mockUseSessionData.mockReturnValue({
      loadouts: {
        'snap-1': toLoadout(baseSnap),
        'snap-2': toLoadout(compatibleSnap),
        'snap-3': toLoadout(differentSubclassSnap),
      },
    });

    const router = createMemoryRouter([
      {
        path: '/',
        element: (
          <SessionLoadouts
            {...({
              params: {
                id: 'user-1',
                characterId: 'char-1',
                sessionId: 'sess-1',
              },
            } as any)}
          />
        ),
      },
    ]);

    render(<RouterProvider router={router} />);

    const mergeButtons = screen.getAllByRole('button', {
      name: /merge into this loadout/i,
    });
    expect(mergeButtons[0]).not.toBeDisabled();
    expect(mergeButtons[1]).not.toBeDisabled();
    expect(mergeButtons[2]).toBeDisabled();
  });

  it('keeps MergeLoadoutDialog open and renders error message when merge action returns { ok: false, error }', async () => {
    const user = userEvent.setup();
    const baseSnap = makeSnapshot({
      id: 'snap-1',
      name: 'Primary Session Loadout',
    });
    const compatibleSnap = makeSnapshot({
      id: 'snap-2',
      name: 'Duplicate Session Loadout',
    });
    const incompatibleWeaponSnap = makeSnapshot({
      id: 'snap-3',
      name: 'Different Weapon Loadout',
      kineticInstanceId: '6917529888888888888',
    });

    const onOpenChange = vi.fn();

    const router = createMemoryRouter([
      {
        path: '/',
        element: (
          <MergeLoadoutDialog
            isOpen={true}
            onOpenChange={onOpenChange}
            baseSnapshot={baseSnap}
            availableSnapshots={[
              baseSnap,
              compatibleSnap,
              incompatibleWeaponSnap,
            ]}
          />
        ),
      },
      {
        path: '/action/merge-loadout',
        action: async () => ({
          ok: false,
          error: 'Failed to merge: incompatible subclass',
        }),
      },
    ]);

    render(<RouterProvider router={router} />);

    expect(
      within(screen.getByTestId('merge-step1-keep-section')).getByText(
        'Primary Session Loadout',
      ),
    ).toBeInTheDocument();

    await selectCompatibleOption(user, /Duplicate Session Loadout/i);
    await user.click(screen.getByRole('button', { name: /review merge/i }));
    await user.click(screen.getByRole('button', { name: /confirm merge/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(
        'Failed to merge: incompatible subclass',
      );
    });
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
  });

  it('does not immediately auto-close when opened a second time after a successful merge', async () => {
    const user = userEvent.setup();
    const snapA = makeSnapshot({ id: 'snap-a', name: 'Session Loadout A' });
    const snapB = makeSnapshot({ id: 'snap-b', name: 'Session Loadout B' });
    const snapC = makeSnapshot({ id: 'snap-c', name: 'Session Loadout C' });

    mockUseSessionData.mockReturnValue({
      loadouts: {
        'snap-a': toLoadout(snapA),
        'snap-b': toLoadout(snapB),
        'snap-c': toLoadout(snapC),
      },
    });

    const submittedPayloads: {
      baseLoadoutId: FormDataEntryValue | null;
      sourceSnapshotIds: FormDataEntryValue | null;
    }[] = [];

    const router = createMemoryRouter([
      {
        path: '/',
        element: (
          <SessionLoadouts
            {...({
              params: {
                id: 'user-1',
                characterId: 'char-1',
                sessionId: 'sess-1',
              },
            } as any)}
          />
        ),
      },
      {
        path: '/action/merge-loadout',
        loader: ({ request }) => {
          const baseId = new URL(request.url).searchParams.get(
            'baseSnapshotId',
          );
          expect(new URL(request.url).searchParams.get('sessionId')).toBe(
            'sess-1',
          );
          const candidates = [snapA, snapB, snapC];
          return {
            baseSnapshot: candidates.find((snapshot) => snapshot.id === baseId),
            availableSnapshots: candidates.filter(
              (snapshot) => snapshot.id !== baseId,
            ),
          };
        },
        action: async ({ request }) => {
          const formData = await request.formData();
          submittedPayloads.push({
            baseLoadoutId: formData.get('baseLoadoutId'),
            sourceSnapshotIds: formData.get('sourceSnapshotIds'),
          });
          return { ok: true };
        },
      },
    ]);

    render(<RouterProvider router={router} />);

    const mergeButtons = screen.getAllByRole('button', {
      name: /merge into this loadout/i,
    });
    await user.click(mergeButtons[0]);

    expect(
      within(await screen.findByTestId('merge-step1-keep-section')).getByText(
        'Session Loadout A',
      ),
    ).toBeInTheDocument();

    const reviewBtn = screen.getByRole('button', { name: /review merge/i });
    expect(reviewBtn).toBeDisabled();

    await selectCompatibleOption(user, /Session Loadout C/i);
    await user.click(reviewBtn);
    await user.click(screen.getByRole('button', { name: /confirm merge/i }));

    await waitFor(() => {
      expect(
        screen.queryByText('Review & Confirm Merge'),
      ).not.toBeInTheDocument();
    });

    expect(submittedPayloads).toEqual([
      {
        baseLoadoutId: 'snap-a',
        sourceSnapshotIds: 'snap-c',
      },
    ]);

    await user.click(
      screen.getAllByRole('button', { name: /merge into this loadout/i })[1],
    );

    expect(await screen.findByText('Step 1 of 2')).toBeInTheDocument();
    expect(
      within(screen.getByTestId('merge-step1-keep-section')).getByText(
        'Session Loadout B',
      ),
    ).toBeInTheDocument();
  });

  it('waits for a fresh preview when reopening the same loadout', async () => {
    const user = userEvent.setup();
    const base = makeSnapshot({ id: 'base', name: 'Base Loadout' });
    const original = makeSnapshot({
      id: 'original',
      name: 'Original Candidate',
    });
    const updated = makeSnapshot({ id: 'updated', name: 'Updated Candidate' });
    const updatedPreview = {
      baseSnapshot: base,
      availableSnapshots: [updated],
    };
    let resolveRefresh!: (preview: typeof updatedPreview) => void;
    const refresh = new Promise<typeof updatedPreview>((resolve) => {
      resolveRefresh = resolve;
    });
    const loader = vi
      .fn()
      .mockResolvedValueOnce({
        baseSnapshot: base,
        availableSnapshots: [original],
      })
      .mockReturnValueOnce(refresh);

    mockUseSessionData.mockReturnValue({
      loadouts: {
        base: toLoadout(base),
        original: toLoadout(original),
        updated: toLoadout(updated),
      },
    });

    const router = createMemoryRouter([
      {
        path: '/',
        element: (
          <SessionLoadouts
            params={{
              id: 'user-1',
              characterId: 'char-1',
              sessionId: 'sess-1',
            }}
            loaderData={undefined}
            matches={[] as any}
          />
        ),
      },
      { path: '/action/merge-loadout', loader },
    ]);

    render(<RouterProvider router={router} />);
    const mergeButton = screen.getAllByRole('button', {
      name: 'Merge Into This Loadout',
    })[0];

    await user.click(mergeButton);
    await screen.findByRole('dialog');
    await selectCompatibleOption(user, /Original Candidate/i);
    await user.keyboard('{Escape}');
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );

    await user.click(mergeButton);
    expect(loader).toHaveBeenCalledTimes(2);
    expect(
      screen.getByRole('button', { name: 'Loading Loadouts…' }),
    ).toBeDisabled();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    resolveRefresh(updatedPreview);
    await screen.findByRole('dialog');
    await selectCompatibleOption(user, /Updated Candidate/i);
    expect(screen.getByRole('combobox')).toHaveTextContent('Updated Candidate');
  });

  it('excludes hydrated fireteam companion snapshots belonging to other characters', () => {
    const ownerSnap = makeSnapshot({ id: 'snap-owner', name: 'Owner Loadout' });
    const companionSnap: CharacterSnapshot = {
      ...makeSnapshot({
        id: 'snap-companion',
        name: 'Companion Titan Loadout',
      }),
      userId: 'user-tragic',
      characterId: 'char-tragic',
    };

    mockUseSessionData.mockReturnValue({
      loadouts: {
        'snap-owner': toLoadout(ownerSnap),
        'snap-companion': toLoadout(companionSnap),
      },
    });

    const router = createMemoryRouter([
      {
        path: '/',
        element: (
          <SessionLoadouts
            {...({
              params: {
                id: 'user-1',
                characterId: 'char-1',
                sessionId: 'sess-1',
              },
            } as any)}
          />
        ),
      },
    ]);

    render(<RouterProvider router={router} />);

    const ownerHeading = screen.getByRole('heading', { name: 'Owner Loadout' });
    expect(ownerHeading).toBeInTheDocument();
    expect(ownerHeading).toHaveClass(
      'text-lg',
      'font-bold',
      'tracking-tight',
      'sm:text-xl',
    );
    expect(ownerHeading).not.toHaveClass('text-2xl');
    expect(ownerHeading).not.toHaveClass('tracking-wide');
    expect(
      screen.queryByRole('heading', { name: 'Companion Titan Loadout' }),
    ).not.toBeInTheDocument();
  });
});

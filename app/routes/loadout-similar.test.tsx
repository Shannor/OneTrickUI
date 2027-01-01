import '@testing-library/jest-dom';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentProps } from 'react';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getAuth } from '~/.server/auth';
import {
  type CharacterSnapshot,
  getSimilarSnapshots,
  getSnapshot,
} from '~/api';
import { SUBCLASS_BUCKET } from '~/hooks/use-loadout';
import {
  apiOk,
  makeAuthResponse,
  makeCharacter,
  makeProfile,
} from '~/test/api-helpers';
import {
  makeBaseItemInfo,
  makeItemProperties,
  makeItemSnapshot,
  makeSimilarSnapshot,
  makeSnapshot,
  makeSocket,
} from '~/test/loadout-fixtures';
import { makeLoaderArgs } from '~/test/router-helpers';

import { loader as loadoutLoader } from './loadout';
import { LoadoutSimilar, loader } from './loadout-similar';

type LoadoutSimilarProps = ComponentProps<typeof LoadoutSimilar>;

const DEFAULT_PARAMS = {
  id: 'user-1',
  characterId: 'char-1',
  snapshotId: 'snap-target',
};

function makeLoadoutSimilarProps(
  loaderData: LoadoutSimilarProps['loaderData'],
  params: LoadoutSimilarProps['params'] = DEFAULT_PARAMS,
): LoadoutSimilarProps {
  return { loaderData, params } as LoadoutSimilarProps;
}

const mockUseOptionalProfileData = vi.fn();
const mockUseLoadoutData = vi.fn();

vi.mock('~/.server/auth', () => ({
  getAuth: vi.fn(),
}));

vi.mock('~/hooks/use-route-loaders', () => ({
  useOptionalProfileData: () => mockUseOptionalProfileData(),
  useLoadoutData: () => mockUseLoadoutData(),
}));

vi.mock('~/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('~/api')>();
  return {
    ...actual,
    getSnapshot: vi.fn(),
    getSimilarSnapshots: vi.fn(),
  };
});

describe('loadout-similar route loader and component', () => {
  const targetSnapshot: CharacterSnapshot = makeSnapshot({
    id: 'snap-target',
    name: 'Trials Prismatic Hunter',
    hash: 'hash-target',
    createdAt: new Date('2025-01-01T00:00:00Z'),
    updatedAt: new Date('2025-01-01T00:00:00Z'),
  });

  const hunterCharacter = makeCharacter({ id: 'char-1', class: 'Hunter' });
  const ownerProfile = makeProfile({
    id: 'user-1',
    displayName: 'TestGuardian',
    characters: [hunterCharacter],
  });

  beforeEach(() => {
    vi.clearAllMocks();
    mockUseOptionalProfileData.mockReturnValue({
      type: 'owner',
      isOwner: true,
      profile: ownerProfile,
      character: hunterCharacter,
    });
    mockUseLoadoutData.mockReturnValue({
      snapshot: targetSnapshot,
      path: 'https://d2onetrick.com/profile/user-1/c/char-1/loadouts/snap-target',
    });
  });

  it('deduplicates getSimilarSnapshots across parent loadout and child loadout-similar loaders on the same request', async () => {
    vi.mocked(getAuth).mockResolvedValue(makeAuthResponse({ id: 'user-1' }));
    vi.mocked(getSnapshot).mockResolvedValueOnce(apiOk(targetSnapshot));
    vi.mocked(getSimilarSnapshots).mockResolvedValueOnce(
      apiOk({
        target: targetSnapshot,
        items: [
          makeSimilarSnapshot({
            snapshot: makeSnapshot({
              ...targetSnapshot,
              id: 'snap-sim-1',
              name: 'Roll B',
            }),
            tier: 'high',
          }),
        ],
        stats: {},
        count: { 'snap-target': 10, 'snap-sim-1': 4 },
      }),
    );

    const sharedRequest = new Request(
      'http://localhost/profile/user-1/c/char-1/loadouts/snap-target/similar',
    );

    const [parentRes, childRes] = await Promise.all([
      loadoutLoader(
        makeLoaderArgs({ request: sharedRequest, params: DEFAULT_PARAMS }),
      ),
      loader(
        makeLoaderArgs({ request: sharedRequest, params: DEFAULT_PARAMS }),
      ),
    ]);

    expect(getSimilarSnapshots).toHaveBeenCalledTimes(1);
    expect(getSimilarSnapshots).toHaveBeenCalledWith({
      path: { snapshotId: 'snap-target' },
      query: { includeStats: true },
    });
    expect(parentRes).not.toBeInstanceOf(Response);
    if (parentRes instanceof Response) {
      throw new Error('Expected parent loader data');
    }
    expect(parentRes.similarCount).toBe(1);
    expect(childRes.error).toBeNull();
    expect(childRes.similarData?.target.id).toBe('snap-target');
    expect(childRes.similarData?.items).toHaveLength(1);
  });

  it('deduplicates getSimilarSnapshots on /similar.data requests and returns resolved count from parent loader', async () => {
    vi.mocked(getAuth).mockResolvedValue(makeAuthResponse({ id: 'user-1' }));
    vi.mocked(getSnapshot).mockResolvedValueOnce(apiOk(targetSnapshot));
    vi.mocked(getSimilarSnapshots).mockResolvedValueOnce(
      apiOk({
        target: targetSnapshot,
        items: [
          makeSimilarSnapshot({
            snapshot: makeSnapshot({
              ...targetSnapshot,
              id: 'snap-sim-1',
              name: 'Roll B',
            }),
            tier: 'high',
          }),
          makeSimilarSnapshot({
            snapshot: makeSnapshot({
              ...targetSnapshot,
              id: 'snap-sim-2',
              name: 'Roll C',
            }),
            tier: 'base',
          }),
        ],
        stats: {},
        count: { 'snap-target': 10, 'snap-sim-1': 4, 'snap-sim-2': 2 },
      }),
    );

    const sharedDataRequest = new Request(
      'http://localhost/profile/user-1/c/char-1/loadouts/snap-target/similar.data',
    );

    const [parentRes, childRes] = await Promise.all([
      loadoutLoader(
        makeLoaderArgs({ request: sharedDataRequest, params: DEFAULT_PARAMS }),
      ),
      loader(
        makeLoaderArgs({ request: sharedDataRequest, params: DEFAULT_PARAMS }),
      ),
    ]);

    expect(getSimilarSnapshots).toHaveBeenCalledTimes(1);
    expect(getSimilarSnapshots).toHaveBeenCalledWith({
      path: { snapshotId: 'snap-target' },
      query: { includeStats: true },
    });
    expect(parentRes).not.toBeInstanceOf(Response);
    if (parentRes instanceof Response) {
      throw new Error('Expected parent loader data');
    }
    expect(parentRes.similarCount).toBe(2);
    expect(childRes.similarData?.items).toHaveLength(2);
  });

  it('skips getSimilarSnapshots in loader when viewer is not the owner', async () => {
    vi.mocked(getAuth).mockResolvedValueOnce(
      makeAuthResponse({ id: 'someone-else' }),
    );

    const result = await loader(
      makeLoaderArgs({
        request:
          'http://localhost/profile/user-1/c/char-1/loadouts/snap-target/similar',
        params: DEFAULT_PARAMS,
      }),
    );

    expect(getSimilarSnapshots).not.toHaveBeenCalled();
    expect(result).toEqual({
      similarData: null,
      error: null,
      similarityV2Enabled: false,
      mergedBuildReviewEnabled: true,
    });
  });

  it('passes similarityV2Enabled from ENABLE_SIMILARITY_V2 env var in loader', async () => {
    const previous = process.env.ENABLE_SIMILARITY_V2;
    process.env.ENABLE_SIMILARITY_V2 = 'true';
    try {
      vi.mocked(getAuth).mockResolvedValueOnce(
        makeAuthResponse({ id: 'user-1' }),
      );
      vi.mocked(getSimilarSnapshots).mockResolvedValueOnce(
        apiOk({ target: targetSnapshot, items: [] }),
      );

      const result = await loader(
        makeLoaderArgs({
          request:
            'http://localhost/profile/user-1/c/char-1/loadouts/snap-target/similar',
          pattern: '/profile/:id/c/:characterId/loadouts/:snapshotId/similar',
          params: DEFAULT_PARAMS,
        }),
      );

      expect(result.similarityV2Enabled).toBe(true);
    } finally {
      if (previous === undefined) {
        delete process.env.ENABLE_SIMILARITY_V2;
      } else {
        process.env.ENABLE_SIMILARITY_V2 = previous;
      }
    }
  });

  it('renders SimilarLoadoutsView when user is owner', () => {
    const props = makeLoadoutSimilarProps({
      similarData: {
        target: targetSnapshot,
        items: [
          makeSimilarSnapshot({
            snapshot: makeSnapshot({
              ...targetSnapshot,
              id: 'snap-sim-1',
              name: 'Roll B',
            }),
            tier: 'high',
          }),
        ],
        stats: {},
        count: { 'snap-target': 10, 'snap-sim-1': 4 },
      },
      error: null,
      similarityV2Enabled: false,
      mergedBuildReviewEnabled: false,
    });

    const router = createMemoryRouter([
      {
        path: '/',
        element: <LoadoutSimilar {...props} />,
      },
    ]);

    render(<RouterProvider router={router} />);

    expect(
      screen.getByText('Compare & Merge Similar Loadouts'),
    ).toBeInTheDocument();
    expect(screen.getByTestId('primary-loadout-header')).toHaveTextContent(
      'Trials Prismatic Hunter',
    );
    expect(screen.getByTestId('high-similarity-group')).toHaveTextContent(
      'Roll B',
    );
  });

  it('reviews a legacy merge with the Merged tab notice and legacy armor set differences', async () => {
    const props = makeLoadoutSimilarProps({
      similarData: {
        target: targetSnapshot,
        items: [makeSimilarSnapshot({ armorSetBonusMatch: false })],
        stats: {},
        count: {},
      },
      error: null,
      similarityV2Enabled: false,
      mergedBuildReviewEnabled: true,
    });
    const router = createMemoryRouter([
      { path: '/', element: <LoadoutSimilar {...props} /> },
    ]);

    const user = userEvent.setup();
    render(<RouterProvider router={router} />);
    await user.click(
      screen.getByRole('checkbox', { name: 'Select Similar Loadout' }),
    );
    await user.click(
      screen.getByRole('button', { name: 'Merge Selected (1)' }),
    );

    const dialog = within(
      await screen.findByRole('dialog', { name: 'Review & Confirm Merge' }),
    );
    expect(
      dialog.getByText(/restore archived sources.*in the Merged tab/),
    ).toBeVisible();
    expect(dialog.getByText('Armor Set Bonuses Differ')).toBeVisible();
    expect(dialog.queryByText(/data unavailable/i)).not.toBeInTheDocument();
    expect(dialog.queryByText(/missing legacy/i)).not.toBeInTheDocument();
  });

  it('renders aspect and fragment differences from the slimmed loader payload', async () => {
    const superSocket = makeSocket({
      plugHash: 1,
      name: 'Silence and Squall',
      description: 'Manifest description',
      itemTypeDisplayName: 'Super Ability',
    });
    const baseInfo = makeBaseItemInfo({
      name: 'Revenant',
      itemHash: 100n,
      instanceId: '100',
      bucketHash: BigInt(SUBCLASS_BUCKET),
      itemTypeAndTierDisplayName: 'Stasis Subclass',
      itemTypeDisplayName: 'Subclass',
      tierTypeName: 'Basic',
      tierType: 2,
    });
    const loadoutWithChoices = (
      aspectName: string,
      aspectHash: number,
      fragmentName: string,
      fragmentHash: number,
    ): CharacterSnapshot['loadout'] => ({
      [SUBCLASS_BUCKET]: makeItemSnapshot({
        itemHash: baseInfo.itemHash,
        instanceId: baseInfo.instanceId,
        name: baseInfo.name,
        bucketHash: baseInfo.bucketHash,
        details: makeItemProperties({
          baseInfo,
          sockets: [
            superSocket,
            makeSocket({
              ...superSocket,
              name: aspectName,
              plugHash: aspectHash,
              itemTypeDisplayName: 'Stasis Aspect',
            }),
            makeSocket({
              ...superSocket,
              name: fragmentName,
              plugHash: fragmentHash,
              itemTypeDisplayName: 'Stasis Fragment',
            }),
          ],
        }),
      }),
    });

    vi.mocked(getAuth).mockResolvedValueOnce(
      makeAuthResponse({ id: 'user-1' }),
    );
    vi.mocked(getSimilarSnapshots).mockResolvedValueOnce(
      apiOk({
        target: makeSnapshot({
          ...targetSnapshot,
          loadout: loadoutWithChoices('Shatterdive', 2, 'Whisper of Shards', 3),
        }),
        items: [
          makeSimilarSnapshot({
            snapshot: makeSnapshot({
              ...targetSnapshot,
              id: 'snap-sim-1',
              name: 'Roll B',
              loadout: loadoutWithChoices(
                'Grim Harvest',
                4,
                'Whisper of Fissures',
                5,
              ),
            }),
            tier: 'high',
          }),
        ],
      }),
    );

    const loaderData = await loader(
      makeLoaderArgs({
        request:
          'http://localhost/profile/user-1/c/char-1/loadouts/snap-target/similar',
        pattern: '/profile/:id/c/:characterId/loadouts/:snapshotId/similar',
        params: DEFAULT_PARAMS,
      }),
    );
    const props = makeLoadoutSimilarProps(loaderData, DEFAULT_PARAMS);
    const router = createMemoryRouter([
      { path: '/', element: <LoadoutSimilar {...props} /> },
    ]);

    const user = userEvent.setup();
    render(<RouterProvider router={router} />);
    await user.click(
      screen.getByRole('button', { name: 'Aspects & Fragments Differ' }),
    );
    const comparison = await screen.findByRole('tooltip');

    const primary = within(comparison).getByRole('region', {
      name: 'Primary Target',
    });
    const current = within(comparison).getByRole('region', {
      name: 'This Loadout',
    });

    expect(primary).toHaveTextContent('AspectsShatterdive');
    expect(primary).toHaveTextContent('FragmentsWhisper of Shards');
    expect(current).toHaveTextContent('AspectsGrim Harvest');
    expect(current).toHaveTextContent('FragmentsWhisper of Fissures');
  });

  it('renders Owner Access Required empty state when user is not owner', () => {
    mockUseOptionalProfileData.mockReturnValue({
      type: 'viewer',
      isOwner: false,
      profile: ownerProfile,
    });

    const props = makeLoadoutSimilarProps({
      similarData: null,
      error: null,
      similarityV2Enabled: false,
      mergedBuildReviewEnabled: false,
    });

    const router = createMemoryRouter([
      {
        path: '/',
        element: <LoadoutSimilar {...props} />,
      },
    ]);

    render(<RouterProvider router={router} />);

    expect(screen.getByText('Owner Access Required')).toBeInTheDocument();
  });
});

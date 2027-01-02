import '@testing-library/jest-dom';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { startTransition, useState } from 'react';
import { Outlet, RouterProvider, createMemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { isGlobalLoadoutCompareEnabled } from '~/.server/global-loadout-compare';
import type { CharacterSnapshot } from '~/api';
import { LoadoutCompareStore } from '~/components/loadout-compare-store';
import { CharacterLayout } from '~/layouts/character-layout';
import {
  makeAuthResponse,
  makeCharacter,
  makeProfile,
} from '~/test/api-helpers';
import { createProfileTestRouter } from '~/test/router-helpers';

import {
  EMPTY_TOP_LOADOUTS,
  type TopLoadoutsResult,
  TopLoadoutsSection,
} from './top-loadouts-section';

function createDeferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const mockSnapshot: CharacterSnapshot = {
  id: 'snap-top-1',
  name: 'Solar Hand Cannon Build',
  userId: 'user-1',
  characterId: 'char-1',
  hash: 'hash-top-1',
  createdAt: new Date('2025-02-01T00:00:00Z'),
  updatedAt: new Date('2025-02-01T00:00:00Z'),
  isFocused: false,
  loadout: {},
};

const mockChar2Snapshot: CharacterSnapshot = {
  id: 'snap-top-2',
  name: 'Arc Titan Rush Build',
  userId: 'user-1',
  characterId: 'char-2',
  hash: 'hash-top-2',
  createdAt: new Date('2025-02-02T00:00:00Z'),
  updatedAt: new Date('2025-02-02T00:00:00Z'),
  isFocused: false,
  loadout: {},
};

function renderWithRouter(ui: React.ReactElement, isOwner = true) {
  const router = createProfileTestRouter(ui, isOwner);
  return render(<RouterProvider router={router} />);
}

describe('TopLoadoutsSection', () => {
  afterEach(() => vi.unstubAllEnvs());

  it.each([
    { enabled: false, isOwner: false },
    { enabled: false, isOwner: true },
    { enabled: true, isOwner: false },
    { enabled: true, isOwner: true },
  ])(
    'only lets an owner toggle Compare when enabled ($enabled, owner $isOwner)',
    async ({ enabled, isOwner }) => {
      vi.stubEnv('ENABLE_GLOBAL_LOADOUT_COMPARE', String(enabled));
      const user = userEvent.setup();
      const onSelectLoadout = vi.fn();
      const characterPath = '/profile/user-1/c/char-1';
      const profile = makeProfile({
        id: 'user-1',
        characters: [makeCharacter({ id: 'char-1' })],
      });
      const profileData = isOwner
        ? {
            profile,
            type: 'owner',
            isSignedIn: true,
            auth: makeAuthResponse(),
            globalLoadoutCompare: isGlobalLoadoutCompareEnabled(),
          }
        : { profile, type: 'viewer', isSignedIn: false };
      const router = createMemoryRouter(
        [
          {
            id: 'routes/profile-state',
            element: (
              <LoadoutCompareStore characterPath={characterPath}>
                <Outlet />
              </LoadoutCompareStore>
            ),
            loader: () => profileData,
            children: [
              {
                path: '/profile/:id/c/:characterId',
                Component: CharacterLayout,
                children: [
                  {
                    index: true,
                    element: (
                      <TopLoadoutsSection
                        loadouts={{
                          data: {
                            ...EMPTY_TOP_LOADOUTS,
                            items: [mockSnapshot],
                          },
                        }}
                        hasSessions
                        onSelectLoadout={onSelectLoadout}
                      />
                    ),
                  },
                ],
              },
            ],
          },
        ],
        {
          initialEntries: [characterPath],
          hydrationData: {
            loaderData: { 'routes/profile-state': profileData },
          },
        },
      );
      render(<RouterProvider router={router} />);

      if (enabled && isOwner) {
        const toggle = screen.getByRole('button', { name: '+ Compare' });
        expect(toggle).toHaveAttribute('aria-pressed', 'false');
        await user.click(toggle);
        const selected = screen.getByRole('button', { name: 'In Compare' });
        expect(selected).toHaveAttribute('aria-pressed', 'true');
        expect(
          screen.getByRole('region', { name: 'Compare dock' }),
        ).toBeInTheDocument();

        await user.keyboard('{Enter}');
        expect(
          screen.getByRole('button', { name: '+ Compare' }),
        ).toHaveAttribute('aria-pressed', 'false');
        expect(
          screen.queryByRole('region', { name: 'Compare dock' }),
        ).not.toBeInTheDocument();
        expect(onSelectLoadout).not.toHaveBeenCalled();
      } else {
        expect(
          screen.queryByRole('button', { name: '+ Compare' }),
        ).not.toBeInTheDocument();
      }

      await user.click(
        screen.getByRole('heading', { name: mockSnapshot.name }),
      );
      expect(onSelectLoadout).toHaveBeenCalledExactlyOnceWith(mockSnapshot.id);
    },
  );

  it('renders heading, badge, and skeleton grid while loadouts promise is pending, then streams cards and link on resolve', async () => {
    const deferred = createDeferred<TopLoadoutsResult>();
    const onSelectLoadout = vi.fn();

    renderWithRouter(
      <TopLoadoutsSection
        loadouts={deferred.promise}
        hasSessions={true}
        userId="user-1"
        characterId="char-1"
        onSelectLoadout={onSelectLoadout}
      />,
    );

    expect(
      screen.getByRole('heading', { name: 'Top Loadouts' }),
    ).toBeInTheDocument();
    expect(screen.getByText(/all modes · min\. 10 games/i)).toBeInTheDocument();
    expect(screen.getByTestId('top-loadouts-skeleton')).toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: /view all loadouts/i }),
    ).not.toBeInTheDocument();

    await act(async () => {
      deferred.resolve({
        data: {
          items: [mockSnapshot],
          count: { 'snap-top-1': 14 },
          stats: {
            'snap-top-1': {
              kd: { value: 1.85 },
              kda: { value: 2.3 },
              standing: { value: 0.71 },
            },
          },
        },
        error: undefined,
      });
    });

    await waitFor(() => {
      expect(
        screen.queryByTestId('top-loadouts-skeleton'),
      ).not.toBeInTheDocument();
    });

    expect(screen.getByText('Solar Hand Cannon Build')).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: /view all loadouts/i }),
    ).toHaveAttribute('href', '/profile/user-1/c/char-1/loadouts');
  });

  it('resets Suspense boundary on character switch inside startTransition so skeleton shows immediately instead of freezing on previous character', async () => {
    const char2Deferred = createDeferred<TopLoadoutsResult>();
    let switchToChar2!: () => void;

    function CharacterSwitchHarness() {
      const [state, setState] = useState<{
        characterId: string;
        loadouts: TopLoadoutsResult | Promise<TopLoadoutsResult>;
      }>({
        characterId: 'char-1',
        loadouts: {
          data: {
            items: [mockSnapshot],
            count: { 'snap-top-1': 14 },
            stats: {},
          },
          error: undefined,
        },
      });

      switchToChar2 = () => {
        startTransition(() => {
          setState({
            characterId: 'char-2',
            loadouts: char2Deferred.promise,
          });
        });
      };

      return (
        <TopLoadoutsSection
          loadouts={state.loadouts}
          hasSessions={true}
          userId="user-1"
          characterId={state.characterId}
          onSelectLoadout={vi.fn()}
        />
      );
    }

    renderWithRouter(<CharacterSwitchHarness />);

    expect(screen.getByText('Solar Hand Cannon Build')).toBeInTheDocument();

    await act(async () => {
      switchToChar2();
    });

    expect(screen.getByTestId('top-loadouts-skeleton')).toBeInTheDocument();
    expect(
      screen.queryByText('Solar Hand Cannon Build'),
    ).not.toBeInTheDocument();

    await act(async () => {
      char2Deferred.resolve({
        data: {
          items: [mockChar2Snapshot],
          count: { 'snap-top-2': 18 },
          stats: {},
        },
        error: undefined,
      });
    });

    await waitFor(() => {
      expect(screen.getByText('Arc Titan Rush Build')).toBeInTheDocument();
    });
  });

  it('renders empty state without View all loadouts link when resolved with zero loadouts', async () => {
    renderWithRouter(
      <TopLoadoutsSection
        loadouts={{ data: EMPTY_TOP_LOADOUTS, error: undefined }}
        hasSessions={true}
        userId="user-1"
        characterId="char-1"
        onSelectLoadout={vi.fn()}
      />,
      false,
    );

    expect(screen.getByText('No Top Loadouts Yet')).toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: /view all loadouts/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: /browse all loadouts/i }),
    ).toHaveAttribute('href', '/profile/user-1/c/char-1/loadouts?minimum=0');
  });

  it('renders graceful error fallback when resolved result has an error', () => {
    renderWithRouter(
      <TopLoadoutsSection
        loadouts={{
          data: EMPTY_TOP_LOADOUTS,
          error: 'Failed to load top loadouts',
        }}
        hasSessions={true}
        userId="user-1"
        characterId="char-1"
        onSelectLoadout={vi.fn()}
      />,
    );

    expect(screen.getByText('Unable to Load Top Loadouts')).toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: /view all loadouts/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: /browse all loadouts/i }),
    ).toBeInTheDocument();
  });

  it('renders graceful error fallback when loadouts promise rejects', async () => {
    const consoleErrorSpy = vi
      .spyOn(console, 'error')
      .mockImplementation(() => {});
    const deferred = createDeferred<TopLoadoutsResult>();

    renderWithRouter(
      <TopLoadoutsSection
        loadouts={deferred.promise}
        hasSessions={false}
        userId="user-1"
        characterId="char-1"
        onSelectLoadout={vi.fn()}
      />,
    );

    expect(screen.getByTestId('top-loadouts-skeleton')).toBeInTheDocument();

    await act(async () => {
      deferred.reject(new Error('Network failure'));
    });

    await waitFor(() => {
      expect(
        screen.getByText('Unable to Load Top Loadouts'),
      ).toBeInTheDocument();
    });

    expect(
      screen.queryByRole('link', { name: /view all loadouts/i }),
    ).not.toBeInTheDocument();

    consoleErrorSpy.mockRestore();
  });
});

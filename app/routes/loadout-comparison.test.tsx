import '@testing-library/jest-dom';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  RouterProvider,
  createMemoryRouter,
  useLoaderData,
} from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createFixtureAuth, getAuth } from '~/.server/auth';
import { type CharacterSnapshot, getLoadoutComparison } from '~/api';

import type { Route } from './+types/loadout-comparison';
import { LoadoutComparison, loader } from './loadout-comparison';

vi.mock('~/.server/auth', async (importOriginal) => ({
  ...(await importOriginal<typeof import('~/.server/auth')>()),
  getAuth: vi.fn(),
}));
vi.mock('~/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('~/api')>()),
  getLoadoutComparison: vi.fn(),
}));

const auth = createFixtureAuth('owner', '123');
const path = '/profile/owner/c/100/loadouts/compare';
const requestArgs = (query = '') =>
  ({
    request: new Request(`http://localhost${path}${query}`),
    params: { id: 'owner', characterId: '100' },
    context: {} as Route.LoaderArgs['context'],
  }) as Route.LoaderArgs;

function snapshot(id: string, name: string): CharacterSnapshot {
  return {
    id,
    name,
    userId: 'owner',
    characterId: '100',
    hash: id,
    createdAt: new Date('2026-12-01'),
    updatedAt: new Date('2026-12-01'),
    loadout: {},
  };
}

describe('Loadout comparison', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(getAuth).mockResolvedValue(auth);
  });

  it('checks ownership before invoking the comparison API', async () => {
    vi.mocked(getAuth).mockResolvedValueOnce(undefined);
    await expect(loader(requestArgs('?compare=one,two'))).rejects.toMatchObject(
      { status: 401 },
    );
    vi.mocked(getAuth).mockResolvedValueOnce(
      createFixtureAuth('viewer', '456'),
    );
    await expect(loader(requestArgs('?compare=one,two'))).rejects.toMatchObject(
      { status: 403 },
    );
    expect(getLoadoutComparison).not.toHaveBeenCalled();
  });

  it('deduplicates selections and keeps the comparison private', async () => {
    const result = await loader(requestArgs('?compare=one,one'));
    expect(result.data.message).toMatch(/select two or three/i);
    expect(result.init?.headers).toMatchObject({
      'Cache-Control': 'private, no-store',
    });
    expect(getLoadoutComparison).not.toHaveBeenCalled();
  });

  it('keeps the comparison selection and playlist when the connection fails', async () => {
    const sdk = await vi.importActual<typeof import('~/api')>('~/api');
    vi.mocked(getLoadoutComparison).mockImplementationOnce((options) =>
      sdk.getLoadoutComparison({
        ...options,
        fetch: vi.fn().mockRejectedValue(new TypeError('fetch failed')),
      }),
    );

    const result = await loader(requestArgs('?compare=one,two&mode=trials'));
    expect(result.data).toMatchObject({
      comparison: undefined,
      selection: ['one', 'two'],
      gameMode: 'trials',
      message: 'Unable to load this comparison. Try again in a moment.',
    });
  });

  it('keeps a zero-match build visible and requests the new playlist for the entire selection', async () => {
    const user = userEvent.setup();
    vi.mocked(getLoadoutComparison).mockResolvedValue({
      data: {
        items: [
          {
            snapshot: snapshot('one', 'Pulse Rifle'),
            matchesPlayed: 3,
            winRate: 2 / 3,
            kd: 1.5,
          },
          {
            snapshot: snapshot('two', 'Hand Cannon'),
            matchesPlayed: 0,
            winRate: null,
            kd: null,
          },
        ],
        unavailableSnapshotIds: ['missing'],
      },
      response: new Response(),
    } as Awaited<ReturnType<typeof getLoadoutComparison>>);

    const router = createMemoryRouter(
      [
        {
          path: '/profile/:id/c/:characterId',
          children: [
            {
              path: 'loadouts/compare',
              loader: (args) => loader(args as Route.LoaderArgs),
              Component: function Comparison() {
                const loaderData = useLoaderData<typeof loader>();
                return (
                  <LoadoutComparison
                    {...({ loaderData } as Route.ComponentProps)}
                  />
                );
              },
            },
          ],
        },
      ],
      { initialEntries: [`${path}?compare=one,two,missing&mode=trials`] },
    );
    render(<RouterProvider router={router} />);

    expect(
      await screen.findByRole('columnheader', { name: 'Hand Cannon' }),
    ).toBeInTheDocument();
    expect(
      within(screen.getByRole('row', { name: /^Matches/ })).getByText('0'),
    ).toBeInTheDocument();
    expect(
      within(screen.getByRole('row', { name: /^Win rate/ })).getByText('—'),
    ).toBeInTheDocument();
    expect(
      within(screen.getByRole('row', { name: /^K\/D/ })).getByText('1.50'),
    ).toBeInTheDocument();
    const replace = screen.getByRole('link', {
      name: 'Replace unavailable loadouts',
    });
    const selection = new URL(
      replace.getAttribute('href')!,
      'http://localhost',
    );
    expect(selection.pathname).toBe('/profile/owner/c/100/loadouts');
    expect(selection.searchParams.get('compare')).toBe('one,two');
    expect(selection.searchParams.has('mode')).toBe(false);
    expect(selection.searchParams.get('minimum')).toBe('0');
    expect(selection.searchParams.get('compareMode')).toBe('trials');

    await user.click(screen.getByRole('button', { name: 'Competitive' }));
    expect(getLoadoutComparison).toHaveBeenLastCalledWith(
      expect.objectContaining({
        auth: auth.accessToken,
        path: { userId: 'owner', characterId: '100' },
        query: {
          snapshotIds: ['one', 'two', 'missing'],
          gameMode: 'competitive',
        },
      }),
    );
    expect(new URLSearchParams(router.state.location.search).get('mode')).toBe(
      'competitive',
    );
  });
});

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
import {
  LoadoutComparison,
  loader,
  shouldRevalidate,
} from './loadout-comparison';

class TestResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

vi.stubGlobal('ResizeObserver', TestResizeObserver);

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
      message: 'Unable to load this comparison. Try again in a moment.',
    });
  });

  it('filters every build by the same map, mode and fireteam status without requesting telemetry again', async () => {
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
        splits: [
          {
            snapshotId: 'one',
            map: 'Eventide Labs',
            gameMode: 'trials',
            fireteamContext: 'unknown',
            matchesPlayed: 3,
            wins: 2,
            kills: 9,
            deaths: 6,
          },
          {
            snapshotId: 'two',
            map: 'Javelin-4',
            gameMode: 'competitive',
            fireteamContext: 'fireteam',
            matchesPlayed: 2,
            wins: 1,
            kills: 22,
            deaths: 20,
          },
          {
            snapshotId: 'one',
            map: 'Javelin-4',
            gameMode: 'competitive',
            fireteamContext: 'solo',
            matchesPlayed: 1,
            wins: 0,
            kills: 10,
            deaths: 12,
          },
          {
            snapshotId: 'one',
            map: 'Javelin-4',
            gameMode: 'competitive',
            fireteamContext: 'unknown',
            matchesPlayed: 1,
            wins: 1,
            kills: 14,
            deaths: 8,
          },
        ],
        trendMatches: [
          {
            snapshotId: 'one',
            map: 'Eventide Labs',
            gameMode: 'trials',
            fireteamContext: 'unknown',
            kills: 5,
            deaths: 3,
            won: true,
          },
          {
            snapshotId: 'two',
            map: 'Javelin-4',
            gameMode: 'competitive',
            fireteamContext: 'fireteam',
            kills: 12,
            deaths: 8,
            won: false,
          },
          {
            snapshotId: 'one',
            map: 'Javelin-4',
            gameMode: 'competitive',
            fireteamContext: 'solo',
            kills: 10,
            deaths: 12,
            won: false,
          },
          {
            snapshotId: 'one',
            map: 'Javelin-4',
            gameMode: 'competitive',
            fireteamContext: 'unknown',
            kills: 14,
            deaths: 8,
            won: true,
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
              shouldRevalidate,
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
      {
        initialEntries: [
          `${path}?compare=one,two,missing&mode=trials&fireteam=solo-or-unknown`,
        ],
      },
    );
    render(<RouterProvider router={router} />);

    const results = within(
      await screen.findByRole('region', { name: 'Overall results' }),
    );
    const winRates = within(results.getByRole('region', { name: 'Win rate' }));
    const kd = within(results.getByRole('region', { name: 'K/D by match' }));
    const row = (section: ReturnType<typeof within>, name: string) =>
      within(section.getByText(name).closest('li')!);
    expect(row(winRates, 'Hand Cannon').getByText('No matches')).toBeVisible();
    expect(row(kd, 'Hand Cannon').getByText('—')).toBeVisible();
    expect(row(kd, 'Pulse Rifle').getByText('1.50')).toBeVisible();
    expect(winRates.getByText('2 wins in 3 matches')).toBeVisible();
    const fireteam = screen.getByRole('combobox', { name: 'Fireteam' });
    expect(fireteam).toHaveValue('solo');
    expect(
      within(fireteam)
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual(['Any status', 'Solo', 'With a fireteam']);

    const disclosure = screen.getByText('Five-match blocks').closest('details');
    expect(disclosure).not.toHaveAttribute('open');
    const breakdownRegion = screen.getByRole('region', {
      name: 'Performance breakdown',
    });
    expect(
      breakdownRegion.compareDocumentPosition(disclosure!) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    await user.click(screen.getByText('Five-match blocks'));
    expect(disclosure).toHaveAttribute('open');
    const blocks = within(
      screen.getByRole('region', { name: 'Five-match block comparison' }),
    );
    expect(
      blocks.getByRole('img', {
        name: /Win rate for Match #1.*Pulse Rifle: 100% win rate over 1 match.*Hand Cannon: no matches/,
      }),
    ).toBeVisible();
    await user.click(blocks.getByRole('button', { name: 'K/D' }));
    expect(blocks.getByRole('button', { name: 'K/D' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    const breakdown = within(breakdownRegion);
    expect(breakdown.getByText('Eventide Labs')).toBeInTheDocument();
    expect(
      breakdown.getByText('1 of 2 builds · 3 matches'),
    ).toBeInTheDocument();
    expect(breakdown.getByRole('button', { name: 'Win rate' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await user.click(breakdown.getByRole('button', { name: 'K/D' }));
    expect(
      breakdown.getByRole('img', {
        name: /K\/D for Eventide Labs.*Pulse Rifle: 1.50 K\/D over 3 matches.*Hand Cannon: no matches/,
      }),
    ).toBeInTheDocument();
    await user.click(breakdown.getByRole('button', { name: 'Win rate' }));
    expect(
      breakdown.getByRole('img', {
        name: /Win rate for Eventide Labs.*Pulse Rifle: 66.7% win rate over 3 matches/,
      }),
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
    expect(selection.searchParams.get('fireteam')).toBe('solo');

    await user.selectOptions(
      screen.getByRole('combobox', { name: 'Mode' }),
      'competitive',
    );
    await user.selectOptions(
      screen.getByRole('combobox', { name: 'Map' }),
      'map:Javelin-4',
    );
    await user.selectOptions(
      screen.getByRole('combobox', { name: 'Fireteam' }),
      'fireteam',
    );
    expect(row(winRates, 'Pulse Rifle').getByText('No matches')).toBeVisible();
    expect(row(kd, 'Hand Cannon').getByText('1.10')).toBeVisible();
    expect(row(winRates, 'Hand Cannon').getByText('50%')).toBeVisible();
    expect(
      breakdown.getByRole('img', {
        name: /Win rate for Javelin-4.*Pulse Rifle: no matches.*Hand Cannon: 50% win rate over 2 matches/,
      }),
    ).toBeInTheDocument();
    await user.click(breakdown.getByRole('button', { name: 'Matches' }));
    expect(
      breakdown.getByRole('img', {
        name: /Matches for Javelin-4.*Pulse Rifle: 0 matches.*Hand Cannon: 2 matches/,
      }),
    ).toBeInTheDocument();
    expect(getLoadoutComparison).toHaveBeenCalledTimes(1);
    expect(getLoadoutComparison).toHaveBeenCalledWith(
      expect.objectContaining({
        auth: auth.accessToken,
        path: { userId: 'owner', characterId: '100' },
        query: {
          snapshotIds: ['one', 'two', 'missing'],
          includeContext: true,
          includeTrend: true,
        },
      }),
    );
    expect(
      blocks.getByRole('img', {
        name: /K\/D for Match #1.*Pulse Rifle: no matches.*Hand Cannon: 1.50 K\/D over 1 match/,
      }),
    ).toBeVisible();
    const query = new URLSearchParams(router.state.location.search);
    expect(query.get('mode')).toBe('competitive');
    expect(query.get('map')).toBe('Javelin-4');
    expect(query.get('fireteam')).toBe('fireteam');
    await user.selectOptions(
      screen.getByRole('combobox', { name: 'Group by' }),
      'fireteam',
    );
    expect(breakdown.getByText('With a fireteam')).toBeInTheDocument();

    await user.selectOptions(fireteam, 'solo');
    expect(
      row(winRates, 'Pulse Rifle').getByText('1 win in 2 matches'),
    ).toBeVisible();
    expect(row(winRates, 'Hand Cannon').getByText('No matches')).toBeVisible();
    expect(
      blocks.getByRole('img', {
        name: /K\/D for Matches #1–2.*Pulse Rifle: 1.20 K\/D over 2 matches.*Hand Cannon: no matches/,
      }),
    ).toBeVisible();
    expect(
      breakdown.getByRole('img', {
        name: /Matches for Solo.*Pulse Rifle: 2 matches.*Hand Cannon: 0 matches/,
      }),
    ).toBeInTheDocument();
    expect(breakdown.queryByText('Unknown')).toBeNull();
    expect(breakdown.queryByText('With a fireteam')).toBeNull();
    expect(
      new URLSearchParams(router.state.location.search).get('fireteam'),
    ).toBe('solo');
    const revisedSelection = new URL(
      replace.getAttribute('href')!,
      'http://localhost',
    );
    expect(revisedSelection.searchParams.get('map')).toBe('Javelin-4');
    expect(revisedSelection.searchParams.get('fireteam')).toBe('solo');

    await user.selectOptions(fireteam, 'all');
    expect(breakdown.getByText('Solo')).toBeInTheDocument();
    expect(breakdown.getByText('With a fireteam')).toBeInTheDocument();
    expect(breakdown.queryByText('Unknown')).toBeNull();
    expect(getLoadoutComparison).toHaveBeenCalledTimes(1);
  });
});

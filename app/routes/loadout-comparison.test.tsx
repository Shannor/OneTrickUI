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
    isFocused: false,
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

    const breakdown = within(
      screen.getByRole('region', { name: 'Performance breakdown' }),
    );
    const breakdownRow = (label: string) =>
      breakdown.getByText(label, { exact: true }).closest('summary')!;
    expect(
      breakdown.getByRole('region', { name: '1 build played' }),
    ).toBeVisible();
    expect(breakdown.getByRole('button', { name: 'Win rate' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(breakdown.getByRole('button', { name: 'Columns' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(breakdown.queryByRole('button', { name: 'Matches' })).toBeNull();
    await user.click(breakdown.getByRole('button', { name: 'Stacked bars' }));
    await user.click(breakdown.getByRole('button', { name: 'K/D' }));
    expect(breakdownRow('Eventide Labs')).toHaveAccessibleName(
      /K\/D for Eventide Labs.*Pulse Rifle: 1.50 K\/D over 3 matches.*Hand Cannon: no matches/,
    );
    await user.click(breakdown.getByRole('button', { name: 'Win rate' }));
    expect(breakdownRow('Eventide Labs')).toHaveAccessibleName(
      /Win rate for Eventide Labs.*Pulse Rifle: 66.7% win rate over 3 matches/i,
    );
    await user.click(breakdownRow('Eventide Labs'));
    expect(
      within(breakdownRow('Eventide Labs').closest('details')!).getByText(
        '2 of 3',
      ),
    ).toBeVisible();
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
    expect(breakdownRow('Javelin-4')).toHaveAccessibleName(
      /Win rate for Javelin-4.*Pulse Rifle: no matches.*Hand Cannon: 50% win rate over 2 matches/i,
    );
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
      row(kd, 'Hand Cannon')
        .getAllByRole('definition')
        .map((item) => item.textContent),
    ).toEqual(['0', '0', '1']);
    const query = new URLSearchParams(router.state.location.search);
    expect(query.get('mode')).toBe('competitive');
    expect(query.get('map')).toBe('Javelin-4');
    expect(query.get('fireteam')).toBe('fireteam');
    const groupBy = within(breakdown.getByRole('group', { name: 'Group by' }));
    expect(groupBy.getByRole('button', { name: 'Map' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await user.click(groupBy.getByRole('button', { name: 'Mode' }));
    expect(breakdown.getByText('Competitive')).toBeInTheDocument();
    await user.click(groupBy.getByRole('button', { name: 'Fireteam status' }));
    expect(
      groupBy.getByRole('button', { name: 'Fireteam status' }),
    ).toHaveAttribute('aria-pressed', 'true');
    expect(breakdown.getByText('With a fireteam')).toBeInTheDocument();

    await user.selectOptions(fireteam, 'solo');
    expect(
      row(winRates, 'Pulse Rifle').getByText('1 win in 2 matches'),
    ).toBeVisible();
    expect(row(winRates, 'Hand Cannon').getByText('No matches')).toBeVisible();
    expect(
      row(kd, 'Pulse Rifle')
        .getAllByRole('definition')
        .map((item) => item.textContent),
    ).toEqual(['1', '0', '1']);
    expect(breakdownRow('Solo')).toHaveAccessibleName(
      /Win rate for Solo.*Pulse Rifle: 50% win rate over 2 matches.*Hand Cannon: no matches/i,
    );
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

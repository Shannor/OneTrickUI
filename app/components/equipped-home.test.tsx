import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  type HomeBuild,
  type HomeContextResult,
  fetchHomeContext,
} from '~/lib/home-context';

import { EquippedHome } from './equipped-home';

vi.mock('~/lib/home-context', () => ({
  fetchHomeContext: vi.fn(),
}));

const emptyBaseline = {
  matchesPlayed: 0,
  wins: 0,
  losses: 0,
  kills: 0,
  deaths: 0,
  assists: 0,
  secondsPlayed: 0,
  kd: 0,
  kda: 0,
  winRate: 0,
};

const build: HomeBuild = {
  checkedAt: '2026-12-11T20:30:00Z',
  matchedSnapshotId: 'tracked-snapshot',
  subclass: {
    bucketHash: '1',
    name: 'Gunslinger',
    isExotic: false,
  },
  weapons: [{ bucketHash: '2', name: 'Rose', isExotic: false }],
  exoticArmor: [
    {
      bucketHash: '3',
      name: "The Dragon's Shadow",
      isExotic: true,
    },
  ],
};

function renderHome(
  load: (section: string) => HomeContextResult | Promise<HomeContextResult>,
) {
  vi.mocked(fetchHomeContext).mockImplementation(async (path) => {
    return load(path.split('/').at(-1) ?? '');
  });
  return render(
    <MemoryRouter initialEntries={['/profile/player/c/hunter']}>
      <Routes>
        <Route
          path="/profile/player/c/hunter"
          element={
            <EquippedHome userId="player" characterId="hunter">
              <button type="button">Start a session</button>
            </EquippedHome>
          }
        />
      </Routes>
    </MemoryRouter>,
  );
}

describe('EquippedHome', () => {
  afterEach(() => vi.resetAllMocks());
  it('keeps tracking available and shows the build and exact match while the baseline loads', async () => {
    let resolveBaseline!: (value: HomeContextResult) => void;
    const baseline = new Promise<HomeContextResult>((resolve) => {
      resolveBaseline = resolve;
    });
    renderHome((section) =>
      section === 'build' ? { section: 'build', build } : baseline,
    );

    expect(
      screen.getByRole('button', { name: 'Start a session' }),
    ).toBeEnabled();
    expect(await screen.findByText('Gunslinger')).toBeVisible();
    expect(screen.getByText('Rose')).toBeVisible();
    expect(screen.getByText("The Dragon's Shadow")).toBeVisible();
    expect(
      screen.getByRole('link', { name: 'Tracked before' }),
    ).toHaveAttribute(
      'href',
      '/profile/player/c/hunter/loadouts/tracked-snapshot',
    );
    expect(screen.queryByText('Recent Crucible')).not.toBeInTheDocument();

    resolveBaseline({
      section: 'baseline',
      baseline: {
        ...emptyBaseline,
        matchesPlayed: 50,
        kd: 1.59,
        winRate: 0.68,
      },
    });
    expect(await screen.findByText('Recent Crucible')).toBeVisible();
    expect(screen.getByText('50')).toBeVisible();
    expect(screen.getByText('1.59')).toBeVisible();
    expect(screen.getByText('68%')).toBeVisible();
  });

  it('shows an unmatched build with an empty baseline', async () => {
    renderHome((section) =>
      section === 'build'
        ? {
            section: 'build',
            build: { ...build, matchedSnapshotId: undefined },
          }
        : { section: 'baseline', baseline: emptyBaseline },
    );

    expect(await screen.findByText('No recent matches')).toBeVisible();
    expect(await screen.findByText('Rose')).toBeVisible();
    expect(
      screen.queryByRole('link', { name: 'Tracked before' }),
    ).not.toBeInTheDocument();
  });

  it('keeps the tracking action available if the gear lookup fails', async () => {
    renderHome(() => ({ section: 'unavailable' }));

    expect(
      await screen.findByText(/equipped gear is unavailable/i),
    ).toBeVisible();
    expect(
      screen.getByRole('button', { name: 'Start a session' }),
    ).toBeEnabled();
  });
});

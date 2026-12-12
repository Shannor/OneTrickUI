import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import {
  type LoaderFunction,
  RouterProvider,
  createMemoryRouter,
} from 'react-router';
import { describe, expect, it } from 'vitest';
import type { EquippedBuild } from '~/api';

import { EquippedHome } from './equipped-home';

const build: EquippedBuild = {
  checkedAt: new Date('2026-12-11T20:30:00Z'),
  matchedSnapshotId: 'tracked-snapshot',
  subclass: {
    itemHash: 1n,
    bucketHash: 1n,
    name: 'Gunslinger',
    isExotic: false,
  },
  weapons: [{ itemHash: 2n, bucketHash: 2n, name: 'Rose', isExotic: false }],
  exoticArmor: [
    {
      itemHash: 3n,
      bucketHash: 3n,
      name: "The Dragon's Shadow",
      isExotic: true,
    },
  ],
};

function renderHome(loader: LoaderFunction) {
  const route = '/profile/player/c/hunter';
  const router = createMemoryRouter(
    [
      {
        path: route,
        element: (
          <EquippedHome userId="player" characterId="hunter">
            <button type="button">Track This Build</button>
          </EquippedHome>
        ),
      },
      { path: '/resources/home/:userId/:characterId/:section', loader },
    ],
    { initialEntries: [route] },
  );

  return render(<RouterProvider router={router} />);
}

describe('EquippedHome', () => {
  it('keeps tracking available and shows the build and exact match while the baseline loads', async () => {
    let resolveBaseline!: (value: unknown) => void;
    const baseline = new Promise<unknown>((resolve) => {
      resolveBaseline = resolve;
    });
    renderHome(({ params }) =>
      params.section === 'build' ? { section: 'build', build } : baseline,
    );

    expect(
      screen.getByRole('button', { name: 'Track This Build' }),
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
      baseline: { matchesPlayed: 50, kd: 1.59, winRate: 0.68 },
    });
    expect(await screen.findByText('Recent Crucible')).toBeVisible();
    expect(screen.getByText('50')).toBeVisible();
    expect(screen.getByText('1.59')).toBeVisible();
    expect(screen.getByText('68%')).toBeVisible();
  });

  it('shows an unmatched build with an empty baseline', async () => {
    renderHome(({ params }) =>
      params.section === 'build'
        ? {
            section: 'build',
            build: { ...build, matchedSnapshotId: undefined },
          }
        : { section: 'baseline', baseline: { matchesPlayed: 0 } },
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
      screen.getByRole('button', { name: 'Track This Build' }),
    ).toBeEnabled();
  });
});

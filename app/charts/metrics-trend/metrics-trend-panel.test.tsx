import '@testing-library/jest-dom';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { getAuth, getCachedUser, refreshHeaders } from '~/.server/auth';
import { SessionHeaderActions } from '~/components/session-header-actions';
import { TooltipProvider } from '~/components/ui/tooltip';
import type { MatchPoint, TelemetrySummary } from '~/lib/metrics';
import type { SessionKillBreakdown } from '~/lib/session-kill-share';
import {
  loader as profileLoader,
  shouldRevalidate,
} from '~/routes/profile-state';
import { apiOk, makeAuthResponse, makeProfile } from '~/test/api-helpers';
import { createProfileTestRouter, makeLoaderArgs } from '~/test/router-helpers';

import {
  MetricsTrendPanel,
  ProfileMetricsTrendPanel,
} from './metrics-trend-panel';

vi.mock('~/.server/auth', () => ({
  getAuth: vi.fn(),
  getCachedUser: vi.fn(),
  refreshHeaders: vi.fn(),
}));

if (typeof window !== 'undefined' && !window.ResizeObserver) {
  class ResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  window.ResizeObserver = ResizeObserver;
  global.ResizeObserver = ResizeObserver;
}

const mockPoints: MatchPoint[] = Array.from({ length: 14 }, (_, idx) => ({
  matchIndex: idx + 1,
  activityId: `act-${idx + 1}`,
  time: `2026-11-${String(idx + 1).padStart(2, '0')}T12:00:00Z`,
  shortLabel: `#${idx + 1} · Nov ${idx + 1}`,
  fullLabel: `Match #${idx + 1} · Eternity`,
  location: 'Eternity',
  kills: 16,
  deaths: 10,
  assists: 6,
  won: idx % 2 === 0,
  kd: 1.6,
  kda: 2.2,
  winPct: idx % 2 === 0 ? 100 : 0,
  rollingKd: 1.6,
  rollingKda: 2.2,
  rollingWinPct: 50,
  rollingKills: 16,
  rollingDeaths: 10,
  rollingAssists: 6,
  kdBand: [1.2, 2.0],
  kdaBand: [1.6, 2.6],
  killsBand: [12, 20],
}));

const mockSummary: TelemetrySummary = {
  games: 14,
  wins: 7,
  losses: 7,
  winPct: 50,
  kills: 224,
  deaths: 140,
  assists: 84,
  avgKills: 16,
  avgDeaths: 10,
  avgAssists: 6,
  kd: 1.6,
  kda: 2.2,
  kdDelta: 0.18,
  kdaDelta: 0.24,
  winPctDelta: 8,
};

function renderProfileMetrics(initialUserId: string, signedIn: boolean) {
  vi.mocked(getAuth).mockResolvedValue(
    signedIn ? makeAuthResponse() : undefined,
  );
  vi.mocked(getCachedUser).mockImplementation(async (_request, userId) =>
    apiOk(makeProfile({ id: userId })),
  );
  vi.mocked(refreshHeaders).mockResolvedValue({ headers: {} });
  const router = createMemoryRouter(
    [
      {
        id: 'routes/profile-state',
        path: '/profile/:id/c/:characterId/metrics',
        HydrateFallback: () => null,
        loader: ({ request, params }) =>
          profileLoader(
            makeLoaderArgs({ request, params: { id: params.id! } }),
          ),
        shouldRevalidate,
        element: (
          <TooltipProvider>
            <ProfileMetricsTrendPanel
              points={mockPoints}
              summary={mockSummary}
            />
            <SessionHeaderActions
              isCurrent={false}
              sessionId="session-1"
              shareUrl="https://d2onetrick.com/share/session-1"
            />
          </TooltipProvider>
        ),
      },
    ],
    { initialEntries: [`/profile/${initialUserId}/c/char-1/metrics`] },
  );
  render(<RouterProvider router={router} />);
  return router;
}

describe('profile metrics ownership', () => {
  it('updates owner wording and actions when navigating to another profile and back', async () => {
    const router = renderProfileMetrics('user-1', true);

    expect(await screen.findByText('Your 5-Game Avg')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Delete Session' }),
    ).toBeInTheDocument();

    await act(async () => router.navigate('/profile/user-2/c/char-1/metrics'));
    expect(screen.getByText('5-Game Avg', { exact: true })).toBeInTheDocument();
    expect(screen.queryByText('Your 5-Game Avg')).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Delete Session' }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Share' })).toBeInTheDocument();

    await act(async () => router.navigate('/profile/user-1/c/char-1/metrics'));
    expect(screen.getByText('Your 5-Game Avg')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Delete Session' }),
    ).toBeInTheDocument();
  });

  it('shows public wording and actions on a direct signed-out visit', async () => {
    renderProfileMetrics('user-1', false);

    expect(
      await screen.findByText('5-Game Avg', { exact: true }),
    ).toBeInTheDocument();
    expect(screen.queryByText('Your 5-Game Avg')).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Delete Session' }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Share' })).toBeInTheDocument();
  });
});

describe('MetricsTrendPanel', () => {
  it('renders KPI tabs, explicit legend, switches active metric titles, and supports window range presets', async () => {
    const user = userEvent.setup();
    render(
      <RouterProvider
        router={createProfileTestRouter(
          <ProfileMetricsTrendPanel
            points={mockPoints}
            summary={mockSummary}
          />,
          true,
        )}
      />,
    );

    expect(screen.getByText('1.60')).toBeInTheDocument();
    expect(screen.getByText('2.20')).toBeInTheDocument();
    expect(screen.getByText('50%')).toBeInTheDocument();
    expect(screen.getByText('K/D by Match')).toBeInTheDocument();
    expect(screen.getByText('Match K/D (Win / Loss)')).toBeInTheDocument();
    expect(screen.getByText('Your 5-Game Avg')).toBeInTheDocument();
    expect(screen.getByText('1.00 Even K/D')).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: /Efficiency/i }));
    expect(screen.getByText('Efficiency by Match')).toBeInTheDocument();
    expect(
      screen.getByText('Match Efficiency (Win / Loss)'),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: /Win Rate/i }));
    expect(screen.getByText('5-Match Rolling Win Rate')).toBeInTheDocument();
    expect(screen.getByText('50% Even Win Rate')).toBeInTheDocument();

    const last10Btn = screen.getByRole('button', { name: 'Last 10g' });
    await user.click(last10Btn);
    expect(last10Btn).toHaveAttribute('aria-pressed', 'true');
  });

  it.each([
    {
      view: 'the owner',
      isOwner: true,
      kdSubtitle: /^Each dot is your K\/D/,
      efficiencySubtitle: /^Each dot is your \(Kills \+ Assists\)/,
      winRateSubtitle: /^Tracks your win rate over your last 5 matches/,
      combatSubtitle: /^Tracks your average kills, deaths, and assists/,
      averageLabel: 'Your 5-Game Avg',
    },
    {
      view: 'an inspected player',
      isOwner: false,
      kdSubtitle: /^Each dot is a single-match K\/D/,
      efficiencySubtitle: /^Each dot is \(Kills \+ Assists\)/,
      winRateSubtitle: /^Tracks the win rate over the last 5 matches/,
      combatSubtitle: /^Tracks average kills, deaths, and assists/,
      averageLabel: '5-Game Avg',
    },
  ])(
    'shows the chart copy for $view when switching session metrics',
    async ({
      isOwner,
      kdSubtitle,
      efficiencySubtitle,
      winRateSubtitle,
      combatSubtitle,
      averageLabel,
    }) => {
      const user = userEvent.setup();
      render(
        <RouterProvider
          router={createProfileTestRouter(
            <ProfileMetricsTrendPanel
              points={mockPoints.slice(0, 3)}
              summary={mockSummary}
              hideKpiTabs
              titleOverride="Session Performance Graph"
            />,
            isOwner,
          )}
        />,
      );

      expect(screen.getByText('Session Performance Graph')).toBeInTheDocument();
      expect(
        screen.queryByRole('tablist', { name: 'Performance metric selector' }),
      ).not.toBeInTheDocument();
      const legend = within(screen.getByLabelText('Chart legend'));

      expect(screen.getByText(kdSubtitle)).toBeInTheDocument();
      expect(legend.getByText(averageLabel)).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: 'Eff' }));
      expect(screen.getByText(efficiencySubtitle)).toBeInTheDocument();
      expect(legend.getByText(averageLabel)).toBeInTheDocument();

      const winRateBtn = screen.getByRole('button', { name: 'Win %' });
      await user.click(winRateBtn);
      expect(winRateBtn).toHaveAttribute('aria-pressed', 'true');
      expect(screen.getByText(winRateSubtitle)).toBeInTheDocument();
      expect(legend.getByText('50% Even Win Rate')).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: 'K/D/A' }));
      expect(screen.getByText(combatSubtitle)).toBeInTheDocument();
      expect(legend.getByText('5-Game Avg Kills')).toBeInTheDocument();
    },
  );

  it('returns null when points array is empty', () => {
    const { container } = render(
      <MetricsTrendPanel points={[]} summary={mockSummary} />,
    );
    expect(container.firstChild).toBeNull();
  });

  it('defaults to numbers-only Summary Only mode without sparklines or chart when match count exceeds 50, and reveals chart on Last 25g', async () => {
    const user = userEvent.setup();
    const highVolumePoints: MatchPoint[] = Array.from(
      { length: 65 },
      (_, idx) => ({
        ...mockPoints[0],
        matchIndex: idx + 1,
        activityId: `act-${idx + 1}`,
        shortLabel: `#${idx + 1}`,
        fullLabel: `Match #${idx + 1}`,
      }),
    );
    const highVolumeSummary: TelemetrySummary = {
      ...mockSummary,
      games: 65,
    };

    render(
      <MetricsTrendPanel
        points={highVolumePoints}
        summary={highVolumeSummary}
      />,
    );

    expect(
      screen.getByLabelText('Performance summary stats'),
    ).toBeInTheDocument();
    expect(screen.queryByText('K/D by Match')).not.toBeInTheDocument();
    expect(screen.queryAllByTestId('kpi-sparkline')).toHaveLength(0);

    const summaryOnlyBtn = screen.getByRole('button', { name: 'Summary Only' });
    expect(summaryOnlyBtn).toHaveAttribute('aria-pressed', 'true');

    await user.click(screen.getByRole('button', { name: 'Last 25g' }));
    expect(screen.getByText('K/D by Match')).toBeInTheDocument();
    expect(screen.getByText('Match K/D (Win / Loss)')).toBeInTheDocument();
    expect(
      screen.getByRole('tablist', { name: 'Performance metric selector' }),
    ).toBeInTheDocument();
    expect(screen.getAllByTestId('kpi-sparkline')).toHaveLength(4);

    await user.click(screen.getByRole('button', { name: 'Summary Only' }));
    expect(screen.queryByText('K/D by Match')).not.toBeInTheDocument();
  });

  it('defaults high-volume hideKpiTabs panels to Last 25g and omits Summary Only preset', () => {
    const highVolumePoints: MatchPoint[] = Array.from(
      { length: 65 },
      (_, idx) => ({
        ...mockPoints[0],
        matchIndex: idx + 1,
        activityId: `act-${idx + 1}`,
        shortLabel: `#${idx + 1}`,
        fullLabel: `Match #${idx + 1}`,
      }),
    );

    render(
      <MetricsTrendPanel
        points={highVolumePoints}
        summary={{ ...mockSummary, games: 65 }}
        hideKpiTabs
        titleOverride="Session Performance Graph"
      />,
    );

    expect(screen.getByText('Session Performance Graph')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Summary Only' }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Last 25g' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(
      screen.getByRole('button', { name: 'Last 10g' }),
    ).toBeInTheDocument();
  });

  it('compares Last 10g against the immediately preceding 10 matches instead of full career history', async () => {
    const user = userEvent.setup();
    const careerPoints: MatchPoint[] = Array.from({ length: 30 }, (_, idx) => {
      let kills = 17;
      if (idx < 10) kills = 4;
      else if (idx < 20) kills = 12;
      return {
        ...mockPoints[0],
        matchIndex: idx + 1,
        activityId: `career-${idx + 1}`,
        kills,
        deaths: 10,
        assists: 0,
        kd: kills / 10,
        kda: kills / 10,
      };
    });

    render(
      <MetricsTrendPanel
        points={careerPoints}
        summary={{ ...mockSummary, games: 30, kdDelta: null }}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Last 10g' }));
    expect(screen.getAllByText('+0.5').length).toBeGreaterThan(0);
  });

  it('resets windowPreset when switching to a distinct series of the same match count', async () => {
    const user = userEvent.setup();
    const { rerender } = render(
      <MetricsTrendPanel points={mockPoints} summary={mockSummary} />,
    );

    const last10Btn = screen.getByRole('button', { name: 'Last 10g' });
    await user.click(last10Btn);
    expect(last10Btn).toHaveAttribute('aria-pressed', 'true');

    const trialsPoints = mockPoints.map((pt, idx) => ({
      ...pt,
      activityId: `trials-${idx + 1}`,
    }));

    rerender(<MetricsTrendPanel points={trialsPoints} summary={mockSummary} />);

    expect(screen.getByRole('button', { name: 'All Matches' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('displays total Kills with weapon kill-share popover and rescopes breakdown on Last 10g', async () => {
    const user = userEvent.setup();
    const resolveKillBreakdown = (
      visiblePoints: readonly MatchPoint[],
    ): SessionKillBreakdown => {
      const totalKills = visiblePoints.reduce((sum, p) => sum + p.kills, 0);
      const weaponKills = Math.round(totalKills * 0.6);
      return {
        totalKills,
        weapons: [
          {
            itemHash: '1001',
            name: 'Ace of Spades',
            kills: weaponKills,
            tierType: 6,
          },
        ],
        otherWeaponKills: 0,
        abilityKills: totalKills - weaponKills,
      };
    };

    render(
      <MetricsTrendPanel
        points={mockPoints}
        summary={mockSummary}
        resolveKillBreakdown={resolveKillBreakdown}
      />,
    );

    const totalsStrip = screen.getByLabelText('Combat totals');
    expect(within(totalsStrip).getByText('224')).toBeInTheDocument();

    await user.click(
      within(totalsStrip).getByRole('button', {
        name: /weapon kill breakdown/i,
      }),
    );

    const dialog = within(
      screen.getByRole('dialog', { name: 'Weapon kill breakdown' }),
    );
    expect(dialog.getByText('Ace of Spades')).toBeInTheDocument();
    expect(dialog.getByText('134 of 224 kills (60%)')).toBeInTheDocument();
    expect(dialog.getByText('Abilities / Other')).toBeInTheDocument();
    expect(dialog.getByText('90 of 224 kills (40%)')).toBeInTheDocument();

    await user.keyboard('{Escape}');
    await user.click(screen.getByRole('button', { name: 'Last 10g' }));

    expect(within(totalsStrip).getByText('160')).toBeInTheDocument();
    await user.click(
      within(totalsStrip).getByRole('button', {
        name: /weapon kill breakdown/i,
      }),
    );
    expect(
      within(
        screen.getByRole('dialog', { name: 'Weapon kill breakdown' }),
      ).getByText('96 of 160 kills (60%)'),
    ).toBeInTheDocument();
  });
});

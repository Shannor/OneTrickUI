import '@testing-library/jest-dom';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, RouterProvider, createMemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import type { WeaponRollComparisonEvaluation } from '~/lib/recommendations';

import type { MetricsAnchorGearInsights } from './insight-formatters';
import { MetricsAnchorInsights } from './metrics-anchor-insights';

const FULL_INSIGHTS: MetricsAnchorGearInsights = {
  anchorLabel: 'Ace of Spades',
  matchCount: 14,
  unmetReasons: [],
  companionPairing: {
    anchor: { slot: 'kinetic', weaponHash: '1001' },
    anchorLabel: 'Ace of Spades',
    partnerSlot: 'energy',
    qualifyingCount: 3,
    loadoutCount: 3,
    top: {
      itemHash: '2002',
      name: 'Matador 64',
      icon: '/icons/matador.png',
      itemTypeDisplayName: 'Shotgun',
      tierType: 5,
      slot: 'energy',
      games: 8,
      wins: 6,
      losses: 2,
      winPct: 75,
      kd: 1.75,
      anchorKillSharePct: 58,
      partnerKillSharePct: 26,
    },
    alternatives: [
      {
        itemHash: '2003',
        name: 'Beloved',
        icon: '/icons/beloved.png',
        itemTypeDisplayName: 'Sniper Rifle',
        tierType: 5,
        slot: 'energy',
        games: 6,
        wins: 3,
        losses: 3,
        winPct: 50,
        kd: 1.2,
        anchorKillSharePct: 45,
        partnerKillSharePct: 35,
      },
    ],
    winPctDelta: 25,
    kdDelta: 0.55,
  },
  exoticPairing: {
    anchorLabel: 'Ace of Spades',
    qualifyingCount: 2,
    top: {
      itemHash: '9001',
      name: 'St0mp-EE5',
      icon: '/icons/stompees.png',
      itemTypeDisplayName: 'Leg Armor',
      tierType: 6,
      games: 9,
      wins: 7,
      losses: 2,
      winPct: 78,
      kd: 1.82,
    },
    alternatives: [
      {
        itemHash: '9002',
        name: 'Wormhusk Crown',
        icon: '/icons/wormhusk.png',
        itemTypeDisplayName: 'Helmet',
        tierType: 6,
        games: 5,
        wins: 2,
        losses: 3,
        winPct: 40,
        kd: 1.15,
      },
    ],
    winPctDelta: 38,
    kdDelta: 0.67,
  },
  mapFit: {
    anchorLabel: 'Ace of Spades',
    maps: [
      {
        location: 'The Anomaly',
        gearGames: 4,
        gearWins: 1,
        gearLosses: 3,
        gearWinPct: 25,
        gearKd: 0.78,
        baselineGames: 10,
        baselineWinPct: 60,
        baselineKd: 1.32,
        kdDelta: -0.54,
        winPctDelta: -35,
        pivot: {
          kind: 'weapon',
          id: '1002',
          name: 'Multimach CCX',
          icon: '/icons/multimach.png',
          tierType: 5,
          slot: 'kinetic',
          games: 4,
          winPct: 75,
          kd: 1.68,
        },
      },
      {
        location: 'Cauldron',
        gearGames: 3,
        gearWins: 1,
        gearLosses: 2,
        gearWinPct: 33,
        gearKd: 0.9,
        baselineGames: 7,
        baselineWinPct: 57,
        baselineKd: 1.25,
        kdDelta: -0.35,
        winPctDelta: -24,
        pivot: {
          kind: 'loadout',
          id: 'snap-cqc',
          name: 'CQC Sidearm Build',
          games: 4,
          winPct: 75,
          kd: 1.55,
        },
      },
    ],
  },
};

describe('MetricsAnchorInsights', () => {
  it('renders nothing when no insights qualify', () => {
    const { container } = render(
      <MemoryRouter>
        <MetricsAnchorInsights insights={undefined} />
      </MemoryRouter>,
    );

    expect(container).toBeEmptyDOMElement();
  });

  it('renders companion pairing, exotic synergy, and map fit cards with kill share, deltas, and interactive actions', async () => {
    const user = userEvent.setup();
    const onSelectPartner = vi.fn();
    const onSelectExoticArmor = vi.fn();
    const onApplyMapPivot = vi.fn();

    const router = createMemoryRouter(
      [
        {
          path: '*',
          element: (
            <MetricsAnchorInsights
              insights={FULL_INSIGHTS}
              loadoutBasePath="/profile/u1/c/c1/loadouts"
              onSelectPartner={onSelectPartner}
              onSelectExoticArmor={onSelectExoticArmor}
              onApplyMapPivot={onApplyMapPivot}
            />
          ),
        },
        {
          path: '/resources/snapshots/:snapshotId',
          loader: () => ({ snapshot: null, error: 'Not found' }),
        },
      ],
      { initialEntries: ['/'] },
    );
    render(<RouterProvider router={router} />);

    const region = screen.getByRole('region', {
      name: /anchor gear insights/i,
    });
    expect(region).toBeInTheDocument();

    // Companion Weapon Pairing card
    expect(
      screen.getByRole('heading', { name: /best pairing/i }),
    ).toBeInTheDocument();
    expect(screen.getAllByText('Matador 64').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('(+25% vs others)')).toBeInTheDocument();
    expect(screen.getByText('(+0.55)')).toBeInTheDocument();
    expect(screen.getByText('58%')).toBeInTheDocument();
    expect(screen.getByText('26%')).toBeInTheDocument();
    expect(
      screen.getByText(
        /Ace of Spades drives most final blows while Matador 64 covers cleanup/i,
      ),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /focus pairing/i }));
    expect(onSelectPartner).toHaveBeenCalledWith('energy', '2002');

    await user.click(
      screen.getByRole('button', { name: /filter pairing with beloved/i }),
    );
    expect(onSelectPartner).toHaveBeenCalledWith('energy', '2003');

    // Best Exotic Pairing card
    expect(
      screen.getByRole('heading', { name: /best exotic pairing/i }),
    ).toBeInTheDocument();
    expect(screen.getByText('St0mp-EE5')).toBeInTheDocument();
    expect(screen.getByText('(+38% vs others)')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /focus exotic/i }));
    expect(onSelectExoticArmor).toHaveBeenCalledWith('9001');

    // Map Fit & Pivot Suggestions card
    const mapHeading = screen.getByRole('heading', {
      name: /map fit & pivot suggestions/i,
    });
    expect(mapHeading).toBeInTheDocument();
    const mapArticle = mapHeading.closest('article');
    expect(mapArticle).not.toBeNull();
    const mapScope = within(mapArticle!);

    expect(mapScope.getByText('The Anomaly')).toBeInTheDocument();
    expect(mapScope.getByText('(-0.54 vs baseline)')).toBeInTheDocument();

    await user.click(mapScope.getByRole('button', { name: /multimach ccx/i }));
    expect(onApplyMapPivot).toHaveBeenCalledWith(
      FULL_INSIGHTS.mapFit?.maps[0]?.pivot,
    );

    await user.click(
      mapScope.getByRole('button', { name: /cqc sidearm build/i }),
    );
    const viewLoadoutLink = await screen.findByRole('link', {
      name: /view loadout/i,
    });
    expect(viewLoadoutLink).toHaveAttribute(
      'href',
      '/profile/u1/c/c1/loadouts/snap-cqc',
    );
  });

  it('renders a clear notice with unmet reasons and expand buttons when no recommendations unlock', async () => {
    const user = userEvent.setup();
    const onExpandTimeWindow = vi.fn();
    const onExpandGameMode = vi.fn();

    render(
      <MemoryRouter>
        <MetricsAnchorInsights
          insights={{
            anchorLabel: 'Compact Defender',
            matchCount: 4,
            unmetReasons: [
              {
                kind: 'pairing',
                label: 'Best Pairing',
                detail:
                  'Needs 5+ matches on 2+ Kinetic partners (most played has 4/5).',
              },
              {
                kind: 'mapFit',
                label: 'Map Fit & Pivots',
                detail:
                  'Needs 3+ matches with Compact Defender and 2+ matches on other gear on the same map.',
              },
            ],
          }}
          onExpandTimeWindow={onExpandTimeWindow}
          onExpandGameMode={onExpandGameMode}
        />
      </MemoryRouter>,
    );

    const status = screen.getByRole('status', {
      name: /why anchor gear recommendations are hidden/i,
    });
    expect(status).toBeInTheDocument();
    expect(
      within(status).getByText(
        /no recommendations unlocked for compact defender yet/i,
      ),
    ).toBeInTheDocument();
    expect(
      within(status).getByText(/most played has 4\/5/i),
    ).toBeInTheDocument();

    await user.click(
      within(status).getByRole('button', { name: /expand to all time/i }),
    );
    expect(onExpandTimeWindow).toHaveBeenCalledTimes(1);

    await user.click(
      within(status).getByRole('button', { name: /switch to all modes/i }),
    );
    expect(onExpandGameMode).toHaveBeenCalledTimes(1);
  });

  it('renders Roll vs. Roll comparison card with 3v3/6v6 mode divergence, crit kill %, and roll focusing', async () => {
    const user = userEvent.setup();
    const onSelectRoll = vi.fn();

    const topCandidate = {
      rollKey: '882778888:inst-kc:1015611457,3161816588',
      instanceId: 'inst-kc',
      traitPerks: [
        { hash: '3161816588', name: 'Slideshot', icon: '/perks/slide.png' },
        { hash: '1015611457', name: 'Kill Clip', icon: '/perks/kc.png' },
      ],
      differentiatingPerks: [
        { hash: '1015611457', name: 'Kill Clip', icon: '/perks/kc.png' },
      ],
      overall: {
        games: 7,
        wins: 5,
        losses: 2,
        winPct: 71,
        kd: 1.69,
        weaponKills: 70,
        precisionKills: 37,
        critKillPct: 53,
        meetsMinSample: true,
        modes: ['trials', 'quickplay'] as const,
      },
      threeVsThree: {
        games: 3,
        wins: 1,
        losses: 2,
        winPct: 33,
        kd: 1.0,
        weaponKills: 30,
        precisionKills: 15,
        critKillPct: 50,
        meetsMinSample: true,
        modes: ['trials'] as const,
      },
      sixVsSix: {
        games: 4,
        wins: 4,
        losses: 0,
        winPct: 100,
        kd: 2.2,
        weaponKills: 40,
        precisionKills: 22,
        critKillPct: 55,
        meetsMinSample: true,
        modes: ['quickplay'] as const,
      },
    };
    const altCandidate = {
      rollKey: '882778888:inst-pi:3161816588,555281244',
      instanceId: 'inst-pi',
      traitPerks: [
        { hash: '3161816588', name: 'Slideshot', icon: '/perks/slide.png' },
        {
          hash: '555281244',
          name: 'Precision Instrument',
          icon: '/perks/pi.png',
        },
      ],
      differentiatingPerks: [
        {
          hash: '555281244',
          name: 'Precision Instrument',
          icon: '/perks/pi.png',
        },
      ],
      overall: {
        games: 7,
        wins: 5,
        losses: 2,
        winPct: 71,
        kd: 1.52,
        weaponKills: 70,
        precisionKills: 48,
        critKillPct: 69,
        meetsMinSample: true,
        modes: ['trials', 'quickplay'] as const,
      },
      threeVsThree: {
        games: 4,
        wins: 4,
        losses: 0,
        winPct: 100,
        kd: 2.0,
        weaponKills: 40,
        precisionKills: 30,
        critKillPct: 75,
        meetsMinSample: true,
        modes: ['trials'] as const,
      },
      sixVsSix: {
        games: 3,
        wins: 1,
        losses: 2,
        winPct: 33,
        kd: 1.0,
        weaponKills: 30,
        precisionKills: 18,
        critKillPct: 60,
        meetsMinSample: true,
        modes: ['quickplay'] as const,
      },
    };

    const rollComparison: WeaponRollComparisonEvaluation = {
      status: 'ready',
      insight: {
        weaponHash: '882778888',
        weaponName: 'Rose',
        weaponIcon: '/icons/rose.png',
        weaponTypeDisplayName: 'Hand Cannon',
        weaponTierType: 5,
        slot: 'kinetic',
        totalAttributedMatches: 14,
        unattributedMatches: 0,
        qualifyingCount: 2,
        sharedTraitPerks: [
          { hash: '3161816588', name: 'Slideshot', icon: '/perks/slide.png' },
        ],
        top: {
          ...topCandidate,
          overall: {
            ...topCandidate.overall,
            modes: [...topCandidate.overall.modes],
          },
          threeVsThree: {
            ...topCandidate.threeVsThree,
            modes: [...topCandidate.threeVsThree.modes],
          },
          sixVsSix: {
            ...topCandidate.sixVsSix,
            modes: [...topCandidate.sixVsSix.modes],
          },
        },
        alternatives: [
          {
            ...altCandidate,
            overall: {
              ...altCandidate.overall,
              modes: [...altCandidate.overall.modes],
            },
            threeVsThree: {
              ...altCandidate.threeVsThree,
              modes: [...altCandidate.threeVsThree.modes],
            },
            sixVsSix: {
              ...altCandidate.sixVsSix,
              modes: [...altCandidate.sixVsSix.modes],
            },
          },
        ],
        winPctDelta: 0,
        kdDelta: 0.17,
        critKillPctDelta: -16,
        threeVsThreeModes: ['trials'],
        sixVsSixModes: ['quickplay'],
        threeVsThreeWinner: {
          mode: 'threeVsThree',
          modes: ['trials'],
          rollKey: altCandidate.rollKey,
          candidate: {
            ...altCandidate,
            overall: {
              ...altCandidate.overall,
              modes: [...altCandidate.overall.modes],
            },
            threeVsThree: {
              ...altCandidate.threeVsThree,
              modes: [...altCandidate.threeVsThree.modes],
            },
            sixVsSix: {
              ...altCandidate.sixVsSix,
              modes: [...altCandidate.sixVsSix.modes],
            },
          },
          qualifyingCount: 2,
          winPctDelta: 67,
          kdDelta: 1.0,
          critKillPctDelta: 25,
        },
        sixVsSixWinner: {
          mode: 'sixVsSix',
          modes: ['quickplay'],
          rollKey: topCandidate.rollKey,
          candidate: {
            ...topCandidate,
            overall: {
              ...topCandidate.overall,
              modes: [...topCandidate.overall.modes],
            },
            threeVsThree: {
              ...topCandidate.threeVsThree,
              modes: [...topCandidate.threeVsThree.modes],
            },
            sixVsSix: {
              ...topCandidate.sixVsSix,
              modes: [...topCandidate.sixVsSix.modes],
            },
          },
          qualifyingCount: 2,
          winPctDelta: 67,
          kdDelta: 1.2,
          critKillPctDelta: -5,
        },
        hasModeSplitDivergence: true,
      },
    };

    render(
      <MemoryRouter>
        <MetricsAnchorInsights
          insights={{
            anchorLabel: 'Rose',
            matchCount: 14,
            unmetReasons: [],
          }}
          rollComparison={rollComparison}
          onSelectRoll={onSelectRoll}
        />
      </MemoryRouter>,
    );

    expect(
      screen.getByRole('heading', { name: /roll vs\. roll/i }),
    ).toBeInTheDocument();
    expect(screen.getByText(/mode-specific winners:/i)).toBeInTheDocument();
    expect(screen.getByText(/leads Trials/i)).toBeInTheDocument();
    expect(screen.getByText(/leads Control/i)).toBeInTheDocument();
    expect(screen.getByText(/Crit \(37\/70\)/i)).toBeInTheDocument();
    expect(screen.getByText('Trials')).toBeInTheDocument();
    expect(screen.getByText('Control')).toBeInTheDocument();
    expect(screen.getAllByText('+67% Win')).toHaveLength(2);
    expect(screen.queryByText('Trials Best')).not.toBeInTheDocument();
    expect(screen.queryByText('Control Best')).not.toBeInTheDocument();

    const sharedTriggers = screen.getAllByRole('button', {
      name: /view 1 shared trait across rolls/i,
    });
    expect(sharedTriggers.length).toBeGreaterThanOrEqual(1);
    await user.click(sharedTriggers[0]);
    expect(screen.getByText('Shared traits across rolls')).toBeInTheDocument();
    expect(screen.getByText('Slideshot')).toBeInTheDocument();
    await user.keyboard('{Escape}');

    await user.click(screen.getByRole('button', { name: /focus top roll/i }));
    expect(onSelectRoll).toHaveBeenCalledWith(
      '882778888:inst-kc:1015611457,3161816588',
    );

    await user.click(
      screen.getByRole('button', {
        name: /focus roll precision instrument/i,
      }),
    );
    expect(onSelectRoll).toHaveBeenCalledWith(
      '882778888:inst-pi:3161816588,555281244',
    );
  });

  it('renders a mode-winning roll outside alternatives and omits the +N shared popover for identical-trait copies', () => {
    const identicalCopy1 = {
      rollKey: '358190158:inst-1:100,200',
      instanceId: 'inst-1',
      copyIndex: 1,
      traitPerks: [
        { hash: '100', name: 'Discord', icon: '/perks/discord.png' },
        { hash: '200', name: 'Master of Arms', icon: '/perks/moa.png' },
      ],
      differentiatingPerks: [],
      overall: {
        games: 10,
        wins: 7,
        losses: 3,
        winPct: 70,
        kd: 1.5,
        weaponKills: 50,
        precisionKills: 30,
        critKillPct: 60,
        meetsMinSample: true,
        modes: ['quickplay'] as const,
      },
      threeVsThree: {
        games: 0,
        wins: 0,
        losses: 0,
        winPct: 0,
        kd: 0,
        weaponKills: 0,
        precisionKills: 0,
        critKillPct: null,
        meetsMinSample: false,
        modes: [] as const,
      },
      sixVsSix: {
        games: 10,
        wins: 7,
        losses: 3,
        winPct: 70,
        kd: 1.5,
        weaponKills: 50,
        precisionKills: 30,
        critKillPct: 60,
        meetsMinSample: true,
        modes: ['quickplay'] as const,
      },
    };
    const offListTrialsWinner = {
      rollKey: '358190158:inst-5:100,300',
      instanceId: 'inst-5',
      traitPerks: [
        { hash: '100', name: 'Discord', icon: '/perks/discord.png' },
        { hash: '300', name: 'Opening Shot', icon: '/perks/os.png' },
      ],
      differentiatingPerks: [],
      overall: {
        games: 5,
        wins: 3,
        losses: 2,
        winPct: 60,
        kd: 1.3,
        weaponKills: 25,
        precisionKills: 20,
        critKillPct: 80,
        meetsMinSample: true,
        modes: ['trials'] as const,
      },
      threeVsThree: {
        games: 5,
        wins: 5,
        losses: 0,
        winPct: 100,
        kd: 2.1,
        weaponKills: 25,
        precisionKills: 20,
        critKillPct: 80,
        meetsMinSample: true,
        modes: ['trials'] as const,
      },
      sixVsSix: {
        games: 0,
        wins: 0,
        losses: 0,
        winPct: 0,
        kd: 0,
        weaponKills: 0,
        precisionKills: 0,
        critKillPct: null,
        meetsMinSample: false,
        modes: [] as const,
      },
    };

    render(
      <MemoryRouter>
        <MetricsAnchorInsights
          insights={{
            anchorLabel: 'Drang',
            matchCount: 15,
            unmetReasons: [],
          }}
          rollComparison={{
            status: 'ready',
            insight: {
              weaponHash: '358190158',
              weaponName: 'Drang',
              weaponTierType: 5,
              slot: 'energy',
              totalAttributedMatches: 15,
              unattributedMatches: 0,
              qualifyingCount: 5,
              sharedTraitPerks: identicalCopy1.traitPerks,
              top: {
                ...identicalCopy1,
                overall: {
                  ...identicalCopy1.overall,
                  modes: [...identicalCopy1.overall.modes],
                },
                threeVsThree: {
                  ...identicalCopy1.threeVsThree,
                  modes: [...identicalCopy1.threeVsThree.modes],
                },
                sixVsSix: {
                  ...identicalCopy1.sixVsSix,
                  modes: [...identicalCopy1.sixVsSix.modes],
                },
              },
              alternatives: [],
              winPctDelta: 10,
              kdDelta: 0.2,
              critKillPctDelta: -20,
              threeVsThreeModes: ['trials'],
              sixVsSixModes: ['quickplay'],
              threeVsThreeWinner: {
                mode: 'threeVsThree',
                modes: ['trials'],
                rollKey: offListTrialsWinner.rollKey,
                candidate: {
                  ...offListTrialsWinner,
                  overall: {
                    ...offListTrialsWinner.overall,
                    modes: [...offListTrialsWinner.overall.modes],
                  },
                  threeVsThree: {
                    ...offListTrialsWinner.threeVsThree,
                    modes: [...offListTrialsWinner.threeVsThree.modes],
                  },
                  sixVsSix: {
                    ...offListTrialsWinner.sixVsSix,
                    modes: [...offListTrialsWinner.sixVsSix.modes],
                  },
                },
                qualifyingCount: 2,
                winPctDelta: 40,
                kdDelta: 0.8,
                critKillPctDelta: 20,
              },
              hasModeSplitDivergence: false,
            },
          }}
        />
      </MemoryRouter>,
    );

    // Off-list Trials winner renders instead of falling back to "Needs 3+ Trials matches"
    expect(screen.getByText('Discord + Opening Shot')).toBeInTheDocument();
    expect(screen.getByText('+40% Win')).toBeInTheDocument();
    expect(
      screen.queryByText(/Needs 3\+ Trials matches/i),
    ).not.toBeInTheDocument();
    // Redundant "+2 shared" popover is hidden when differentiatingPerks is empty
    expect(
      screen.queryByRole('button', { name: /shared trait/i }),
    ).not.toBeInTheDocument();
  });

  it('includes Roll vs. Roll sample gap in the empty notice when no insight cards unlock', () => {
    render(
      <MemoryRouter>
        <MetricsAnchorInsights
          insights={{
            anchorLabel: 'Rose',
            matchCount: 6,
            unmetReasons: [],
          }}
          rollComparison={{
            status: 'insufficient_sample',
            gap: {
              code: 'single_qualifying_roll',
              weaponHash: '882778888',
              weaponName: 'Rose',
              slot: 'kinetic',
              totalMatches: 6,
              attributedMatches: 6,
              unattributedMatches: 0,
              distinctRollCount: 2,
              qualifyingCount: 1,
              topRollGames: 5,
              secondRollGames: 1,
              minGamesRequired: 5,
              minRollsRequired: 2,
            },
          }}
        />
      </MemoryRouter>,
    );

    expect(
      screen.getByText(
        /Only 1 Rose roll has 5\+ matches \(next closest has 1\/5\)/i,
      ),
    ).toBeInTheDocument();
  });
});

import '@testing-library/jest-dom';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import type { MetricsAnchorGearInsights } from '~/lib/metrics-gear-insights';

import { MetricsAnchorInsights } from './metrics-anchor-insights';

const FULL_INSIGHTS: MetricsAnchorGearInsights = {
  anchorLabel: 'Ace of Spades',
  matchCount: 14,
  unmetReasons: [],
  companionPairing: {
    anchorLabel: 'Ace of Spades',
    anchorSlot: 'kinetic',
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
      loadoutCount: 2,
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
        loadoutCount: 1,
        anchorKillSharePct: 45,
        partnerKillSharePct: 35,
      },
    ],
    winPctDelta: 25,
    kdDelta: 0.55,
  },
  exoticSynergy: {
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
          subtitle: 'Submachine Gun',
          icon: '/icons/multimach.png',
          tierType: 5,
          slot: 'kinetic',
          games: 4,
          wins: 3,
          losses: 1,
          winPct: 75,
          kd: 1.68,
          kdGain: 0.9,
          winPctGain: 50,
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
          wins: 3,
          losses: 1,
          winPct: 75,
          kd: 1.55,
          kdGain: 0.65,
          winPctGain: 42,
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

    render(
      <MemoryRouter>
        <MetricsAnchorInsights
          insights={FULL_INSIGHTS}
          loadoutBasePath="/profile/u1/c/c1/loadouts"
          onSelectPartner={onSelectPartner}
          onSelectExoticArmor={onSelectExoticArmor}
          onApplyMapPivot={onApplyMapPivot}
        />
      </MemoryRouter>,
    );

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
    const topExoticName = screen.getByText('St0mp-EE5');
    expect(topExoticName).toHaveClass('text-yellow-700');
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

    await user.click(
      mapScope.getByRole('button', { name: /multimach ccx/i }),
    );
    expect(onApplyMapPivot).toHaveBeenCalledWith(
      FULL_INSIGHTS.mapFit?.maps[0]?.pivot,
    );

    const loadoutLink = mapScope.getByRole('link', {
      name: /cqc sidearm build/i,
    });
    expect(loadoutLink).toHaveAttribute(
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
});

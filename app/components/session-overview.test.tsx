import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import type { Session } from '~/api';
import {
  generateMatchSeries,
  sessionMatchesToTelemetry,
  timeWindowToCustom,
} from '~/lib/metrics';
import { makeSessionMatch } from '~/test/session-fixtures';

import { SessionOverview } from './session-overview';

if (typeof window !== 'undefined' && !window.ResizeObserver) {
  class ResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  window.ResizeObserver = ResizeObserver;
  global.ResizeObserver = ResizeObserver;
}

const mockSession: Session = {
  id: 'sess-123',
  userId: 'user-1',
  characterId: 'char-1',
  name: 'Competitive Session',
  description: 'Road to Ascendant',
  startedAt: new Date('2024-08-29T10:00:00Z'),
  completedAt: new Date('2024-08-29T12:00:00Z'),
  status: 'complete',
  aggregateIds: ['agg-1'],
};

const mockMatch = makeSessionMatch({
  period: new Date('2024-08-29T10:30:00Z'),
  kills: 20,
  deaths: 10,
  assists: 5,
});

function makeSeries(match = mockMatch) {
  const telemetry = sessionMatchesToTelemetry([match]);
  return generateMatchSeries(
    telemetry,
    timeWindowToCustom('all-time', telemetry),
  );
}

describe('SessionOverview', () => {
  it('renders overall session stat metrics correctly', () => {
    render(
      <SessionOverview session={mockSession} matchSeries={makeSeries()} />,
    );

    expect(screen.getByText('Matches')).toBeInTheDocument();
    expect(screen.getByText('1')).toBeInTheDocument();
    expect(screen.getByText('1W–0L')).toBeInTheDocument();

    expect(screen.getByText('Win Rate')).toBeInTheDocument();
    expect(screen.getByText('100%')).toBeInTheDocument();

    expect(screen.getAllByText('K/D').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('2.00')).toBeInTheDocument();

    expect(screen.getByText('Efficiency')).toBeInTheDocument();
    expect(screen.getByText('2.50')).toBeInTheDocument();
  });

  it('shows the filtered kills alongside the existing K/D statistic', async () => {
    render(
      <SessionOverview
        session={mockSession}
        matchSeries={makeSeries()}
        kills={8}
        killsFiltered
        killBreakdown={{
          totalKills: 8,
          weapons: [{ name: 'Rose', kills: 6 }],
          otherWeaponKills: 0,
          abilityKills: 2,
        }}
      />,
    );

    expect(screen.getByText('2.00')).toBeInTheDocument();
    const trigger = screen.getByRole('button', {
      name: /8 filtered kills.*weapon kill breakdown/i,
    });
    await userEvent.setup().click(trigger);
    expect(screen.getByRole('dialog')).toHaveTextContent('6 of 8 kills (75%)');
  });

  it('renders performance graph wrapper without class or armor loadout details', () => {
    render(
      <SessionOverview session={mockSession} matchSeries={makeSeries()} />,
    );

    expect(screen.getByText('Session Performance Graph')).toBeInTheDocument();
    expect(screen.queryByText('Class & Armor Loadout')).not.toBeInTheDocument();
    expect(screen.queryByText('Class Stats Overview')).not.toBeInTheDocument();
    expect(screen.queryByText('Armor Pieces & Mods')).not.toBeInTheDocument();
  });

  it('renders Tracking Competitive status and starting division on active sessions with compTracking', () => {
    const activeCompSession: Session = {
      ...mockSession,
      status: 'pending',
      compTracking: {
        enabled: true,
        start: {
          divisionName: 'Ascendant III',
          points: 8950,
          stepIndex: 25,
          icon: '/common/destiny2_content/icons/ascendant.png',
        },
      },
    };

    render(<SessionOverview session={activeCompSession} />);

    expect(screen.getByText('Tracking Competitive')).toBeInTheDocument();
    expect(
      screen.getByText('Start: Ascendant III · 8,950 pts'),
    ).toBeInTheDocument();
  });

  it('renders start -> end rank progression and pointDelta on completed sessions with compTracking', () => {
    const completedCompSession: Session = {
      ...mockSession,
      status: 'complete',
      compTracking: {
        enabled: true,
        start: {
          divisionName: 'Platinum III',
          points: 5820,
          stepIndex: 21,
        },
        end: {
          divisionName: 'Platinum II',
          points: 6045,
          stepIndex: 22,
        },
        pointDelta: 225,
      },
    };

    render(
      <SessionOverview
        session={completedCompSession}
        matchSeries={makeSeries()}
      />,
    );

    expect(screen.getByText('(5,820)')).toBeInTheDocument();
    expect(screen.getByText('(6,045)')).toBeInTheDocument();
    expect(screen.getByText('Promoted')).toBeInTheDocument();
    expect(screen.getByText('+225 pts')).toBeInTheDocument();
  });

  it('renders negative win rate label with red styling instead of amber', () => {
    const lossMatch = {
      ...mockMatch,
      kills: 8,
      deaths: 14,
      assists: 2,
      won: false,
    };

    render(
      <SessionOverview
        session={mockSession}
        matchSeries={makeSeries(lossMatch)}
      />,
    );

    const negativeLabel = screen.getByText('Negative');
    expect(negativeLabel).toHaveClass('text-red-600');
    expect(negativeLabel).not.toHaveClass('text-amber-600');
  });
});

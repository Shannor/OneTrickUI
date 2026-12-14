import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import type { Profile, Session } from '~/api';

import { ActiveSessionCard } from './active-session-card';

const mockSession: Session = {
  id: 'sess-123',
  userId: 'user-456',
  characterId: 'char-789',
  name: 'Raid Night',
  description: 'Salvation Key Run',
  startedAt: new Date(),
  status: 'pending',
  aggregateIds: ['game-1', 'game-2', 'game-3'],
};

const mockProfile: Profile = {
  id: 'user-456',
  membershipId: 'mem-456',
  displayName: 'FireteamLeader',
  uniqueName: 'FireteamLeader#1111',
  characters: [],
};

describe('ActiveSessionCard', () => {
  it('renders session information and links to session page', () => {
    render(
      <MemoryRouter>
        <ActiveSessionCard session={mockSession} profile={mockProfile} />
      </MemoryRouter>,
    );

    expect(screen.getByText('Raid Night')).toBeInTheDocument();
    expect(screen.getByText('Active')).toBeInTheDocument();
    expect(screen.getByText('FireteamLeader')).toBeInTheDocument();
    expect(screen.getByText('Salvation Key Run')).toBeInTheDocument();
    expect(screen.getByText('3')).toBeInTheDocument();

    const linkElement = screen.getByRole('link');
    expect(linkElement).toHaveAttribute(
      'href',
      '/profile/user-456/c/char-789/sessions/sess-123',
    );
  });

  it('opens an ability-only breakdown from a button outside the session link', async () => {
    render(
      <MemoryRouter>
        <ActiveSessionCard
          session={{ ...mockSession, summary: { kills: 18, weaponKills: 0 } }}
        />
      </MemoryRouter>,
    );
    const trigger = screen.getByRole('button', {
      name: /weapon kill breakdown/i,
    });
    expect(trigger.closest('a')).toBeNull();
    await userEvent.setup().click(trigger);
    expect(screen.getByRole('dialog')).toHaveTextContent(
      '18 of 18 kills (100%)',
    );
    expect(screen.getByText('Abilities / Other')).toBeInTheDocument();
  });

  it('uses the existing weapon strip to open the breakdown', async () => {
    render(
      <MemoryRouter>
        <ActiveSessionCard
          session={{
            ...mockSession,
            summary: {
              kills: 20,
              weaponKills: 12,
              topWeapons: [{ name: 'Rose', kills: 12 }],
            },
          }}
        />
      </MemoryRouter>,
    );

    const trigger = screen.getByRole('button', {
      name: /rose.*weapon kill breakdown/i,
    });
    expect(trigger.closest('a')).toBeNull();
    await userEvent.setup().click(trigger);
    expect(screen.getByRole('dialog')).toHaveTextContent(
      '12 of 20 kills (60%)',
    );
  });

  it('shows weapon rarity on active sessions', () => {
    const session: Session = {
      ...mockSession,
      summary: {
        topWeapons: [
          { name: 'Ace of Spades', tierType: 6 },
          { name: 'Rose', tierTypeName: 'Legendary' },
        ],
      },
    };

    render(
      <MemoryRouter>
        <ActiveSessionCard session={session} profile={mockProfile} />
      </MemoryRouter>,
    );

    expect(screen.getByText('Ace of Spades')).toHaveClass(
      'font-sans',
      'text-yellow-700',
      'dark:text-yellow-400',
    );
    expect(screen.getByText('Rose')).toHaveClass(
      'font-sans',
      'text-purple-700',
      'dark:text-purple-400',
    );
  });

  it('renders character class below session name and display name + title on emblem banner', () => {
    const profileWithCharacter: Profile = {
      ...mockProfile,
      characters: [
        {
          id: 'char-789',
          class: 'Hunter',
          race: 'Human',
          light: 2010n,
          emblemURL: '/logo.svg',
          emblemBackgroundURL: '/hero-landing.svg',
          currentTitle: 'Flawless',
          emblemColor: { red: 0, green: 0, blue: 0, alpha: 1 },
        },
      ],
    };

    render(
      <MemoryRouter>
        <ActiveSessionCard
          session={mockSession}
          profile={profileWithCharacter}
        />
      </MemoryRouter>,
    );

    expect(screen.getByText('FireteamLeader')).toBeInTheDocument();
    expect(screen.getByText('Flawless')).toBeInTheDocument();
    expect(screen.getByText('Hunter')).toBeInTheDocument();
    expect(screen.getByText('2010')).toBeInTheDocument();
  });

  it('renders Competitive division and point delta when compTracking is enabled', () => {
    const compSession: Session = {
      ...mockSession,
      status: 'complete',
      compTracking: {
        enabled: true,
        start: {
          divisionName: 'Platinum II',
          points: 6910,
          stepIndex: 22,
        },
        end: {
          divisionName: 'Platinum I',
          points: 7135,
          stepIndex: 23,
        },
        pointDelta: 225,
      },
    };

    render(
      <MemoryRouter>
        <ActiveSessionCard session={compSession} profile={mockProfile} />
      </MemoryRouter>,
    );

    expect(screen.getByText(/Platinum I/)).toBeInTheDocument();
    expect(screen.getByText('(7,135)')).toBeInTheDocument();
    expect(screen.getByText('+225 pts')).toBeInTheDocument();
  });

  it('renders solo active sessions without fireteam chrome and displays compact companion pills when present', () => {
    const { rerender } = render(
      <MemoryRouter>
        <ActiveSessionCard session={mockSession} profile={mockProfile} />
      </MemoryRouter>,
    );

    expect(screen.queryByText('Fireteam')).not.toBeInTheDocument();

    const coPlaySession: Session = {
      ...mockSession,
      summary: {
        totalMatches: 4,
        companions: [
          {
            userId: 'user-tragic',
            displayName: 'Tragic',
            sharedMatches: 4,
            wins: 3,
            losses: 1,
            sessions: [
              {
                sessionId: 'sess-tragic',
                characterId: 'char-tragic',
                class: 'Titan',
                sharedMatches: 4,
              },
            ],
          },
        ],
      },
    };

    rerender(
      <MemoryRouter>
        <ActiveSessionCard session={coPlaySession} profile={mockProfile} />
      </MemoryRouter>,
    );

    expect(screen.getByText('Fireteam')).toBeInTheDocument();
    expect(screen.getByText('Tragic')).toBeInTheDocument();
    expect(screen.getByText('4 matches')).toBeInTheDocument();
    expect(screen.getByText('3W–1L')).toBeInTheDocument();
  });
});

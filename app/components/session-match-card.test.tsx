import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { makeSessionMatch } from '~/test/session-fixtures';

import {
  SessionMatchCard,
  hasMatchLoadoutConfidence,
} from './session-match-card';

describe('hasMatchLoadoutConfidence', () => {
  it('returns true for high, medium, and low confidence levels', () => {
    expect(hasMatchLoadoutConfidence('high')).toBe(true);
    expect(hasMatchLoadoutConfidence('medium')).toBe(true);
    expect(hasMatchLoadoutConfidence('low')).toBe(true);
    expect(hasMatchLoadoutConfidence('notFound')).toBe(false);
    expect(hasMatchLoadoutConfidence(undefined)).toBe(false);
  });
});

describe('SessionMatchCard', () => {
  it('renders Victory card with native game details link, composed slot, and card click handler', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();

    render(
      <MemoryRouter>
        <SessionMatchCard
          match={makeSessionMatch({ location: 'Burnout' })}
          activityPath="/profile/u-1/c/char-1/sessions/s-1/activities/inst-1"
          onSelect={onSelect}
        >
          <div>Fireteam Companion Slot</div>
        </SessionMatchCard>
      </MemoryRouter>,
    );

    const heading = screen.getByRole('heading', { name: 'Burnout' });
    expect(heading).toBeInTheDocument();
    expect(screen.getAllByText('VICTORY').length).toBeGreaterThan(0);
    expect(screen.getByText('2.00')).toBeInTheDocument();
    expect(screen.getByText('2.67')).toBeInTheDocument();
    expect(screen.getByText('Fireteam Companion Slot')).toBeInTheDocument();

    const detailsLink = screen.getByRole('link', { name: 'View Game Details' });
    expect(detailsLink).toHaveAttribute(
      'href',
      '/profile/u-1/c/char-1/sessions/s-1/activities/inst-1',
    );
    await user.click(detailsLink);
    expect(onSelect).not.toHaveBeenCalled();

    await user.click(heading);
    expect(onSelect).toHaveBeenCalledTimes(1);
  });

  it('renders Defeat banner when standing is non-zero', () => {
    render(
      <MemoryRouter>
        <SessionMatchCard
          match={makeSessionMatch({ won: false })}
          activityPath="/profile/u-1/c/char-1/activities/inst-1"
          onSelect={vi.fn()}
        />
      </MemoryRouter>,
    );

    expect(screen.getAllByText('DEFEAT').length).toBeGreaterThan(0);
  });

  it('renders combat stats in standard K/D/A order (Kills, Deaths, Assists)', () => {
    render(
      <MemoryRouter>
        <SessionMatchCard
          match={makeSessionMatch({ location: 'Burnout' })}
          activityPath="/profile/u-1/c/char-1/sessions/s-1/activities/inst-1"
          onSelect={vi.fn()}
        />
      </MemoryRouter>,
    );

    const killsEl = screen.getByText('Kills');
    const deathsEl = screen.getByText('Deaths');
    const assistsEl = screen.getByText('Assists');

    expect(
      killsEl.compareDocumentPosition(deathsEl) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      deathsEl.compareDocumentPosition(assistsEl) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });
});

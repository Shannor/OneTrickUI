import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import type { SessionCompanion } from '~/api';

import { SessionCompanionsBar } from './session-companions-bar';

const singleSessionCompanion: SessionCompanion = {
  userId: 'user-tragic',
  displayName: 'Tragic',
  sharedMatches: 3,
  wins: 2,
  losses: 1,
  sessions: [
    {
      sessionId: 'sess-tragic-1',
      characterId: 'char-tragic-titan',
      class: 'Titan',
      emblemUrl: '/img/titan.jpg',
      sharedMatches: 3,
    },
  ],
};

const multiSessionCompanion: SessionCompanion = {
  userId: 'user-swap',
  displayName: 'Swapper',
  sharedMatches: 4,
  wins: 3,
  losses: 1,
  sessions: [
    {
      sessionId: 'sess-swap-hunter',
      characterId: 'char-swap-hunter',
      class: 'Hunter',
      emblemUrl: '/img/hunter.jpg',
      sharedMatches: 3,
    },
    {
      sessionId: 'sess-swap-warlock',
      characterId: 'char-swap-warlock',
      class: 'Warlock',
      emblemUrl: '/img/warlock.jpg',
      sharedMatches: 1,
    },
  ],
};

function renderWithRouter(ui: React.ReactElement) {
  const router = createMemoryRouter([{ path: '/', element: ui }]);
  return render(<RouterProvider router={router} />);
}

describe('SessionCompanionsBar', () => {
  it('renders nothing for solo sessions', () => {
    const { container } = renderWithRouter(
      <SessionCompanionsBar
        companions={[]}
        selectedUserIds={[]}
        onToggleCompanion={vi.fn()}
        onClearFilters={vi.fn()}
      />,
    );

    expect(container.firstChild).toBeNull();
  });

  it('toggles teammate filter and renders direct session link for single-session companions', async () => {
    const user = userEvent.setup();
    const onToggleCompanion = vi.fn();

    renderWithRouter(
      <SessionCompanionsBar
        companions={[singleSessionCompanion]}
        totalMatches={6}
        selectedUserIds={[]}
        onToggleCompanion={onToggleCompanion}
        onClearFilters={vi.fn()}
      />,
    );

    const filterBtn = screen.getByRole('button', { name: /tragic/i });
    expect(filterBtn).not.toHaveAttribute('aria-pressed');
    expect(filterBtn).toHaveAttribute('data-filter-state', 'off');
    expect(screen.getByText('3/6 matches')).toBeInTheDocument();
    expect(screen.getByText('2W–1L')).toBeInTheDocument();

    await user.click(filterBtn);
    expect(onToggleCompanion).toHaveBeenCalledWith('user-tragic');

    const sessionLink = screen.getByRole('link', {
      name: /view tragic's session \(titan\)/i,
    });
    expect(sessionLink).toHaveAttribute(
      'href',
      '/profile/user-tragic/c/char-tragic-titan/sessions/sess-tragic-1',
    );
  });

  it('supports multi-select AND filter state, displays combined summary, and clears filters', async () => {
    const user = userEvent.setup();
    const onToggleCompanion = vi.fn();
    const onClearFilters = vi.fn();

    renderWithRouter(
      <SessionCompanionsBar
        companions={[singleSessionCompanion, multiSessionCompanion]}
        totalMatches={6}
        filteredCount={2}
        selectedUserIds={['user-tragic', 'user-swap']}
        onToggleCompanion={onToggleCompanion}
        onClearFilters={onClearFilters}
      />,
    );

    const tragicBtn = screen.getByRole('button', { name: /tragic/i });
    const swapperBtn = screen.getByRole('button', {
      name: /swapper.*matches/i,
    });
    expect(tragicBtn).not.toHaveAttribute('aria-pressed');
    expect(tragicBtn).toHaveAttribute('data-filter-state', 'include');
    expect(swapperBtn).not.toHaveAttribute('aria-pressed');
    expect(swapperBtn).toHaveAttribute('data-filter-state', 'include');
    expect(screen.getByText('2 of 6')).toBeInTheDocument();
    expect(screen.getByText('Tragic & Swapper')).toBeInTheDocument();

    await user.click(tragicBtn);
    expect(onToggleCompanion).toHaveBeenCalledWith('user-tragic');

    await user.click(screen.getByRole('button', { name: /clear filter/i }));
    expect(onClearFilters).toHaveBeenCalledTimes(1);
  });

  it('opens a multi-session popover listing every character session when a companion swapped characters', async () => {
    const user = userEvent.setup();
    renderWithRouter(
      <SessionCompanionsBar
        companions={[multiSessionCompanion]}
        totalMatches={6}
        selectedUserIds={[]}
        onToggleCompanion={vi.fn()}
        onClearFilters={vi.fn()}
      />,
    );

    const sessionsTrigger = screen.getByRole('button', {
      name: /view swapper's 2 sessions/i,
    });
    await user.click(sessionsTrigger);

    const hunterLink = screen.getByRole('link', { name: /hunter/i });
    expect(hunterLink).toHaveAttribute(
      'href',
      '/profile/user-swap/c/char-swap-hunter/sessions/sess-swap-hunter',
    );
    const warlockLink = screen.getByRole('link', { name: /warlock/i });
    expect(warlockLink).toHaveAttribute(
      'href',
      '/profile/user-swap/c/char-swap-warlock/sessions/sess-swap-warlock',
    );
  });

  it('renders excluded pill state with accessible labels, icon, and polite summary banner', async () => {
    const user = userEvent.setup();
    const onToggleCompanion = vi.fn();
    const onClearFilters = vi.fn();

    renderWithRouter(
      <SessionCompanionsBar
        companions={[singleSessionCompanion, multiSessionCompanion]}
        totalMatches={6}
        filteredCount={2}
        selectedUserIds={[]}
        excludedUserIds={['user-tragic']}
        onToggleCompanion={onToggleCompanion}
        onClearFilters={onClearFilters}
      />,
    );

    const tragicBtn = screen.getByRole('button', {
      name: /excluded: without tragic/i,
    });
    expect(tragicBtn).not.toHaveAttribute('aria-pressed');
    expect(tragicBtn).toHaveAttribute('data-filter-state', 'exclude');
    expect(tragicBtn).toHaveTextContent('Tragic');
    expect(tragicBtn.querySelector('svg')).toBeInTheDocument();

    const sessionLink = screen.getByRole('link', {
      name: /view tragic's session \(titan\)/i,
    });
    expect(sessionLink).toHaveAttribute(
      'href',
      '/profile/user-tragic/c/char-tragic-titan/sessions/sess-tragic-1',
    );

    const statusBanner = screen.getByRole('status');
    expect(statusBanner).toHaveAttribute('aria-live', 'polite');
    expect(statusBanner).toHaveTextContent(
      'Showing 2 of 6 matches without Tragic',
    );

    await user.click(tragicBtn);
    expect(onToggleCompanion).toHaveBeenCalledWith('user-tragic');

    await user.click(screen.getByRole('button', { name: /clear filter/i }));
    expect(onClearFilters).toHaveBeenCalledTimes(1);
  });

  it('renders mixed include and exclude filter states and combined summary copy', () => {
    renderWithRouter(
      <SessionCompanionsBar
        companions={[singleSessionCompanion, multiSessionCompanion]}
        totalMatches={6}
        filteredCount={1}
        selectedUserIds={['user-tragic']}
        excludedUserIds={['user-swap']}
        onToggleCompanion={vi.fn()}
        onClearFilters={vi.fn()}
      />,
    );

    const tragicBtn = screen.getByRole('button', {
      name: /included: with tragic/i,
    });
    const swapperBtn = screen.getByRole('button', {
      name: /excluded: without swapper/i,
    });
    expect(tragicBtn).not.toHaveAttribute('aria-pressed');
    expect(tragicBtn).toHaveAttribute('data-filter-state', 'include');
    expect(swapperBtn).not.toHaveAttribute('aria-pressed');
    expect(swapperBtn).toHaveAttribute('data-filter-state', 'exclude');
    expect(
      screen.getByRole('button', {
        name: /view swapper's 2 sessions/i,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        (_, node) =>
          node?.tagName === 'SPAN' &&
          node.textContent ===
            'Showing 1 of 6 matches with Tragic, without Swapper',
      ),
    ).toBeInTheDocument();
  });

  it('navigates to the companion session page when clicking the view session link', async () => {
    const user = userEvent.setup();
    const router = createMemoryRouter(
      [
        {
          path: '/profile/owner/c/char-owner/sessions/sess-owner',
          element: (
            <SessionCompanionsBar
              companions={[singleSessionCompanion]}
              totalMatches={6}
              selectedUserIds={[]}
              onToggleCompanion={vi.fn()}
              onClearFilters={vi.fn()}
            />
          ),
        },
        {
          path: '/profile/user-tragic/c/char-tragic-titan/sessions/sess-tragic-1',
          element: <div>Tragic Session Page</div>,
        },
      ],
      {
        initialEntries: ['/profile/owner/c/char-owner/sessions/sess-owner'],
      },
    );

    render(<RouterProvider router={router} />);

    const sessionLink = screen.getByRole('link', {
      name: /view tragic's session \(titan\)/i,
    });
    await user.click(sessionLink);

    expect(router.state.location.pathname).toBe(
      '/profile/user-tragic/c/char-tragic-titan/sessions/sess-tragic-1',
    );
    expect(screen.getByText('Tragic Session Page')).toBeInTheDocument();
  });
});

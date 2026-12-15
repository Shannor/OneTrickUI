import '@testing-library/jest-dom';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { Theme, ThemeProvider } from 'remix-themes';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { saveActiveCharacterCache } from '~/hooks/use-active-character-cache';

import { Sidebar } from './sidebar';

const mockUseRootData = vi.fn();
const mockUseOptionalProfileData = vi.fn();

vi.mock('~/hooks/use-route-loaders', () => ({
  useRootData: () => mockUseRootData(),
  useOptionalProfileData: () => mockUseOptionalProfileData(),
  useNavigationState: () => ({
    scope: 'idle',
    isNavigating: false,
    isCrossRoute: false,
    isSameRoute: false,
    isSubTab: false,
    isScopedPending: false,
    nextLocation: undefined,
  }),
}));

function renderSidebar({
  initialEntry = '/',
  onLogoutAction,
}: {
  initialEntry?: string;
  onLogoutAction?: () => void;
} = {}) {
  const router = createMemoryRouter(
    [
      {
        path: '/',
        element: (
          <ThemeProvider
            specifiedTheme={Theme.DARK}
            themeAction="/action/set-theme"
          >
            <Sidebar />
          </ThemeProvider>
        ),
        children: [
          { index: true, element: <div>Landing Content</div> },
          { path: 'sessions', element: <div>Community Sessions</div> },
          {
            path: 'profile/:id',
            element: <div>Character Select</div>,
          },
          {
            path: 'profile/:id/c/:characterId',
            element: <div>Character Overview</div>,
          },
          {
            path: 'profile/:id/c/:characterId/sessions',
            element: <div>Character Sessions</div>,
          },
        ],
      },
      {
        path: '/action/logout',
        action: () => {
          onLogoutAction?.();
          return { ok: true };
        },
      },
    ],
    { initialEntries: [initialEntry] },
  );

  const view = render(<RouterProvider router={router} />);
  const sidebar = view.container.querySelector<HTMLElement>(
    '[data-sidebar="sidebar"]',
  );
  if (!sidebar) {
    throw new Error('Expected sidebar container to render');
  }
  return { router, sidebar };
}

describe('Sidebar layout', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    mockUseRootData.mockReturnValue({ user: null });
    mockUseOptionalProfileData.mockReturnValue(undefined);
  });

  afterEach(() => {
    window.localStorage.clear();
  });

  it('renders public navigation and Sign In link for guests and hides Go back on landing', () => {
    renderSidebar({ initialEntry: '/' });

    expect(screen.getByRole('link', { name: 'Home' })).toHaveAttribute(
      'href',
      '/',
    );
    expect(screen.getByRole('link', { name: 'Sessions' })).toHaveAttribute(
      'href',
      '/sessions',
    );
    expect(screen.getByRole('link', { name: 'Search' })).toHaveAttribute(
      'href',
      '/search',
    );
    expect(screen.getByRole('link', { name: 'Sign In' })).toHaveAttribute(
      'href',
      '/login',
    );
    expect(
      screen.getByRole('button', { name: /what's new/i }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('navigation', { name: 'breadcrumb' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: 'My Sessions' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Go back' }),
    ).not.toBeInTheDocument();
  });

  it('persists the active owner character and builds own-profile links from cached character on public routes', async () => {
    mockUseRootData.mockReturnValue({
      user: {
        id: 'owner-1',
        displayName: 'Zone 6 Weegee',
        characters: [{ id: 'char-first' }, { id: 'char-hunter' }],
      },
    });
    mockUseOptionalProfileData.mockReturnValue({
      type: 'owner',
      isSignedIn: true,
      profile: {
        id: 'owner-1',
        displayName: 'Zone 6 Weegee',
        characters: [{ id: 'char-first' }, { id: 'char-hunter' }],
      },
      auth: { id: 'owner-1' },
    });

    const { router, sidebar } = renderSidebar({
      initialEntry: '/profile/owner-1/c/char-hunter',
    });

    await waitFor(() => {
      expect(window.localStorage.getItem('onetrick_active_char_owner-1')).toBe(
        'char-hunter',
      );
    });

    const breadcrumbs = screen.getByRole('navigation', { name: 'breadcrumb' });
    expect(
      within(breadcrumbs).getByRole('link', { name: 'Zone 6 Weegee' }),
    ).toHaveAttribute('href', '/profile/owner-1/c/char-hunter');
    expect(within(breadcrumbs).getByText('Overview')).toHaveAttribute(
      'aria-current',
      'page',
    );

    expect(
      within(sidebar).getByRole('link', { name: 'Overview' }),
    ).toHaveAttribute('href', '/profile/owner-1/c/char-hunter');
    expect(
      within(sidebar).getByRole('link', { name: 'My Sessions' }),
    ).toHaveAttribute('href', '/profile/owner-1/c/char-hunter/sessions');
    expect(
      within(sidebar).getByRole('link', { name: 'Loadouts' }),
    ).toHaveAttribute('href', '/profile/owner-1/c/char-hunter/loadouts');
    expect(
      within(sidebar).getByRole('link', { name: 'Metrics' }),
    ).toHaveAttribute('href', '/profile/owner-1/c/char-hunter/metrics');
    expect(
      within(sidebar).getByRole('link', { name: 'Fireteam' }),
    ).toHaveAttribute('href', '/profile/owner-1/c/char-hunter/fireteam');

    mockUseOptionalProfileData.mockReturnValue(undefined);
    await act(async () => {
      await router.navigate('/sessions');
    });

    expect(
      within(sidebar).getByRole('link', { name: 'My Sessions' }),
    ).toHaveAttribute('href', '/profile/owner-1/c/char-hunter/sessions');
  });

  it('falls back to /profile/:id when a signed-in user has no cached or profile characters', () => {
    mockUseRootData.mockReturnValue({
      user: {
        id: 'owner-empty',
        displayName: 'New Light',
        characters: [],
      },
    });

    renderSidebar({ initialEntry: '/sessions' });

    expect(screen.getByRole('link', { name: 'Overview' })).toHaveAttribute(
      'href',
      '/profile/owner-empty',
    );
    expect(screen.getByRole('link', { name: 'My Sessions' })).toHaveAttribute(
      'href',
      '/profile/owner-empty',
    );
    expect(screen.getByRole('link', { name: 'Fireteam' })).toHaveAttribute(
      'href',
      '/profile/owner-empty',
    );
  });

  it('shows inspected player links and Return to My Profile pointing to the signed-in user cached character', () => {
    saveActiveCharacterCache('owner-1', 'owner-cached-char');
    mockUseRootData.mockReturnValue({
      user: {
        id: 'owner-1',
        displayName: 'Zone 6 Weegee',
        characters: [{ id: 'owner-default-char' }],
      },
    });
    mockUseOptionalProfileData.mockReturnValue({
      type: 'viewer',
      isSignedIn: true,
      profile: {
        id: 'rival-2',
        displayName: 'Rival Guardian',
        characters: [{ id: 'rival-titan' }],
      },
      auth: { id: 'owner-1' },
    });

    renderSidebar({ initialEntry: '/profile/rival-2/c/rival-titan' });

    expect(
      screen.getByRole('link', { name: "Rival Guardian's Overview" }),
    ).toHaveAttribute('href', '/profile/rival-2/c/rival-titan');
    expect(screen.getByRole('link', { name: 'Loadouts' })).toHaveAttribute(
      'href',
      '/profile/rival-2/c/rival-titan/loadouts',
    );
    expect(
      screen.getByRole('link', { name: 'Return to My Profile' }),
    ).toHaveAttribute('href', '/profile/owner-1/c/owner-cached-char');
    expect(
      screen.queryByRole('link', { name: 'Fireteam' }),
    ).not.toBeInTheDocument();
  });

  it('submits POST /action/logout when clicking Log out from the user menu', async () => {
    const onLogoutAction = vi.fn();
    mockUseRootData.mockReturnValue({
      user: {
        id: 'owner-1',
        displayName: 'Zone 6 Weegee',
        characters: [{ id: 'char-1' }],
      },
    });

    const user = userEvent.setup();
    renderSidebar({ initialEntry: '/sessions', onLogoutAction });

    await user.click(screen.getByRole('button', { name: 'Zone 6 Weegee' }));
    await user.click(await screen.findByRole('menuitem', { name: /log out/i }));

    await waitFor(() => {
      expect(onLogoutAction).toHaveBeenCalledTimes(1);
    });
  });

  it('shows mobile Go back button on nested routes and navigates back up hierarchy', async () => {
    const user = userEvent.setup();
    const { router } = renderSidebar({
      initialEntry: '/profile/owner-1/c/char-1/sessions',
    });

    await user.click(screen.getByRole('button', { name: 'Go back' }));

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/profile/owner-1/c/char-1');
    });
  });
});

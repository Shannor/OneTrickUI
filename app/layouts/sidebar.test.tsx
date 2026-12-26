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
          {
            path: 'profile/:id/c/:characterId/sessions/:sessionId',
            element: <div>Session Detail</div>,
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
      screen.getByRole('link', { name: 'Sessions' }),
    ).toHaveAttribute('href', '/sessions');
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
      isOwner: true,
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
      within(sidebar).getAllByRole('link', { name: 'Sessions' }).at(-1),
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
      within(sidebar).getAllByRole('link', { name: 'Sessions' }).at(-1),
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
    expect(
      screen.getAllByRole('link', { name: 'Sessions' })[1],
    ).toHaveAttribute('href', '/profile/owner-empty');
    expect(screen.getByRole('link', { name: 'Fireteam' })).toHaveAttribute(
      'href',
      '/profile/owner-empty',
    );
  });

  it('shows framed inspection navigation and mobile context bar when a signed-in user views another player', () => {
    saveActiveCharacterCache('owner-1', 'owner-cached-char');
    mockUseRootData.mockReturnValue({
      user: {
        id: 'owner-1',
        displayName: 'Zone 6 Weegee',
        characters: [{ id: 'owner-default-char' }, { id: 'owner-cached-char' }],
      },
    });
    mockUseOptionalProfileData.mockReturnValue({
      type: 'viewer',
      isOwner: false,
      isSignedIn: true,
      profile: {
        id: 'rival-2',
        displayName: 'Rival Guardian',
        characters: [{ id: 'rival-titan' }],
      },
      auth: { id: 'owner-1' },
    });

    const { sidebar } = renderSidebar({
      initialEntry: '/profile/rival-2/c/rival-titan',
    });

    const sidebarLinks = within(sidebar).getAllByRole('link');
    const searchIndex = sidebarLinks.findIndex(
      (link) => link.textContent === 'Search',
    );
    const backIndex = sidebarLinks.findIndex(
      (link) => link.textContent === 'Back to My Profile',
    );
    expect(searchIndex).toBeGreaterThanOrEqual(0);
    expect(backIndex).toBe(searchIndex + 1);
    expect(sidebarLinks[backIndex]).toHaveAttribute(
      'href',
      '/profile/owner-1/c/owner-cached-char',
    );

    const inspectingGroup = sidebar.querySelector<HTMLElement>(
      '[data-inspecting-group="true"]',
    );
    expect(inspectingGroup).not.toBeNull();
    expect(
      within(inspectingGroup!).getByText('Inspecting'),
    ).toBeInTheDocument();
    expect(
      within(inspectingGroup!).getByText('Rival Guardian'),
    ).toBeInTheDocument();
    expect(
      within(inspectingGroup!).getByRole('link', { name: 'Overview' }),
    ).toHaveAttribute('href', '/profile/rival-2/c/rival-titan');
    expect(
      within(inspectingGroup!).getByRole('link', { name: 'Sessions' }),
    ).toHaveAttribute('href', '/profile/rival-2/c/rival-titan/sessions');
    expect(
      within(inspectingGroup!).getByRole('link', { name: 'Loadouts' }),
    ).toHaveAttribute('href', '/profile/rival-2/c/rival-titan/loadouts');
    expect(
      within(inspectingGroup!).getByRole('link', { name: 'Metrics' }),
    ).toHaveAttribute('href', '/profile/rival-2/c/rival-titan/metrics');

    expect(within(sidebar).queryByText('Guardians')).not.toBeInTheDocument();
    expect(
      within(sidebar).queryByRole('link', { name: 'Fireteam' }),
    ).not.toBeInTheDocument();

    const contextBar = screen.getByRole('region', {
      name: "Viewing Rival Guardian's profile",
    });
    expect(contextBar).toHaveTextContent("Viewing Rival Guardian's profile");
    expect(
      within(contextBar).getByRole('link', { name: 'Return to My Profile' }),
    ).toHaveAttribute('href', '/profile/owner-1/c/owner-cached-char');
  });

  it.each(['sessions', 'sessions/session-1'])(
    'marks only the inspected Sessions link as current on %s',
    (subroute) => {
      mockUseRootData.mockReturnValue({
        user: {
          id: 'owner-1',
          displayName: 'Zone 6 Weegee',
          characters: [{ id: 'owner-default-char' }],
        },
      });
      mockUseOptionalProfileData.mockReturnValue({
        type: 'viewer',
        isOwner: false,
        isSignedIn: true,
        profile: {
          id: 'rival-2',
          displayName: 'Rival Guardian',
          characters: [{ id: 'rival-titan' }],
        },
        auth: { id: 'owner-1' },
      });

      const { sidebar } = renderSidebar({
        initialEntry: `/profile/rival-2/c/rival-titan/${subroute}`,
      });

      const inspectingGroup = sidebar.querySelector<HTMLElement>(
        '[data-inspecting-group="true"]',
      );
      const links = within(inspectingGroup!);
      expect(links.queryAllByRole('link', { current: 'page' })).toEqual([
        links.getByRole('link', { name: 'Sessions' }),
      ]);
    },
  );

  it.each([
    {
      scenario: 'the cached Guardian was deleted and other Guardians remain',
      cachedId: 'owner-deleted-char',
      characters: [{ id: 'owner-default-char' }, { id: 'owner-other-char' }],
      returnUrl: '/profile/owner-1/c/owner-default-char',
    },
    {
      scenario: 'the cached Guardian was deleted and no Guardians remain',
      cachedId: 'owner-deleted-char',
      characters: [],
      returnUrl: '/profile/owner-1',
    },
    {
      scenario: 'the player has no cached or available Guardians',
      cachedId: undefined,
      characters: [],
      returnUrl: '/profile/owner-1',
    },
  ])(
    'falls back on both return links when $scenario',
    ({ cachedId, characters, returnUrl }) => {
      if (cachedId) {
        saveActiveCharacterCache('owner-1', cachedId);
      }
      mockUseRootData.mockReturnValue({
        user: {
          id: 'owner-1',
          displayName: 'New Light',
          characters,
        },
      });
      mockUseOptionalProfileData.mockReturnValue({
        type: 'viewer',
        isOwner: false,
        isSignedIn: true,
        profile: {
          id: 'rival-2',
          displayName: 'Rival Guardian',
          characters: [{ id: 'rival-titan' }],
        },
        auth: { id: 'owner-1' },
      });

      const { sidebar } = renderSidebar({
        initialEntry: '/profile/rival-2/c/rival-titan',
      });

      expect(
        within(sidebar).getByRole('link', { name: 'Back to My Profile' }),
      ).toHaveAttribute('href', returnUrl);
      expect(
        screen.getByRole('link', { name: 'Return to My Profile' }),
      ).toHaveAttribute('href', returnUrl);
    },
  );

  it('returns to the signed-in owner Overview when clicking the desktop or mobile return button', async () => {
    const user = userEvent.setup();
    saveActiveCharacterCache('owner-1', 'owner-cached-char');
    mockUseRootData.mockReturnValue({
      user: {
        id: 'owner-1',
        displayName: 'Zone 6 Weegee',
        characters: [{ id: 'owner-default-char' }, { id: 'owner-cached-char' }],
      },
    });
    mockUseOptionalProfileData.mockReturnValue({
      type: 'viewer',
      isOwner: false,
      isSignedIn: true,
      profile: {
        id: 'rival-2',
        displayName: 'Rival Guardian',
        characters: [{ id: 'rival-titan' }],
      },
      auth: { id: 'owner-1' },
    });

    const { router, sidebar } = renderSidebar({
      initialEntry: '/profile/rival-2/c/rival-titan',
    });

    await user.click(
      within(sidebar).getByRole('link', { name: 'Back to My Profile' }),
    );
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(
        '/profile/owner-1/c/owner-cached-char',
      );
    });

    mockUseOptionalProfileData.mockReturnValue({
      type: 'owner',
      isOwner: true,
      isSignedIn: true,
      profile: {
        id: 'owner-1',
        displayName: 'Zone 6 Weegee',
        characters: [{ id: 'owner-cached-char' }],
      },
      auth: { id: 'owner-1' },
    });
    await act(async () => {
      await router.navigate('/profile/owner-1/c/owner-cached-char');
    });

    expect(
      screen.queryByRole('region', { name: /viewing .* profile/i }),
    ).not.toBeInTheDocument();
    expect(
      sidebar.querySelector('[data-inspecting-group="true"]'),
    ).not.toBeInTheDocument();
    expect(
      within(sidebar).queryByRole('link', { name: 'Back to My Profile' }),
    ).not.toBeInTheDocument();
    expect(within(sidebar).getByText('Profile')).toBeInTheDocument();
    expect(within(sidebar).getByText('Guardians')).toBeInTheDocument();
    expect(
      within(sidebar).getByRole('link', { name: 'Fireteam' }),
    ).toBeInTheDocument();

    mockUseOptionalProfileData.mockReturnValue({
      type: 'viewer',
      isOwner: false,
      isSignedIn: true,
      profile: {
        id: 'rival-2',
        displayName: 'Rival Guardian',
        characters: [{ id: 'rival-titan' }],
      },
      auth: { id: 'owner-1' },
    });
    await act(async () => {
      await router.navigate('/profile/rival-2/c/rival-titan');
    });

    await user.click(
      screen.getByRole('link', { name: 'Return to My Profile' }),
    );
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(
        '/profile/owner-1/c/owner-cached-char',
      );
    });
  });

  it('keeps return actions visible without mislabeled nav sections on another player character-select route', () => {
    saveActiveCharacterCache('owner-1', 'owner-cached-char');
    mockUseRootData.mockReturnValue({
      user: {
        id: 'owner-1',
        displayName: 'Zone 6 Weegee',
        characters: [{ id: 'owner-default-char' }, { id: 'owner-cached-char' }],
      },
    });
    mockUseOptionalProfileData.mockReturnValue({
      type: 'viewer',
      isOwner: false,
      isSignedIn: true,
      profile: {
        id: 'rival-2',
        displayName: 'Rival Guardian',
        characters: [{ id: 'rival-titan' }],
      },
      auth: { id: 'owner-1' },
    });

    const { sidebar } = renderSidebar({
      initialEntry: '/profile/rival-2',
    });

    expect(
      within(sidebar).getByRole('link', { name: 'Back to My Profile' }),
    ).toHaveAttribute('href', '/profile/owner-1/c/owner-cached-char');
    expect(
      screen.getByRole('region', { name: "Viewing Rival Guardian's profile" }),
    ).toBeInTheDocument();
    expect(
      sidebar.querySelector('[data-inspecting-group="true"]'),
    ).not.toBeInTheDocument();
    expect(within(sidebar).queryByText('Profile')).not.toBeInTheDocument();
    expect(within(sidebar).queryByText('Guardians')).not.toBeInTheDocument();
  });

  it('shows public profile links without inspection chrome for signed-out viewers', () => {
    mockUseOptionalProfileData.mockReturnValue({
      type: 'viewer',
      isOwner: false,
      isSignedIn: false,
      profile: {
        id: 'rival-2',
        displayName: 'Rival Guardian',
        characters: [{ id: 'rival-titan' }],
      },
    });

    const { sidebar } = renderSidebar({
      initialEntry: '/profile/rival-2/c/rival-titan',
    });

    expect(
      screen.queryByRole('region', { name: /viewing .* profile/i }),
    ).not.toBeInTheDocument();
    expect(
      sidebar.querySelector('[data-inspecting-group="true"]'),
    ).not.toBeInTheDocument();
    expect(
      within(sidebar).queryByRole('link', { name: 'Back to My Profile' }),
    ).not.toBeInTheDocument();
    expect(within(sidebar).queryByText('Profile')).not.toBeInTheDocument();
    expect(within(sidebar).queryByText('Guardians')).not.toBeInTheDocument();
    const profileGroup = within(sidebar)
      .getByText('Rival Guardian')
      .closest<HTMLElement>('[data-sidebar="group"]');
    expect(profileGroup).not.toBeNull();
    expect(
      within(profileGroup!).getByRole('link', { name: 'Overview' }),
    ).toHaveAttribute('href', '/profile/rival-2/c/rival-titan');
    expect(
      within(profileGroup!).getByRole('link', { name: 'Sessions' }),
    ).toHaveAttribute('href', '/profile/rival-2/c/rival-titan/sessions');
    expect(
      within(profileGroup!).getByRole('link', { name: 'Loadouts' }),
    ).toHaveAttribute('href', '/profile/rival-2/c/rival-titan/loadouts');
    expect(
      within(profileGroup!).getByRole('link', { name: 'Metrics' }),
    ).toHaveAttribute('href', '/profile/rival-2/c/rival-titan/metrics');
    expect(
      within(sidebar).getByRole('link', { name: 'Sign In' }),
    ).toHaveAttribute('href', '/login');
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

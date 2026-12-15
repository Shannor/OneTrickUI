import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getAuth, getCachedUser } from '~/.server/auth';
import { cacheControlContext } from '~/.server/cache-control';
import { getSessions } from '~/api';
import { apiError, apiOk, makeOneTrickError } from '~/test/api-helpers';
import { makeLoaderArgs, makeRouterContext } from '~/test/router-helpers';

import { CommunitySessionsPage, loader } from './community-sessions';

vi.mock('~/.server/auth', () => ({
  getAuth: vi.fn(),
  getCachedUser: vi.fn(),
}));

vi.mock('~/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('~/api')>();
  return {
    ...actual,
    getSessions: vi.fn(),
  };
});

vi.mock('react-router', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-router')>();
  return {
    ...actual,
    useLoaderData: () => ({
      sessions: [],
      profiles: {},
      auth: null,
      page: 1,
      status: 'all',
    }),
  };
});

describe('CommunitySessionsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders Sessions header and clean filter links without trailing ?', () => {
    const router = createMemoryRouter(
      [
        {
          path: '/sessions',
          element: <CommunitySessionsPage />,
        },
      ],
      { initialEntries: ['/sessions'] },
    );

    render(<RouterProvider router={router} />);

    expect(
      screen.getByRole('heading', { level: 1, name: /sessions/i }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'All Sessions' })).toHaveAttribute(
      'href',
      '/sessions',
    );
    expect(screen.getByRole('link', { name: 'Active Only' })).toHaveAttribute(
      'href',
      '/sessions?status=pending',
    );
    expect(
      screen.getByRole('link', { name: 'Completed Only' }),
    ).toHaveAttribute('href', '/sessions?status=complete');

    const links = screen.getAllByRole('link', { name: /sign in to track/i });
    expect(links.length).toBeGreaterThan(0);
    expect(links[0]).toHaveAttribute('href', '/login');
  });

  it('sanitizes amp; query params, clamps count <= 30, and normalizes invalid status in loader', async () => {
    vi.mocked(getAuth).mockResolvedValueOnce(undefined);
    vi.mocked(getSessions).mockResolvedValueOnce(apiOk([]));
    vi.mocked(getCachedUser).mockResolvedValue(
      apiError(makeOneTrickError({ message: 'Not Found' }), 404),
    );

    const context = makeRouterContext((ctx) => {
      ctx.set(cacheControlContext, { publicEligible: false, optOut: false });
    });

    const result = await loader(
      makeLoaderArgs({
        request: 'https://d2onetrick.com/sessions?amp;page=2&status=bogus',
        context,
      }),
    );

    expect(result.page).toBe(2);
    expect(result.status).toBe('all');
    expect(getSessions).toHaveBeenCalledWith({
      query: {
        count: 12,
        page: 1,
      },
    });
    expect(context.get(cacheControlContext)).toEqual({
      publicEligible: true,
      optOut: false,
    });
  });
});

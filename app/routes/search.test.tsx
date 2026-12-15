import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import { createRoutesStub } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getAuth } from '~/.server/auth';
import { type SearchUserResult, search } from '~/api';
import {
  apiError,
  apiOk,
  makeAuthResponse,
  makeCharacter,
  makeOneTrickError,
} from '~/test/api-helpers';
import { makeLoaderArgs } from '~/test/router-helpers';

import { Search, type SearchLoaderData, loader } from './search';

const mockLogSet = vi.fn();
const mockLogError = vi.fn();

vi.mock('~/.server/auth', () => ({
  getAuth: vi.fn(),
}));

vi.mock('~/.server/logger', () => ({
  getRequestLogger: () => ({
    set: mockLogSet,
    error: mockLogError,
  }),
}));

vi.mock('~/api', () => ({
  search: vi.fn(),
}));

const recordedUser: SearchUserResult = {
  isRecorded: true,
  userId: 'TTXWDT9pzDEA0XiO1iAc',
  primaryMembershipId: '4611686018467890123',
  displayName: 'Zone 6 Weegee',
  uniqueName: 'Zone 6 Weegee#1234',
  alternateNames: [],
  characters: [
    makeCharacter({
      id: '2305843009261519028',
      light: 2010n,
      emblemURL: '/common/destiny2_content/icons/hunter.jpg',
      emblemBackgroundURL: '/common/destiny2_content/icons/bg.jpg',
      currentTitle: 'Flawless',
      emblemColor: { red: 0, green: 0, blue: 0, alpha: 255 },
      race: 'Human',
      class: 'Hunter',
    }),
  ],
};

const unrecordedUser: SearchUserResult = {
  isRecorded: false,
  primaryMembershipId: '4611686018499999999',
  displayName: 'NewGuardian',
  uniqueName: 'NewGuardian#5678',
  alternateNames: [],
};

function renderSearchPage(loaderData: SearchLoaderData) {
  const Stub = createRoutesStub([
    {
      id: 'search',
      path: '/search',
      Component: Search,
    },
  ]);
  return render(
    <Stub
      initialEntries={['/search']}
      hydrationData={{ loaderData: { search: loaderData } }}
    />,
  );
}

describe('Search route loader', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('skips API call when query is empty for signed-out user', async () => {
    vi.mocked(getAuth).mockResolvedValue(undefined);

    const result = await loader(
      makeLoaderArgs({
        request: 'http://localhost:5173/search',
        pattern: '/search',
      }),
    );

    expect(search).not.toHaveBeenCalled();
    expect(result).toEqual({
      query: '',
      page: 0,
      results: [],
      hasMore: false,
      isSignedIn: false,
      currentUserId: undefined,
    });
    expect(mockLogSet).toHaveBeenCalledWith(
      expect.objectContaining({
        route: 'routes/search',
        user: { authenticated: false, id: undefined },
        search: expect.objectContaining({ hasQuery: false, page: 0 }),
      }),
    );
  });

  it('searches with q and page params for signed-in user and logs recorded count', async () => {
    vi.mocked(getAuth).mockResolvedValue(
      makeAuthResponse({ id: 'TTXWDT9pzDEA0XiO1iAc' }),
    );
    vi.mocked(search).mockResolvedValue(
      apiOk({ results: [recordedUser, unrecordedUser], hasMore: true }),
    );

    const result = await loader(
      makeLoaderArgs({
        request: 'http://localhost:5173/search?q=Weegee%231234&page=1',
        pattern: '/search',
      }),
    );

    expect(search).toHaveBeenCalledWith({
      body: { prefix: 'Weegee#1234', page: 1 },
    });
    expect(result).toEqual({
      query: 'Weegee#1234',
      page: 1,
      results: [recordedUser, unrecordedUser],
      hasMore: true,
      isSignedIn: true,
      currentUserId: 'TTXWDT9pzDEA0XiO1iAc',
    });
    expect(mockLogSet).toHaveBeenCalledWith(
      expect.objectContaining({
        user: { authenticated: true, id: 'TTXWDT9pzDEA0XiO1iAc' },
        search: expect.objectContaining({
          hasQuery: true,
          hasDiscriminator: true,
          page: 1,
          resultCount: 2,
          recordedCount: 1,
          hasMore: true,
        }),
      }),
    );
  });

  it('supports legacy query param and clamps negative page to 0', async () => {
    vi.mocked(getAuth).mockResolvedValue(undefined);
    vi.mocked(search).mockResolvedValue(apiOk({ results: [], hasMore: false }));

    const result = await loader(
      makeLoaderArgs({
        request: 'http://localhost:5173/search?query=Guardian&page=-3',
        pattern: '/search',
      }),
    );

    expect(search).toHaveBeenCalledWith({
      body: { prefix: 'Guardian', page: 0 },
    });
    expect(result.query).toBe('Guardian');
    expect(result.page).toBe(0);
  });

  it('handles backend errors gracefully and logs structured API error payload', async () => {
    vi.mocked(getAuth).mockResolvedValue(undefined);
    vi.mocked(search).mockResolvedValue(
      apiError(
        makeOneTrickError({
          message: 'Internal error',
          status: 'DestinyServerDown',
        }),
        503,
      ),
    );

    const result = await loader(
      makeLoaderArgs({
        request: 'http://localhost:5173/search?q=Guardian',
        pattern: '/search',
      }),
    );

    expect(result.results).toEqual([]);
    expect(result.errorMessage).toBe(
      'Unable to search Guardians right now. Please try again.',
    );
    expect(mockLogError).toHaveBeenCalledWith('Player search request failed', {
      search: {
        page: 0,
        queryLength: 8,
        status: 503,
        apiError: { message: 'Internal error', status: 'DestinyServerDown' },
      },
    });
  });

  it('preserves thrown Error instances in evlog when search request rejects', async () => {
    const networkError = new Error('fetch failed');
    vi.mocked(getAuth).mockResolvedValue(undefined);
    vi.mocked(search).mockRejectedValue(networkError);

    const result = await loader(
      makeLoaderArgs({
        request: 'http://localhost:5173/search?q=Guardian',
        pattern: '/search',
      }),
    );

    expect(result.results).toEqual([]);
    expect(result.errorMessage).toBe(
      'Unable to search Guardians right now. Please try again.',
    );
    expect(mockLogError).toHaveBeenCalledWith(networkError, {
      search: {
        page: 0,
        queryLength: 8,
        status: undefined,
      },
    });
  });
});

describe('Search route component', () => {
  it('renders 1 Trick title and initial empty prompt when no query is provided', () => {
    renderSearchPage({
      query: '',
      page: 0,
      results: [],
      hasMore: false,
      isSignedIn: false,
    });

    expect(document.title).toBe('Search Guardians | 1 Trick');
    expect(
      screen.getByRole('heading', { level: 1, name: /search guardians/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/look up any destiny 2 guardian/i),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: /start recording/i }),
    ).toHaveAttribute('href', '/login');
  });

  it('renders mixed recorded and unrecorded results with dynamic 1 Trick title and pagination', () => {
    renderSearchPage({
      query: 'Weegee',
      page: 0,
      results: [recordedUser, unrecordedUser],
      hasMore: true,
      isSignedIn: false,
    });

    expect(document.title).toBe('Search "Weegee" | 1 Trick');
    expect(screen.getByText('Recorded on 1 Trick')).toBeInTheDocument();
    expect(screen.getByText('Not Recorded')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /view profile/i })).toHaveAttribute(
      'href',
      '/profile/TTXWDT9pzDEA0XiO1iAc',
    );
    expect(screen.getByRole('link', { name: /next/i })).toHaveAttribute(
      'href',
      '/search?q=Weegee&page=1',
    );
  });

  it('renders zero-results state with Share 1 Trick and hides /login when signed in', () => {
    renderSearchPage({
      query: 'NoSuchGuardian',
      page: 0,
      results: [],
      hasMore: false,
      isSignedIn: true,
    });

    expect(screen.getByText(/no guardians found for/i)).toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: /start recording/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /share 1 trick/i }),
    ).toBeInTheDocument();
  });

  it('renders zero-results state with Start Recording and Share 1 Trick CTAs when signed out', () => {
    renderSearchPage({
      query: 'NoSuchGuardian',
      page: 0,
      results: [],
      hasMore: false,
      isSignedIn: false,
    });

    expect(screen.getByText(/no guardians found for/i)).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: /start recording/i }),
    ).toHaveAttribute('href', '/login');
    expect(
      screen.getByRole('button', { name: /share 1 trick/i }),
    ).toBeInTheDocument();
  });

  it('renders error banner preserving page on Try Again when backend search fails', () => {
    renderSearchPage({
      query: 'Guardian',
      page: 2,
      results: [],
      hasMore: false,
      isSignedIn: false,
      errorMessage: 'Unable to search Guardians right now. Please try again.',
    });

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Unable to search Guardians right now. Please try again.',
    );
    expect(screen.getByRole('link', { name: /try again/i })).toHaveAttribute(
      'href',
      '/search?q=Guardian&page=2',
    );
  });
});

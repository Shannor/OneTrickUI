import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentProps } from 'react';
import { createRoutesStub } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cacheControlContext } from '~/.server/cache-control';
import { getUserSessions } from '~/api';
import { apiOk } from '~/test/api-helpers';
import { makeLoaderArgs, makeRouterContext } from '~/test/router-helpers';
import { makeSession } from '~/test/session-fixtures';

import Sessions, { loader } from './sessions';

vi.mock('~/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('~/api')>();
  return {
    ...actual,
    getUserSessions: vi.fn(),
  };
});

vi.mock('react-router', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-router')>();
  return {
    ...actual,
    useFetcher: () => ({
      state: 'idle',
      Form: (props: React.FormHTMLAttributes<HTMLFormElement>) => (
        <form {...props} />
      ),
    }),
  };
});

vi.mock('~/hooks/use-route-loaders', () => ({
  useProfileData: () => ({
    type: 'owner',
    profile: { id: '123', displayName: 'Guardian' },
    character: { characterId: 'char-1' },
  }),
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

type SessionsLoadedData = Extract<
  ComponentProps<typeof Sessions>['loaderData'],
  { characterId: string }
>;

const pendingGoals = new Promise<undefined>(() => {});

function renderSessionsRoute(
  loaderData: Omit<SessionsLoadedData, 'goals'> & {
    goals?: SessionsLoadedData['goals'];
  },
  entry = '/profile/123/c/char-1/sessions',
) {
  const fullLoaderData: SessionsLoadedData = {
    goals: pendingGoals,
    ...loaderData,
  };
  const Stub = createRoutesStub([
    {
      id: 'sessions',
      path: '/profile/:id/c/:characterId/sessions',
      Component: Sessions,
    },
  ]);

  return render(
    <Stub
      initialEntries={[entry]}
      hydrationData={{ loaderData: { sessions: fullLoaderData } }}
    />,
  );
}

describe('Sessions page component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders "No Sessions" when data is empty and no active session exists', async () => {
    const user = userEvent.setup();
    renderSessionsRoute({
      data: [],
      current: undefined,
      page: 0,
      characterId: 'char-1',
    });

    expect(screen.getByText('No Sessions')).toBeInTheDocument();
    expect(screen.queryByText(/undefined/i)).not.toBeInTheDocument();

    const startButton = screen.getByRole('button', {
      name: /start first session/i,
    });
    expect(startButton).toBeInTheDocument();

    await user.click(startButton);

    const checkbox = screen.getByRole('checkbox', {
      name: /track competitive score/i,
    });
    expect(checkbox).toBeInTheDocument();

    const form = checkbox.closest('form');
    expect(form).toHaveAttribute('action', '/action/start-session');
    expect(form).toHaveAttribute('method', 'post');
  });

  it('renders "No Completed Sessions" when an active session exists but no completed sessions exist', () => {
    const mockActiveSession = makeSession({
      id: 'sess-active',
      userId: '123',
      characterId: 'char-1',
      name: 'Active Trial Run',
      startedAt: new Date(),
      status: 'pending',
      aggregateIds: [],
    });

    renderSessionsRoute({
      data: [],
      current: mockActiveSession,
      page: 0,
      characterId: 'char-1',
    });

    expect(screen.getByText('No Completed Sessions')).toBeInTheDocument();
    expect(screen.queryByText(/undefined/i)).not.toBeInTheDocument();
  });

  it('renders clean pathname without trailing ? when paging back to page 1', () => {
    const completedSessions = Array.from({ length: 10 }, (_, i) =>
      makeSession({
        id: `sess-${i + 1}`,
        userId: '123',
        characterId: 'char-1',
        name: `Session ${i + 1}`,
        startedAt: new Date('2026-11-29T00:00:00Z'),
        completedAt: new Date('2026-11-29T01:00:00Z'),
        status: 'complete',
        aggregateIds: [],
      }),
    );

    renderSessionsRoute(
      {
        data: completedSessions,
        current: undefined,
        page: 2,
        characterId: 'char-1',
      },
      '/profile/123/c/char-1/sessions?page=2',
    );

    expect(screen.getByRole('link', { name: /previous/i })).toHaveAttribute(
      'href',
      '/profile/123/c/char-1/sessions',
    );
    expect(screen.getByRole('link', { name: /next/i })).toHaveAttribute(
      'href',
      '/profile/123/c/char-1/sessions?page=3',
    );
  });
});

describe('Sessions loader', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('passes OpenAPI-compliant count <= 30 and safely handles non-integer and amp; page params', async () => {
    vi.mocked(getUserSessions)
      .mockResolvedValueOnce(apiOk([]))
      .mockResolvedValueOnce(apiOk([]));

    const context = makeRouterContext((ctx) => {
      ctx.set(cacheControlContext, { publicEligible: false, optOut: false });
    });

    const result = await loader(
      makeLoaderArgs({
        params: { id: 'user-1', characterId: 'char-1' },
        request:
          'https://d2onetrick.com/profile/user-1/c/char-1/sessions?page=1.5',
        context,
      }),
    );

    expect(result.page).toBe(1);
    expect(getUserSessions).toHaveBeenNthCalledWith(1, {
      path: { userId: 'user-1' },
      query: {
        count: BigInt(10),
        page: BigInt(0),
        characterId: 'char-1',
        status: 'complete',
      },
    });
    expect(getUserSessions).toHaveBeenNthCalledWith(2, {
      path: { userId: 'user-1' },
      query: {
        count: BigInt(1),
        page: BigInt(0),
        characterId: 'char-1',
        status: 'pending',
      },
    });
    expect(context.get(cacheControlContext)).toEqual({
      publicEligible: true,
      optOut: false,
    });
  });

  it('opts out of public caching when an active session is present', async () => {
    vi.mocked(getUserSessions)
      .mockResolvedValueOnce(apiOk([]))
      .mockResolvedValueOnce(
        apiOk([makeSession({ id: 'active-1', status: 'pending' })]),
      );

    const context = makeRouterContext((ctx) => {
      ctx.set(cacheControlContext, { publicEligible: false, optOut: false });
    });

    await loader(
      makeLoaderArgs({
        params: { id: 'user-1', characterId: 'char-1' },
        request:
          'https://d2onetrick.com/profile/user-1/c/char-1/sessions?amp;page=2',
        context,
      }),
    );

    expect(getUserSessions).toHaveBeenNthCalledWith(1, {
      path: { userId: 'user-1' },
      query: {
        count: BigInt(10),
        page: BigInt(1),
        characterId: 'char-1',
        status: 'complete',
      },
    });
    expect(context.get(cacheControlContext)).toEqual({
      publicEligible: false,
      optOut: true,
    });
  });
});

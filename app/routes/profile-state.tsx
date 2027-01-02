import { Outlet, type ShouldRevalidateFunctionArgs, data } from 'react-router';
import { getAuth, getCachedUser, refreshHeaders } from '~/.server/auth';
import {
  markPublicCacheable,
  optOutPublicCache,
} from '~/.server/cache-control';
import { isGlobalLoadoutCompareEnabled } from '~/.server/global-loadout-compare';
import { getRequestLogger } from '~/.server/logger';

import type { Route } from './+types/character-select';

export async function loader({ params, request, context }: Route.LoaderArgs) {
  const log = getRequestLogger(context);
  const [auth, { data: profile, error, response }] = await Promise.all([
    getAuth(request),
    getCachedUser(request, params.id),
  ]);
  log.set({
    layout: 'routes/profile-state',
    profile: { userId: params.id, viewerId: auth?.id },
  });
  if (error || !profile) {
    optOutPublicCache(context);
    const status = response?.status;
    const unavailable = {
      type: 'error',
      profile: undefined,
      auth: undefined,
      error: error?.message ?? 'Profile not found',
      status,
      isNotFound: status === 404,
      isSignedIn: Boolean(auth),
    } as const;
    if (unavailable.isNotFound) {
      log.set({ profile: { userId: params.id, found: false } });
      return data(unavailable, { status: 404 });
    }
    log.error('Failed to fetch user profile in profile-state loader', {
      profile: { userId: params.id, status, error },
    });
    return unavailable;
  }

  if (auth && params.id === auth.id) {
    const headers = await refreshHeaders(request, auth);
    return data(
      {
        profile,
        isSignedIn: true,
        type: 'owner',
        auth,
        globalLoadoutCompare: isGlobalLoadoutCompareEnabled(),
      } as const,
      headers,
    );
  }
  if (auth && params.id !== auth.id) {
    const headers = await refreshHeaders(request, auth);
    return data({ profile, isSignedIn: true, type: 'viewer', auth } as const, {
      ...headers,
    });
  }
  markPublicCacheable(context);
  return {
    profile,
    isSignedIn: false,
    type: 'viewer',
    auth: undefined,
  } as const;
}

// Built-in React Router route module export that controls when this layout's loader re-runs on navigation
export function shouldRevalidate({
  currentParams,
  nextParams,
  formMethod,
  defaultShouldRevalidate,
}: ShouldRevalidateFunctionArgs) {
  if (formMethod && formMethod !== 'GET') {
    return defaultShouldRevalidate;
  }
  return currentParams.id !== nextParams.id;
}

export function ProfileState() {
  return <Outlet />;
}

export default ProfileState;

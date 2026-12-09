import { createHmac } from 'node:crypto';
import { createCookieSessionStorage, redirect } from 'react-router';
import { getRequestLogger } from '~/.server/logger';
import {
  type PreviewConfig,
  getPreviewConfig,
  isLocalDevLogin,
} from '~/.server/preview-config';
import { getPreviewSubject } from '~/.server/preview-iap';
import { type AuthResponse, getUser, refreshToken } from '~/api';
import { previewFixtures } from '~/lib/preview-fixtures';
import { extractRequestMeta } from '~/lib/request-logger';

type SessionData = {
  jwt: AuthResponse;
  previewSubject: string;
};

type SessionFlashData = {
  error: string;
};

const isProd = process.env.NODE_ENV === 'production';

const authPromiseCache = new WeakMap<
  Request,
  Promise<AuthResponse | undefined>
>();
const userFetchCache = new WeakMap<
  Request,
  Map<string, ReturnType<typeof getUser<false>>>
>();

export function getCachedUser(request: Request, userId: string) {
  let map = userFetchCache.get(request);
  if (!map) {
    map = new Map();
    userFetchCache.set(request, map);
  }
  const existing = map.get(userId);
  if (existing) {
    return existing;
  }
  const preview = !isLocalDevLogin() ? getPreviewConfig() : undefined;
  const promise = getUser({
    path: { userId },
    ...(preview ? { baseUrl: preview.apiUrl, redirect: 'error' } : {}),
  });
  map.set(userId, promise);
  return promise;
}

const standardSessionStorage = createCookieSessionStorage<
  SessionData,
  SessionFlashData
>({
  // a Cookie from `createCookie` or the CookieOptions to create one
  cookie: {
    name: '__auth_session',
    httpOnly: true,
    path: '/',
    sameSite: 'lax',
    secrets: ['s3cret1'],
    secure: isProd,
  },
});

export const DEV_ACCESS_TOKEN = 'dev-local-access-token';
export const DEV_REFRESH_TOKEN = 'dev-local-refresh-token';

export function createFixtureAuth(
  userId: string,
  membershipId: string,
): AuthResponse {
  const dayInSeconds = 86_400;
  return {
    id: userId,
    accessToken: DEV_ACCESS_TOKEN,
    tokenType: 'Bearer',
    expiresIn: dayInSeconds * 30,
    refreshToken: DEV_REFRESH_TOKEN,
    refreshExpiresIn: dayInSeconds * 90,
    membershipId,
    primaryMembershipId: membershipId,
    timestamp: new Date(),
  };
}

export async function signInToPreview(
  request: Request,
  preview: PreviewConfig,
  userId = preview.userId,
) {
  const headers = {
    'Cache-Control': 'private, no-store',
    'Referrer-Policy': 'no-referrer',
  };
  const log = getRequestLogger();
  const subject = await getPreviewSubject(request, preview);
  if (!subject) {
    log.audit({
      action: 'auth.preview_login',
      actor: { type: 'user', id: 'anonymous' },
      outcome: 'denied',
    });
    throw new Response(
      'Preview sign-in requires an authorized Google account.',
      {
        status: 403,
        headers,
      },
    );
  }

  const profile = await getCachedUser(request, userId)
    .then(({ data }) => data)
    .catch(() => undefined);
  if (profile?.id !== userId || !profile.membershipId) {
    log.audit({
      action: 'auth.preview_login',
      actor: { type: 'user', id: 'iap-reviewer' },
      target: { type: 'user', id: userId },
      outcome: 'failure',
      reason: 'preview_profile_unavailable',
    });
    throw new Response('The seeded preview profile is unavailable.', {
      status: 503,
      headers,
    });
  }

  const response = await setAuth(
    request,
    createFixtureAuth(userId, profile.membershipId),
  );
  for (const [name, value] of Object.entries(headers)) {
    response.headers.set(name, value);
  }
  log.audit({
    action: 'auth.preview_login',
    actor: { type: 'user', id: 'iap-reviewer' },
    target: { type: 'user', id: userId },
    outcome: 'success',
  });
  return response;
}

function sessionStorageFor(request: Request) {
  const preview = getPreviewConfig();
  if (isLocalDevLogin() || !preview) {
    return standardSessionStorage;
  }

  const signingKey = createHmac('sha256', preview.sessionSecret)
    .update(
      JSON.stringify([
        new URL(request.url).origin,
        preview.branch,
        preview.databaseId,
        preview.apiUrl,
        preview.audience,
      ]),
    )
    .digest('hex');

  return createCookieSessionStorage<SessionData, SessionFlashData>({
    cookie: {
      name: '__Host-preview_auth_session',
      httpOnly: true,
      path: '/',
      sameSite: 'lax',
      secrets: [signingKey],
      secure: true,
    },
  });
}

function isPreviewUser(userId: string, preview: PreviewConfig) {
  return (
    userId === preview.userId ||
    previewFixtures.some((fixture) => fixture.id === userId)
  );
}

function isSyntheticAuth(auth: AuthResponse) {
  return (
    auth.accessToken === DEV_ACCESS_TOKEN ||
    auth.refreshToken === DEV_REFRESH_TOKEN
  );
}

async function getAuth(request: Request): Promise<AuthResponse | undefined> {
  const cached = authPromiseCache.get(request);
  if (cached) {
    return cached;
  }
  const promise = resolveAuth(request);
  authPromiseCache.set(request, promise);
  return promise;
}

async function resolveAuth(
  request: Request,
): Promise<AuthResponse | undefined> {
  const log = getRequestLogger();
  const storage = sessionStorageFor(request);
  const session = await storage.getSession(request.headers.get('Cookie'));
  const auth = session.get('jwt');
  if (!auth) {
    return undefined;
  }
  const synthetic = isSyntheticAuth(auth);
  if (!isLocalDevLogin()) {
    const preview = getPreviewConfig();
    if (preview) {
      const subject = await getPreviewSubject(request, preview);
      if (
        !subject ||
        subject !== session.get('previewSubject') ||
        !isPreviewUser(auth.id, preview) ||
        !synthetic
      ) {
        return undefined;
      }
    } else if (synthetic) {
      return undefined;
    }
  }
  const expiresMillisecond = auth.expiresIn * 1000;
  const givenTime = new Date(auth.timestamp).getTime();
  if (Date.now() >= givenTime + expiresMillisecond) {
    if (synthetic) return undefined;
    log.set({
      fn: 'getAuth',
      auth: { flow: 'auth_refresh', userId: auth.id },
    });
    try {
      const {
        data: jwt,
        error: refreshErr,
        response,
      } = await refreshToken({
        body: {
          code: auth.refreshToken.toString(),
        },
      });
      if (refreshErr || !jwt) {
        log.error('Failed to refresh expired auth token', {
          auth: {
            flow: 'auth_refresh',
            userId: auth.id,
            backendStatus: response?.status,
            backendStatusText: response?.statusText,
            refreshErr,
          },
        });
        return undefined;
      }
      log.set({ auth: { refreshed: true } });
      return jwt;
    } catch (e) {
      log.error(e instanceof Error ? e : String(e), {
        auth: { flow: 'auth_refresh', userId: auth.id },
      });
      return undefined;
    }
  }
  return auth;
}

async function refreshHeaders(
  request: Request,
  auth: AuthResponse,
): Promise<{ headers: Record<string, string> }> {
  // Preview fixture sessions never refresh. A slower loader must not reissue
  // the old cookie after an account switch.
  if (!isLocalDevLogin() && getPreviewConfig()) return { headers: {} };
  const log = getRequestLogger();
  log.set({
    fn: 'refreshHeaders',
    auth: { userId: auth.id },
  });
  const storage = sessionStorageFor(request);
  const session = await storage.getSession(request.headers.get('Cookie'));
  session.set('jwt', auth);
  return {
    headers: {
      'Set-Cookie': await storage.commitSession(session),
    },
  };
}

async function logout(request: Request) {
  const meta = extractRequestMeta(request);
  const storage = sessionStorageFor(request);
  const session = await storage.getSession(request.headers.get('Cookie'));
  const auth = session.get('jwt');
  const log = getRequestLogger();
  log.set({
    fn: 'logout',
    auth: { flow: 'logout', userId: auth?.id },
    requestMeta: meta,
  });
  return redirect('/', {
    headers: {
      'Set-Cookie': await storage.destroySession(session),
    },
  });
}

async function setAuth(request: Request, auth: AuthResponse) {
  const meta = extractRequestMeta(request);
  const log = getRequestLogger();
  log.set({
    fn: 'setAuth',
    auth: { flow: 'set_auth', userId: auth.id },
    requestMeta: meta,
  });
  const storage = sessionStorageFor(request);
  const session = await storage.getSession(request.headers.get('Cookie'));
  const preview = !isLocalDevLogin() ? getPreviewConfig() : undefined;
  if (preview) {
    const subject = await getPreviewSubject(request, preview);
    if (
      !subject ||
      !isPreviewUser(auth.id, preview) ||
      !isSyntheticAuth(auth)
    ) {
      throw new Response('Forbidden', { status: 403 });
    }
    session.set('previewSubject', subject);
  }
  session.set('jwt', auth);
  return redirect(`/profile/${auth.id}`, {
    headers: {
      'Set-Cookie': await storage.commitSession(session),
    },
  });
}

function redirectBack(
  request: Request,
  { fallback, response }: { fallback: string; response?: ResponseInit },
) {
  const referer = request.headers.get('Referer');
  if (referer) {
    try {
      const requestUrl = new URL(request.url);
      const refererUrl = new URL(referer, requestUrl.origin);
      if (refererUrl.host === requestUrl.host) {
        return redirect(refererUrl.pathname + refererUrl.search, response);
      }
    } catch {
      // Ignore URL parsing errors and fallback
    }
  }
  return redirect(fallback, response);
}

export { getAuth, refreshHeaders, setAuth, logout, redirectBack };

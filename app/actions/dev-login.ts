import { createHash, timingSafeEqual } from 'node:crypto';
import {
  type ActionFunctionArgs,
  type LoaderFunctionArgs,
  redirect,
} from 'react-router';
import { getCachedUser, setAuth } from '~/.server/auth';
import { getRequestLogger } from '~/.server/logger';
import type { AuthResponse } from '~/api';

const DEFAULT_DEV_USER_ID = 'TTXWDT9pzDEA0XiO1iAc';

const RESPONSE_HEADERS = {
  'Cache-Control': 'private, no-store',
  'Referrer-Policy': 'no-referrer',
};

function previewTokenMatches(expected: string, supplied: string | null) {
  if (!supplied) return false;

  const expectedHash = createHash('sha256').update(expected).digest();
  const suppliedHash = createHash('sha256').update(supplied).digest();
  return timingSafeEqual(expectedHash, suppliedHash);
}

async function handleDevLogin(
  request: Request,
  log: ReturnType<typeof getRequestLogger>,
) {
  const isLocal =
    process.env.NODE_ENV === 'development' || process.env.NODE_ENV === 'test';
  const previewToken = process.env.PREVIEW_LOGIN_TOKEN;
  if (!isLocal && !previewToken?.trim()) {
    return new Response('Not Found', {
      status: 404,
      headers: RESPONSE_HEADERS,
    });
  }

  const url = new URL(request.url);
  let formData: FormData | undefined;
  if (request.method === 'POST') {
    try {
      formData = await request.formData();
    } catch {
      return new Response('Not Found', {
        status: 404,
        headers: RESPONSE_HEADERS,
      });
    }
  }

  const suppliedToken = formData?.get('token') ?? url.searchParams.get('token');
  if (
    !isLocal &&
    (!previewToken ||
      !previewTokenMatches(
        previewToken,
        typeof suppliedToken === 'string' ? suppliedToken : null,
      ))
  ) {
    log.audit({
      action: 'auth.preview_login',
      actor: { type: 'user', id: 'anonymous' },
      outcome: 'denied',
    });
    return new Response('Not Found', {
      status: 404,
      headers: RESPONSE_HEADERS,
    });
  }

  const userId =
    formData?.get('userId')?.toString().trim() ||
    url.searchParams.get('userId')?.trim() ||
    process.env.DEV_USER_ID?.trim() ||
    DEFAULT_DEV_USER_ID;
  const redirectTo = url.searchParams.get('redirectTo');

  let membershipId: string | undefined;
  try {
    const { data: profile } = await getCachedUser(request, userId);
    membershipId = profile?.membershipId;
  } catch {
    // Local sign-in can still use the fixture when the backend is offline.
  }
  if (!membershipId && !isLocal) {
    return new Response('Not Found', {
      status: 404,
      headers: RESPONSE_HEADERS,
    });
  }
  membershipId ??= '4611686018434106050';

  const fakeAuth: AuthResponse = {
    id: userId,
    accessToken: 'dev-local-access-token',
    tokenType: 'Bearer',
    expiresIn: 86400 * 30, // 30 days
    refreshToken: 'dev-local-refresh-token',
    refreshExpiresIn: 86400 * 90,
    membershipId,
    primaryMembershipId: membershipId,
    timestamp: new Date(),
  };

  const response = await setAuth(request, fakeAuth);
  if (!isLocal) {
    log.audit({
      action: 'auth.preview_login',
      actor: { type: 'user', id: 'preview-token-holder' },
      target: { type: 'user', id: userId },
      outcome: 'success',
    });
  }

  for (const [name, value] of Object.entries(RESPONSE_HEADERS)) {
    response.headers.set(name, value);
  }
  if (
    redirectTo &&
    /^\/(?![\/\\])/.test(redirectTo) &&
    URL.canParse(redirectTo, url) &&
    new URL(redirectTo, url).origin === url.origin
  ) {
    return redirect(redirectTo, { headers: response.headers });
  }
  return response;
}

export async function loader({ request, context }: LoaderFunctionArgs) {
  const log = getRequestLogger(context);
  log.set({ action: 'action/dev-login', method: 'GET' });
  return handleDevLogin(request, log);
}

export async function action({ request, context }: ActionFunctionArgs) {
  const log = getRequestLogger(context);
  log.set({ action: 'action/dev-login', method: 'POST' });
  return handleDevLogin(request, log);
}

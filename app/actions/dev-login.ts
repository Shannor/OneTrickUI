import { createHash, timingSafeEqual } from 'node:crypto';
import {
  type ActionFunctionArgs,
  type LoaderFunctionArgs,
  redirect,
} from 'react-router';
import {
  DEV_ACCESS_TOKEN,
  DEV_REFRESH_TOKEN,
  getCachedUser,
  setAuth,
} from '~/.server/auth';
import { getRequestLogger } from '~/.server/logger';
import { getPreviewConfig, isLocalDevLogin } from '~/.server/preview-config';
import { type AuthResponse, getUser } from '~/api';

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
  const isLocal = isLocalDevLogin();
  const preview = isLocal ? undefined : getPreviewConfig();
  if (!isLocal && !preview) {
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
    preview &&
    !previewTokenMatches(
      preview.token,
      typeof suppliedToken === 'string' ? suppliedToken : null,
    )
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
  let failureReason = 'profile_not_seeded';
  try {
    const { data: profile, response } = preview
      ? await getUser({
          path: { userId },
          baseUrl: preview.apiUrl,
          redirect: 'error',
        })
      : await getCachedUser(request, userId);
    membershipId = profile?.membershipId;
    if (response && !response.ok && response.status !== 404) {
      failureReason = 'preview_backend_unavailable';
    }
  } catch {
    failureReason = 'preview_backend_unavailable';
  }
  if (!membershipId && preview) {
    log.audit({
      action: 'auth.preview_login',
      actor: { type: 'user', id: 'preview-token-holder' },
      target: { type: 'user', id: userId },
      outcome: 'failure',
      reason: failureReason,
    });
    return new Response('Not Found', {
      status: 404,
      headers: RESPONSE_HEADERS,
    });
  }
  membershipId ??= '4611686018434106050';

  const fakeAuth: AuthResponse = {
    id: userId,
    accessToken: DEV_ACCESS_TOKEN,
    tokenType: 'Bearer',
    expiresIn: 86400 * 30, // 30 days
    refreshToken: DEV_REFRESH_TOKEN,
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

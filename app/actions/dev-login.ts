import {
  type ActionFunctionArgs,
  type LoaderFunctionArgs,
  redirect,
} from 'react-router';
import { createFixtureAuth, getCachedUser, setAuth } from '~/.server/auth';
import { getRequestLogger } from '~/.server/logger';
import { isLocalDevLogin } from '~/.server/preview-config';

const DEFAULT_DEV_USER_ID = 'TTXWDT9pzDEA0XiO1iAc';

const RESPONSE_HEADERS = {
  'Cache-Control': 'private, no-store',
  'Referrer-Policy': 'no-referrer',
};

async function handleDevLogin(request: Request) {
  if (!isLocalDevLogin()) {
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

  const userId =
    formData?.get('userId')?.toString().trim() ||
    url.searchParams.get('userId')?.trim() ||
    process.env.DEV_USER_ID?.trim() ||
    DEFAULT_DEV_USER_ID;
  const redirectTo = url.searchParams.get('redirectTo');

  const profile = await getCachedUser(request, userId)
    .then(({ data }) => data)
    .catch(() => undefined);
  const response = await setAuth(
    request,
    createFixtureAuth(userId, profile?.membershipId ?? '4611686018434106050'),
  );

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
  return handleDevLogin(request);
}

export async function action({ request, context }: ActionFunctionArgs) {
  const log = getRequestLogger(context);
  log.set({ action: 'action/dev-login', method: 'POST' });
  return handleDevLogin(request);
}

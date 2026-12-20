import type { ReactNode } from 'react';
import { RouterContextProvider, createMemoryRouter } from 'react-router';

import { makeAuthResponse, makeProfile } from './api-helpers';

export function makeRouterContext(
  configure?: (context: RouterContextProvider) => void,
): RouterContextProvider {
  const context = new RouterContextProvider();
  configure?.(context);
  return context;
}

type RouteArgsBaseOptions = {
  request?: Request | string;
  context?: RouterContextProvider;
  pattern?: string;
};

type RouteArgs<TParams extends Record<string, string | undefined>> = {
  request: Request;
  url: URL;
  pattern: string;
  unstable_pattern: string;
  params: TParams;
  context: RouterContextProvider;
};

export function makeRouteArgs<
  TParams extends Record<string, string | undefined>,
>(options: RouteArgsBaseOptions & { params: TParams }): RouteArgs<TParams> {
  const request =
    typeof options.request === 'string'
      ? new Request(options.request)
      : (options.request ?? new Request('http://localhost/'));
  const url = new URL(request.url);
  const pattern = options.pattern ?? url.pathname;

  return {
    request,
    url,
    pattern,
    unstable_pattern: pattern,
    params: options.params,
    context: options.context ?? new RouterContextProvider(),
  };
}

export function makeLoaderArgs(
  options?: RouteArgsBaseOptions & { params?: Record<string, never> },
): RouteArgs<Record<string, never>>;
export function makeLoaderArgs<
  TParams extends Record<string, string | undefined>,
>(options: RouteArgsBaseOptions & { params: TParams }): RouteArgs<TParams>;
export function makeLoaderArgs<
  TParams extends Record<string, string | undefined> = Record<string, never>,
>(
  options: RouteArgsBaseOptions & { params?: TParams } = {},
): RouteArgs<TParams> {
  return makeRouteArgs({
    ...options,
    params: (options.params ?? {}) as TParams,
  });
}

export function makeActionArgs(
  options?: RouteArgsBaseOptions & { params?: Record<string, never> },
): RouteArgs<Record<string, never>>;
export function makeActionArgs<
  TParams extends Record<string, string | undefined>,
>(options: RouteArgsBaseOptions & { params: TParams }): RouteArgs<TParams>;
export function makeActionArgs<
  TParams extends Record<string, string | undefined> = Record<string, never>,
>(
  options: RouteArgsBaseOptions & { params?: TParams } = {},
): RouteArgs<TParams> {
  return makeRouteArgs({
    ...options,
    params: (options.params ?? {}) as TParams,
  });
}

export function makeFormRequest(
  url: string,
  fields: Record<string, string | ReadonlyArray<string>>,
  init: Omit<RequestInit, 'body' | 'method'> & { method?: string } = {},
): Request {
  const formData = new FormData();
  for (const [key, value] of Object.entries(fields)) {
    if (Array.isArray(value)) {
      for (const item of value) {
        formData.append(key, item);
      }
    } else {
      formData.append(key, value as string);
    }
  }
  return new Request(url, {
    method: init.method ?? 'POST',
    ...init,
    body: formData,
  });
}

export function createProfileTestRouter(element: ReactNode, isOwner = false) {
  const id = 'routes/profile-state';
  const profile = makeProfile();
  const profileData = isOwner
    ? { profile, type: 'owner', isSignedIn: true, auth: makeAuthResponse() }
    : { profile, type: 'viewer', isSignedIn: false, auth: undefined };

  return createMemoryRouter(
    [{ id, path: '/', loader: () => profileData, element }],
    { hydrationData: { loaderData: { [id]: profileData } } },
  );
}

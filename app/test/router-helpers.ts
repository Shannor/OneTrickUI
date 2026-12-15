import { RouterContextProvider } from 'react-router';

export function makeRouterContext(
  configure?: (context: RouterContextProvider) => void,
): RouterContextProvider {
  const context = new RouterContextProvider();
  configure?.(context);
  return context;
}

export function makeRouteArgs<
  TParams extends Record<string, string | undefined>,
>(options: {
  request?: Request | string;
  params: TParams;
  context?: RouterContextProvider;
  pattern?: string;
}) {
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

export function makeLoaderArgs<
  TParams extends Record<string, string | undefined> = Record<string, never>,
>(
  options: {
    request?: Request | string;
    context?: RouterContextProvider;
    pattern?: string;
  } & (keyof TParams extends never
    ? { params?: TParams }
    : { params: TParams }),
) {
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
    params: options.params ?? ({} as TParams),
    context: options.context ?? new RouterContextProvider(),
  };
}

export function makeActionArgs<
  TParams extends Record<string, string | undefined> = Record<string, never>,
>(
  options: {
    request?: Request | string;
    context?: RouterContextProvider;
    pattern?: string;
  } & (keyof TParams extends never
    ? { params?: TParams }
    : { params: TParams }) = {} as {
    request?: Request | string;
    context?: RouterContextProvider;
    pattern?: string;
  } & (keyof TParams extends never
    ? { params?: TParams }
    : { params: TParams }),
) {
  return makeLoaderArgs<TParams>(options);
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

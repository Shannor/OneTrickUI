import type { Route } from '../+types/root';
import {
  QUERY_CANONICAL_REDIRECT_HEADERS,
  QUERY_CANONICAL_REDIRECT_STATUS,
  canonicalizeQueryUrl,
} from '../../server/query-guard.mjs';

export const queryGuardMiddleware: Route.MiddlewareFunction = async (
  { request },
  next,
) => {
  const result = canonicalizeQueryUrl(request, { normalizeSingleFetch: true });
  if (result) {
    return new Response(null, {
      status: QUERY_CANONICAL_REDIRECT_STATUS,
      headers: {
        Location: result.redirectTo,
        ...QUERY_CANONICAL_REDIRECT_HEADERS,
      },
    });
  }
  return next();
};

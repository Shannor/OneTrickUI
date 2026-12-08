import { createRemoteJWKSet, jwtVerify } from 'jose';

import type { PreviewConfig } from './preview-config';

const keys = createRemoteJWKSet(
  new URL('https://www.gstatic.com/iap/verify/public_key-jwk'),
);
const subjects = new WeakMap<Request, Promise<string | undefined>>();
const IAP_TOKEN_LIFETIME_SECONDS = 600;
const IAP_CLOCK_SKEW_SECONDS = 30;

export function getPreviewSubject(request: Request, preview: PreviewConfig) {
  const cached = subjects.get(request);
  if (cached) return cached;

  const subject = verifySubject(request, preview);
  subjects.set(request, subject);
  return subject;
}

async function verifySubject(request: Request, preview: PreviewConfig) {
  const assertion = request.headers.get('x-goog-iap-jwt-assertion');
  if (!assertion) return undefined;

  try {
    const { payload, protectedHeader } = await jwtVerify(assertion, keys, {
      algorithms: ['ES256'],
      issuer: 'https://cloud.google.com/iap',
      audience: preview.audience,
      requiredClaims: ['exp', 'iat', 'sub', 'email'],
      clockTolerance: IAP_CLOCK_SKEW_SECONDS,
      maxTokenAge: IAP_TOKEN_LIFETIME_SECONDS,
    });
    if (
      !protectedHeader.kid ||
      payload.aud !== preview.audience ||
      typeof payload.sub !== 'string' ||
      !payload.sub ||
      typeof payload.email !== 'string' ||
      payload.email.toLowerCase() !== preview.reviewerEmail ||
      typeof payload.exp !== 'number' ||
      typeof payload.iat !== 'number' ||
      payload.exp <= payload.iat ||
      payload.exp - payload.iat >
        IAP_TOKEN_LIFETIME_SECONDS + 2 * IAP_CLOCK_SKEW_SECONDS
    ) {
      return undefined;
    }
    return payload.sub;
  } catch {
    return undefined;
  }
}

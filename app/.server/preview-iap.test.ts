import { type JWTPayload, SignJWT, generateKeyPair } from 'jose';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import type { PreviewConfig } from './preview-config';
import { getPreviewSubject } from './preview-iap';

const { resolveKey } = vi.hoisted(() => ({ resolveKey: vi.fn() }));
vi.mock('jose', async (importOriginal) => ({
  ...(await importOriginal<typeof import('jose')>()),
  createRemoteJWKSet: () => resolveKey,
}));

const config: PreviewConfig = {
  branch: 'smoke',
  databaseId: 'sbx-smoke',
  apiUrl: 'https://onetrick-smoke-example.run.app',
  audience: '/projects/123/locations/us-central1/services/onetrickui-smoke',
  reviewerEmail: 'reviewer@example.com',
  userId: 'preview-smoke-user',
  sessionSecret: 'test-signing-secret',
};

let signingKey: CryptoKey;
let unrelatedKey: CryptoKey;

beforeAll(async () => {
  const pair = await generateKeyPair('ES256');
  signingKey = pair.privateKey;
  unrelatedKey = (await generateKeyPair('ES256')).privateKey;
  resolveKey.mockImplementation(({ kid }) => {
    if (kid !== 'iap-key') throw new Error('unknown key');
    return pair.publicKey;
  });
});

async function requestWithAssertion(
  claims: JWTPayload = {},
  key = signingKey,
  keyId: string | undefined = 'iap-key',
) {
  const issuedAt = Math.floor(Date.now() / 1000);
  const token = await new SignJWT({
    iss: 'https://cloud.google.com/iap',
    aud: config.audience,
    iat: issuedAt,
    exp: issuedAt + 600,
    sub: 'accounts.google.com:reviewer',
    email: 'Reviewer@example.com',
    ...claims,
  })
    .setProtectedHeader({ alg: 'ES256', kid: keyId })
    .sign(key);
  return new Request('https://onetrickui-smoke-example.run.app/login', {
    headers: { 'x-goog-iap-jwt-assertion': token },
  });
}

describe('preview IAP identity', () => {
  it('accepts the signed reviewer assertion for the exact preview service', async () => {
    const request = await requestWithAssertion();
    const identity = getPreviewSubject(request, config);
    expect(getPreviewSubject(request, config)).toBe(identity);
    await expect(identity).resolves.toBe('accounts.google.com:reviewer');
  });

  it.each([
    { aud: '/projects/123/locations/us-central1/services/onetrickui-other' },
    { aud: [config.audience] },
    { email: 'other@example.com' },
    { iss: 'https://accounts.google.com' },
    { exp: 1 },
    { iat: undefined },
    { sub: undefined },
    { exp: Math.floor(Date.now() / 1000) + 3600 },
  ])('rejects invalid claim overrides %j', async (claims) => {
    await expect(
      getPreviewSubject(await requestWithAssertion(claims), config),
    ).resolves.toBeUndefined();
  });

  it('rejects an untrusted signature, unknown key, and unsigned identity headers', async () => {
    for (const request of [
      await requestWithAssertion({}, unrelatedKey),
      await requestWithAssertion({}, signingKey, 'unknown'),
      new Request('https://onetrickui-smoke-example.run.app/login', {
        headers: { 'x-goog-authenticated-user-email': config.reviewerEmail },
      }),
    ]) {
      await expect(getPreviewSubject(request, config)).resolves.toBeUndefined();
    }
  });
});

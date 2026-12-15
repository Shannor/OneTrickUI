import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getCachedUser } from '~/.server/auth';
import { generateSessionOgPng, getFallbackOgPng } from '~/.server/og-image';
import { getSessionDetail } from '~/api';
import { apiError, apiOk, makeOneTrickError } from '~/test/api-helpers';
import { makeLoaderArgs } from '~/test/router-helpers';
import { makeSession, makeSessionDetail } from '~/test/session-fixtures';

import { loader } from './og.session.$sessionId.png';

const mockLogger = {
  set: vi.fn(),
  error: vi.fn(),
};

vi.mock('~/api', () => ({
  getSessionDetail: vi.fn(),
}));

vi.mock('~/.server/auth', () => ({
  getCachedUser: vi.fn(),
}));

vi.mock('~/.server/logger', () => ({
  getRequestLogger: () => mockLogger,
}));

vi.mock('~/.server/og-image', async () => {
  const actual =
    await vi.importActual<typeof import('~/.server/og-image')>(
      '~/.server/og-image',
    );
  return {
    ...actual,
    generateSessionOgPng: vi.fn(),
    getFallbackOgPng: vi.fn(),
  };
});

const FAKE_PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47]);
const FALLBACK_PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x00]);

function createOgLoaderArgs(sessionId = 'sess-1') {
  return makeLoaderArgs({
    request: `https://d2onetrick.com/og/session/${sessionId}.png`,
    params: { sessionId },
    pattern: '/og/session/:sessionId.png',
  });
}

describe('og.session.$sessionId.png loader', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getCachedUser).mockResolvedValue(
      apiError(makeOneTrickError({ message: 'Not Found' }), 404),
    );
    vi.mocked(generateSessionOgPng).mockResolvedValue(FAKE_PNG);
    vi.mocked(getFallbackOgPng).mockResolvedValue(FALLBACK_PNG);
  });

  it('sets short edge cache headers for active sessions and passes bounded AbortSignals', async () => {
    vi.mocked(getSessionDetail).mockResolvedValue(
      apiOk(
        makeSessionDetail({
          session: makeSession({
            id: 'sess-1',
            userId: 'user-1',
            characterId: 'char-1',
            status: 'pending',
            aggregateIds: [],
          }),
          matches: [],
        }),
      ),
    );

    const response = await loader(createOgLoaderArgs('sess-1'));

    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Type')).toBe('image/png');
    expect(response.headers.get('Cache-Control')).toBe(
      'public, max-age=60, s-maxage=60',
    );
    expect(response.headers.get('CDN-Cache-Control')).toBe(
      'public, max-age=60',
    );
    expect(response.headers.get('Cloudflare-CDN-Cache-Control')).toBe(
      'public, max-age=60',
    );
    expect(getSessionDetail).toHaveBeenCalledTimes(1);
    expect(getSessionDetail).toHaveBeenCalledWith(
      expect.objectContaining({
        path: { sessionId: 'sess-1' },
        signal: expect.any(AbortSignal),
      }),
    );
    expect(mockLogger.set).toHaveBeenCalledWith({
      og: { cacheProfile: 'active', fallback: false },
    });
  });

  it('sets long edge cache headers for completed sessions', async () => {
    vi.mocked(getSessionDetail).mockResolvedValue(
      apiOk(
        makeSessionDetail({
          session: makeSession({
            id: 'sess-2',
            userId: 'user-1',
            characterId: 'char-1',
            status: 'complete',
            aggregateIds: ['agg-1'],
          }),
          matches: [],
        }),
      ),
    );

    const response = await loader(createOgLoaderArgs('sess-2'));

    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe(
      'public, max-age=3600, s-maxage=86400',
    );
    expect(response.headers.get('Cloudflare-CDN-Cache-Control')).toBe(
      'public, max-age=86400',
    );
    expect(mockLogger.set).toHaveBeenCalledWith({
      og: { cacheProfile: 'completed', fallback: false },
    });
  });

  it('returns not-found cache headers (300s) without error logging when getSessionDetail returns 404', async () => {
    vi.mocked(getSessionDetail).mockResolvedValue(
      apiError(makeOneTrickError({ message: 'Not Found' }), 404),
    );

    const response = await loader(createOgLoaderArgs('missing'));
    const body = Buffer.from(await response.arrayBuffer());

    expect(response.status).toBe(200);
    expect(body.equals(FALLBACK_PNG)).toBe(true);
    expect(response.headers.get('Cloudflare-CDN-Cache-Control')).toBe(
      'public, max-age=300',
    );
    expect(mockLogger.error).not.toHaveBeenCalled();
    expect(mockLogger.set).toHaveBeenCalledWith({
      og: { cacheProfile: 'not-found', fallback: true, reason: 'not_found' },
    });
  });

  it('returns fallback headers (60s) and logs an error when getSessionDetail returns a non-404 error', async () => {
    vi.mocked(getSessionDetail).mockResolvedValue(
      apiError(makeOneTrickError({ message: 'Internal Server Error' }), 500),
    );

    const response = await loader(createOgLoaderArgs('sess-500'));
    const body = Buffer.from(await response.arrayBuffer());

    expect(response.status).toBe(200);
    expect(body.equals(FALLBACK_PNG)).toBe(true);
    expect(response.headers.get('Cloudflare-CDN-Cache-Control')).toBe(
      'public, max-age=60',
    );
    expect(mockLogger.error).toHaveBeenCalledTimes(1);
    expect(mockLogger.set).toHaveBeenCalledWith({
      og: {
        cacheProfile: 'fallback',
        fallback: true,
        reason: 'session_fetch_failed',
      },
    });
  });

  it('returns fallback PNG with short cache headers if generation throws', async () => {
    vi.mocked(getSessionDetail).mockResolvedValue(
      apiOk(
        makeSessionDetail({
          session: makeSession({
            id: 'sess-3',
            userId: 'user-1',
            characterId: 'char-1',
            status: 'complete',
            aggregateIds: [],
          }),
          matches: [],
        }),
      ),
    );
    vi.mocked(generateSessionOgPng).mockRejectedValue(
      new Error('render timeout'),
    );

    const response = await loader(createOgLoaderArgs('sess-3'));
    const body = Buffer.from(await response.arrayBuffer());

    expect(response.status).toBe(200);
    expect(body.equals(FALLBACK_PNG)).toBe(true);
    expect(response.headers.get('Cloudflare-CDN-Cache-Control')).toBe(
      'public, max-age=60',
    );
    expect(mockLogger.error).toHaveBeenCalledTimes(1);
    expect(mockLogger.set).toHaveBeenCalledWith({
      og: {
        cacheProfile: 'fallback',
        fallback: true,
        reason: 'render_error',
      },
    });
  });
});

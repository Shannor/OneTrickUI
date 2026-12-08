import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Session } from '~/api';

import { loader } from './og.session.$sessionId.png';

const mockGetSessionDetail = vi.fn();
const mockGetCachedUser = vi.fn();
const mockGenerateSessionOgPng = vi.fn();
const mockGetFallbackOgPng = vi.fn();
const mockLogger = {
  set: vi.fn(),
  error: vi.fn(),
};

vi.mock('~/api', () => ({
  getSessionDetail: (...args: unknown[]) => mockGetSessionDetail(...args),
}));

vi.mock('~/.server/auth', () => ({
  getCachedUser: (...args: unknown[]) => mockGetCachedUser(...args),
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
    generateSessionOgPng: (...args: unknown[]) =>
      mockGenerateSessionOgPng(...args),
    getFallbackOgPng: (...args: unknown[]) => mockGetFallbackOgPng(...args),
  };
});

const FAKE_PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47]);
const FALLBACK_PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x00]);

function makeLoaderArgs(sessionId = 'sess-1'): Parameters<typeof loader>[0] {
  const url = `https://d2onetrick.com/og/session/${sessionId}.png`;
  return {
    request: new Request(url),
    params: { sessionId },
    context: {} as never,
    unstable_pattern: '/og/session/:sessionId.png',
    pattern: '/og/session/:sessionId.png',
    url: new URL(url),
  } as unknown as Parameters<typeof loader>[0];
}

describe('og.session.$sessionId.png loader', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetCachedUser.mockResolvedValue({ data: undefined });
    mockGenerateSessionOgPng.mockResolvedValue(FAKE_PNG);
    mockGetFallbackOgPng.mockResolvedValue(FALLBACK_PNG);
  });

  it('sets short edge cache headers for active sessions and passes bounded AbortSignals', async () => {
    mockGetSessionDetail.mockResolvedValue({
      data: {
        session: {
          id: 'sess-1',
          userId: 'user-1',
          characterId: 'char-1',
          status: 'pending',
          aggregateIds: [],
        } satisfies Partial<Session>,
        matches: [],
      },
    });

    const response = await loader(makeLoaderArgs('sess-1'));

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
    expect(mockGetSessionDetail).toHaveBeenCalledTimes(1);
    expect(mockGetSessionDetail).toHaveBeenCalledWith(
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
    mockGetSessionDetail.mockResolvedValue({
      data: {
        session: {
          id: 'sess-2',
          userId: 'user-1',
          characterId: 'char-1',
          status: 'complete',
          aggregateIds: ['agg-1'],
        } satisfies Partial<Session>,
        matches: [],
      },
    });

    const response = await loader(makeLoaderArgs('sess-2'));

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
    mockGetSessionDetail.mockResolvedValue({
      data: undefined,
      error: { message: 'Not Found' },
      response: new Response(null, { status: 404 }),
    });

    const response = await loader(makeLoaderArgs('missing'));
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
    mockGetSessionDetail.mockResolvedValue({
      data: undefined,
      error: 'Internal Server Error',
      response: new Response(null, { status: 500 }),
    });

    const response = await loader(makeLoaderArgs('sess-500'));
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
    mockGetSessionDetail.mockResolvedValue({
      data: {
        session: {
          id: 'sess-3',
          userId: 'user-1',
          characterId: 'char-1',
          status: 'complete',
          aggregateIds: [],
        } satisfies Partial<Session>,
        matches: [],
      },
    });
    mockGenerateSessionOgPng.mockRejectedValue(new Error('render timeout'));

    const response = await loader(makeLoaderArgs('sess-3'));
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

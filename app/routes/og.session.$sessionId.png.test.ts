import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Session } from '~/api';

import { loader } from './og.session.$sessionId.png';

const mockGetSession = vi.fn();
const mockGetSessionAggregates = vi.fn();
const mockGetCachedUser = vi.fn();
const mockGenerateSessionOgPng = vi.fn();
const mockGetFallbackOgPng = vi.fn();
const mockLogger = {
  set: vi.fn(),
  error: vi.fn(),
};

vi.mock('~/api', () => ({
  getSession: (...args: unknown[]) => mockGetSession(...args),
  getSessionAggregates: (...args: unknown[]) =>
    mockGetSessionAggregates(...args),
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
    mockGetSessionAggregates.mockResolvedValue({ data: { aggregates: [] } });
    mockGetCachedUser.mockResolvedValue({ data: undefined });
    mockGenerateSessionOgPng.mockResolvedValue(FAKE_PNG);
    mockGetFallbackOgPng.mockResolvedValue(FALLBACK_PNG);
  });

  it('sets short edge cache headers for active sessions', async () => {
    mockGetSession.mockResolvedValue({
      data: {
        id: 'sess-1',
        userId: 'user-1',
        characterId: 'char-1',
        status: 'pending',
      } satisfies Partial<Session>,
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
  });

  it('sets long edge cache headers for completed sessions', async () => {
    mockGetSession.mockResolvedValue({
      data: {
        id: 'sess-2',
        userId: 'user-1',
        characterId: 'char-1',
        status: 'complete',
      } satisfies Partial<Session>,
    });

    const response = await loader(makeLoaderArgs('sess-2'));

    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe(
      'public, max-age=3600, s-maxage=86400',
    );
    expect(response.headers.get('Cloudflare-CDN-Cache-Control')).toBe(
      'public, max-age=86400',
    );
  });

  it('returns fallback PNG with short cache headers if generation fails', async () => {
    mockGetSession.mockResolvedValue({
      data: {
        id: 'sess-3',
        userId: 'user-1',
        characterId: 'char-1',
        status: 'complete',
      } satisfies Partial<Session>,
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
  });
});

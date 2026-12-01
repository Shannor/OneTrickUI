import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CharacterSnapshot } from '~/api';

import { loader } from './og.loadout.$snapshotId.png';

const mockGetSnapshot = vi.fn();
const mockGetCachedUser = vi.fn();
const mockGenerateLoadoutOgPng = vi.fn();
const mockGetFallbackOgPng = vi.fn();
const mockLogger = {
  set: vi.fn(),
  error: vi.fn(),
};

vi.mock('~/api', () => ({
  getSnapshot: (...args: unknown[]) => mockGetSnapshot(...args),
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
    generateLoadoutOgPng: (...args: unknown[]) =>
      mockGenerateLoadoutOgPng(...args),
    getFallbackOgPng: (...args: unknown[]) => mockGetFallbackOgPng(...args),
  };
});

const FAKE_PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47]);
const FALLBACK_PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x00]);

function makeLoaderArgs(snapshotId = 'snap-1'): Parameters<typeof loader>[0] {
  const url = `https://d2onetrick.com/og/loadout/${snapshotId}.png`;
  return {
    request: new Request(url),
    params: { snapshotId },
    context: {} as never,
    unstable_pattern: '/og/loadout/:snapshotId.png',
    pattern: '/og/loadout/:snapshotId.png',
    url: new URL(url),
  } as unknown as Parameters<typeof loader>[0];
}

describe('og.loadout.$snapshotId.png loader', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetCachedUser.mockResolvedValue({ data: undefined });
    mockGenerateLoadoutOgPng.mockResolvedValue(FAKE_PNG);
    mockGetFallbackOgPng.mockResolvedValue(FALLBACK_PNG);
  });

  it('returns completed cache headers and passes bounded AbortSignal on success', async () => {
    mockGetSnapshot.mockResolvedValue({
      data: {
        id: 'snap-1',
        userId: 'user-1',
        characterId: 'char-1',
        name: 'Solar Build',
      } satisfies Partial<CharacterSnapshot>,
    });

    const response = await loader(makeLoaderArgs('snap-1'));
    const body = Buffer.from(await response.arrayBuffer());

    expect(response.status).toBe(200);
    expect(body.equals(FAKE_PNG)).toBe(true);
    expect(response.headers.get('Content-Type')).toBe('image/png');
    expect(response.headers.get('Cache-Control')).toBe(
      'public, max-age=3600, s-maxage=86400',
    );
    expect(response.headers.get('Cloudflare-CDN-Cache-Control')).toBe(
      'public, max-age=86400',
    );
    expect(mockGetSnapshot).toHaveBeenCalledWith(
      expect.objectContaining({
        path: { snapshotId: 'snap-1' },
        signal: expect.any(AbortSignal),
      }),
    );
    expect(mockLogger.set).toHaveBeenCalledWith({
      og: { cacheProfile: 'completed', fallback: false },
    });
  });

  it('returns not-found cache headers (300s) without logging an error on 404', async () => {
    mockGetSnapshot.mockResolvedValue({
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

  it('returns fallback cache headers (60s) and logs an error on non-404 upstream failures', async () => {
    mockGetSnapshot.mockResolvedValue({
      data: undefined,
      error: 'Too Many Requests',
      response: new Response(null, { status: 429 }),
    });

    const response = await loader(makeLoaderArgs('snap-429'));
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
        reason: 'snapshot_fetch_failed',
      },
    });
  });

  it('returns fallback PNG with short cache headers if generation throws', async () => {
    mockGetSnapshot.mockResolvedValue({
      data: {
        id: 'snap-err',
        userId: 'user-1',
        characterId: 'char-1',
        name: 'Solar Build',
      } satisfies Partial<CharacterSnapshot>,
    });
    mockGenerateLoadoutOgPng.mockRejectedValue(new Error('render timeout'));

    const response = await loader(makeLoaderArgs('snap-err'));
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

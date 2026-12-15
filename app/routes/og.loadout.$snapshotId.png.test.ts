import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getCachedUser } from '~/.server/auth';
import { generateLoadoutOgPng, getFallbackOgPng } from '~/.server/og-image';
import { getSnapshot } from '~/api';
import { apiError, apiOk, makeOneTrickError } from '~/test/api-helpers';
import { makeSnapshot } from '~/test/loadout-fixtures';
import { makeLoaderArgs } from '~/test/router-helpers';

import { loader } from './og.loadout.$snapshotId.png';

const mockLogger = {
  set: vi.fn(),
  error: vi.fn(),
};

vi.mock('~/api', () => ({
  getSnapshot: vi.fn(),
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
    generateLoadoutOgPng: vi.fn(),
    getFallbackOgPng: vi.fn(),
  };
});

const FAKE_PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47]);
const FALLBACK_PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x00]);

function createOgLoaderArgs(snapshotId = 'snap-1') {
  return makeLoaderArgs({
    request: `https://d2onetrick.com/og/loadout/${snapshotId}.png`,
    params: { snapshotId },
    pattern: '/og/loadout/:snapshotId.png',
  });
}

describe('og.loadout.$snapshotId.png loader', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getCachedUser).mockResolvedValue(
      apiError(makeOneTrickError({ message: 'Not Found' }), 404),
    );
    vi.mocked(generateLoadoutOgPng).mockResolvedValue(FAKE_PNG);
    vi.mocked(getFallbackOgPng).mockResolvedValue(FALLBACK_PNG);
  });

  it('returns completed cache headers and passes bounded AbortSignal on success', async () => {
    vi.mocked(getSnapshot).mockResolvedValue(
      apiOk(
        makeSnapshot({
          id: 'snap-1',
          userId: 'user-1',
          characterId: 'char-1',
          name: 'Solar Build',
        }),
      ),
    );

    const response = await loader(createOgLoaderArgs('snap-1'));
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
    expect(getSnapshot).toHaveBeenCalledWith(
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
    vi.mocked(getSnapshot).mockResolvedValue(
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

  it('returns fallback cache headers (60s) and logs an error on non-404 upstream failures', async () => {
    vi.mocked(getSnapshot).mockResolvedValue(
      apiError(makeOneTrickError({ message: 'Too Many Requests' }), 429),
    );

    const response = await loader(createOgLoaderArgs('snap-429'));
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
    vi.mocked(getSnapshot).mockResolvedValue(
      apiOk(
        makeSnapshot({
          id: 'snap-err',
          userId: 'user-1',
          characterId: 'char-1',
          name: 'Solar Build',
        }),
      ),
    );
    vi.mocked(generateLoadoutOgPng).mockRejectedValue(
      new Error('render timeout'),
    );

    const response = await loader(createOgLoaderArgs('snap-err'));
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

import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Aggregate, CharacterSnapshot, Profile, Session } from '~/api';

import {
  buildLoadoutOgElement,
  buildOgImageHeaders,
  buildSessionOgElement,
  clearOgIconCache,
  fetchIconAsDataUri,
  generateLoadoutOgPng,
  generateSessionOgPng,
  getFallbackOgPng,
  renderOgElementToSvg,
  warmupOgRenderer,
} from './og-image';

const PNG_SIGNATURE = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
]);

const mockProfile = {
  id: 'user-1',
  displayName: 'Zone 6 Weegee',
  characters: [
    {
      id: 'char-1',
      class: 'Hunter',
      currentTitle: 'Iron Lord',
    },
  ],
} as unknown as Profile;

const mockSession: Session = {
  id: 'sess-123',
  userId: 'user-1',
  characterId: 'char-1',
  name: 'Trials Flawless Run',
  status: 'completed',
  startedAt: '2026-03-01T18:00:00Z',
  completedAt: '2026-03-01T20:00:00Z',
  aggregateIds: ['agg-1', 'agg-2'],
};

const mockAggregates: Aggregate[] = [
  {
    id: 'agg-1',
    activityDetails: {
      instanceId: '1',
      mode: 'Trials of Osiris',
      activity: 'Competitive',
      location: 'Javelin-4',
      period: '2026-03-01T18:15:00Z',
      imageUrl: '',
      activityIcon: '',
      isPrivate: false,
    },
    performance: {
      'char-1': {
        playerStats: {
          kills: { value: 14, displayValue: '14' },
          deaths: { value: 4, displayValue: '4' },
          assists: { value: 5, displayValue: '5' },
          standing: { value: 0, displayValue: 'Victory' },
        },
      } as unknown as Aggregate['performance'][string],
    },
    snapshotLinks: {},
    teams: [],
  },
  {
    id: 'agg-2',
    activityDetails: {
      instanceId: '2',
      mode: 'Trials of Osiris',
      activity: 'Competitive',
      location: 'Burnout',
      period: '2026-03-01T18:30:00Z',
      imageUrl: '',
      activityIcon: '',
      isPrivate: false,
    },
    performance: {
      'char-1': {
        playerStats: {
          kills: { value: 10, displayValue: '10' },
          deaths: { value: 6, displayValue: '6' },
          assists: { value: 3, displayValue: '3' },
          standing: { value: 0, displayValue: 'Victory' },
        },
      } as unknown as Aggregate['performance'][string],
    },
    snapshotLinks: {},
    teams: [],
  },
];

const mockSnapshot = {
  id: 'snap-123',
  name: 'Solar Hand Cannon Build',
  userId: 'user-1',
  characterId: 'char-1',
  createdAt: '2026-03-01T18:00:00Z',
  loadout: {
    '1498876634': {
      hash: 1,
      name: 'Ace of Spades',
      itemType: 'Hand Cannon',
    },
    '2465295065': {
      hash: 2,
      name: 'Felwinter Lie',
      itemType: 'Shotgun',
    },
    '953998645': {
      hash: 3,
      name: 'Hammerhead',
      itemType: 'Machine Gun',
    },
    '3284755031': {
      hash: 4,
      name: 'Gunslinger',
      itemType: 'Subclass',
    },
  },
} as unknown as CharacterSnapshot;

function getMaxMaskBottomY(svg: string): number {
  const rectRegex =
    /<mask[^>]*><rect[^>]*y="([0-9.]+)"[^>]*height="([0-9.]+)"/g;
  let maxBottom = 0;
  for (const match of svg.matchAll(rectRegex)) {
    const y = Number(match[1]);
    const height = Number(match[2]);
    if (Number.isFinite(y) && Number.isFinite(height)) {
      maxBottom = Math.max(maxBottom, y + height);
    }
  }
  return maxBottom;
}

describe('og-image generator', () => {
  afterEach(() => {
    clearOgIconCache();
  });

  it('warms up the OG renderer idempotently', async () => {
    await expect(warmupOgRenderer()).resolves.toBeUndefined();
    await expect(warmupOgRenderer()).resolves.toBeUndefined();
  });

  it('generates a valid 1200x630 PNG for a session and keeps layout within 630px', async () => {
    const element = await buildSessionOgElement({
      session: mockSession,
      aggregates: mockAggregates,
      profile: mockProfile,
    });
    const svg = await renderOgElementToSvg(element);
    expect(getMaxMaskBottomY(svg)).toBeLessThanOrEqual(630);

    const png = await generateSessionOgPng({
      session: mockSession,
      aggregates: mockAggregates,
      profile: mockProfile,
    });

    expect(png.byteLength).toBeGreaterThan(1000);
    expect(png.subarray(0, 8).equals(PNG_SIGNATURE)).toBe(true);
    expect(png.readUInt32BE(16)).toBe(1200);
    expect(png.readUInt32BE(20)).toBe(630);
  });

  it('generates a valid 1200x630 PNG for a loadout snapshot and keeps layout within 630px', async () => {
    const element = await buildLoadoutOgElement({
      snapshot: mockSnapshot,
      profile: mockProfile,
    });
    const svg = await renderOgElementToSvg(element);
    expect(getMaxMaskBottomY(svg)).toBeLessThanOrEqual(630);

    const png = await generateLoadoutOgPng({
      snapshot: mockSnapshot,
      profile: mockProfile,
    });

    expect(png.byteLength).toBeGreaterThan(1000);
    expect(png.subarray(0, 8).equals(PNG_SIGNATURE)).toBe(true);
    expect(png.readUInt32BE(16)).toBe(1200);
    expect(png.readUInt32BE(20)).toBe(630);
  });

  it('returns the default fallback PNG buffer', async () => {
    const fallback = await getFallbackOgPng();
    expect(fallback.byteLength).toBeGreaterThan(1000);
    expect(fallback.subarray(0, 8).equals(PNG_SIGNATURE)).toBe(true);
    expect(fallback.readUInt32BE(16)).toBe(1200);
    expect(fallback.readUInt32BE(20)).toBe(630);
  });

  it('prefetches and caches remote icons and falls back safely on errors', async () => {
    const mockFetch = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(new Uint8Array([1, 2, 3, 4]), {
        status: 200,
        headers: { 'content-type': 'image/png' },
      }),
    );

    const first = await fetchIconAsDataUri(
      '/common/destiny2_content/icon.png',
      {
        fetcher: mockFetch,
      },
    );
    const second = await fetchIconAsDataUri(
      '/common/destiny2_content/icon.png',
      { fetcher: mockFetch },
    );

    expect(first).toBe('data:image/png;base64,AQIDBA==');
    expect(second).toBe(first);
    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(mockFetch).toHaveBeenCalledWith(
      'https://www.bungie.net/common/destiny2_content/icon.png',
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );

    const failingFetch = vi
      .fn<typeof fetch>()
      .mockRejectedValue(new Error('timeout'));
    const failed = await fetchIconAsDataUri('/common/missing.png', {
      fetcher: failingFetch,
    });
    expect(failed).toBeNull();

    const htmlFetch = vi.fn<typeof fetch>().mockResolvedValue(
      new Response('<html>error</html>', {
        status: 200,
        headers: { 'content-type': 'text/html' },
      }),
    );
    const nonImage = await fetchIconAsDataUri('/common/not-an-image.png', {
      fetcher: htmlFetch,
    });
    expect(nonImage).toBeNull();
  });

  it('builds explicit CDN cache headers for active, completed, and fallback responses', () => {
    expect(buildOgImageHeaders('active')).toEqual({
      'Content-Type': 'image/png',
      'Cache-Control': 'public, max-age=60, s-maxage=60',
      'CDN-Cache-Control': 'public, max-age=60',
      'Cloudflare-CDN-Cache-Control': 'public, max-age=60',
      'X-Content-Type-Options': 'nosniff',
    });

    expect(buildOgImageHeaders('completed')).toEqual({
      'Content-Type': 'image/png',
      'Cache-Control': 'public, max-age=3600, s-maxage=86400',
      'CDN-Cache-Control': 'public, max-age=86400',
      'Cloudflare-CDN-Cache-Control': 'public, max-age=86400',
      'X-Content-Type-Options': 'nosniff',
    });

    expect(buildOgImageHeaders('fallback')).toEqual({
      'Content-Type': 'image/png',
      'Cache-Control': 'public, max-age=60, s-maxage=60',
      'CDN-Cache-Control': 'public, max-age=60',
      'Cloudflare-CDN-Cache-Control': 'public, max-age=60',
      'X-Content-Type-Options': 'nosniff',
    });
  });
});

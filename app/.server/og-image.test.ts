import { renderAsync } from '@resvg/resvg-js';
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
  runWithAbortDeadline,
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
  status: 'complete',
  startedAt: new Date('2026-03-01T18:00:00Z'),
  completedAt: new Date('2026-03-01T20:00:00Z'),
  aggregateIds: ['agg-1', 'agg-2'],
};

const mockAggregates: Aggregate[] = [
  {
    id: 'agg-1',
    activityId: '1',
    sessionIds: ['sess-123'],
    characterIds: ['char-1'],
    snapshotIds: [],
    createdAt: new Date('2026-03-01T18:15:00Z'),
    activityDetails: {
      instanceId: '1',
      mode: 'Trials of Osiris',
      activity: 'Competitive',
      description: 'Trials of Osiris',
      location: 'Javelin-4',
      period: new Date('2026-03-01T18:15:00Z'),
      referenceId: 1n,
      activityHash: 1n,
      imageUrl: '',
      activityIcon: '',
      isPrivate: false,
    } as Aggregate['activityDetails'],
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
  },
  {
    id: 'agg-2',
    activityId: '2',
    sessionIds: ['sess-123'],
    characterIds: ['char-1'],
    snapshotIds: [],
    createdAt: new Date('2026-03-01T18:30:00Z'),
    activityDetails: {
      instanceId: '2',
      mode: 'Trials of Osiris',
      activity: 'Competitive',
      description: 'Trials of Osiris',
      location: 'Burnout',
      period: new Date('2026-03-01T18:30:00Z'),
      referenceId: 2n,
      activityHash: 2n,
      imageUrl: '',
      activityIcon: '',
      isPrivate: false,
    } as Aggregate['activityDetails'],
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
  },
];

const mockSnapshot = {
  id: 'snap-123',
  name: 'Solar Hand Cannon Build',
  userId: 'user-1',
  characterId: 'char-1',
  createdAt: new Date('2026-03-01T18:00:00Z'),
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

function getBrandFooterDividerY(svg: string): number | null {
  const match = svg.match(
    /stroke="rgba\(148,\s*163,\s*184,\s*0\.2\)"[^>]*d="M[0-9.]+,([0-9.]+)/,
  );
  return match ? Number(match[1]) : null;
}

async function countOrangeBrandPixelsInFooterBand(
  svg: string,
): Promise<number> {
  const rendered = await renderAsync(svg, {
    fitTo: { mode: 'width', value: 1200 },
    font: { loadSystemFonts: false },
  });
  const { pixels, width } = rendered;
  let orangePixels = 0;

  for (let y = 520; y < 610; y += 1) {
    for (let x = 60; x < 160; x += 1) {
      const offset = (y * width + x) * 4;
      const r = pixels[offset] ?? 0;
      const g = pixels[offset + 1] ?? 0;
      const b = pixels[offset + 2] ?? 0;
      if (r > 180 && g > 70 && g < 160 && b < 80) {
        orangePixels += 1;
      }
    }
  }
  return orangePixels;
}

describe('og-image generator', () => {
  afterEach(() => {
    clearOgIconCache();
  });

  it('warms up the OG renderer idempotently', async () => {
    await expect(warmupOgRenderer()).resolves.toBeUndefined();
    await expect(warmupOgRenderer()).resolves.toBeUndefined();
  });

  it('generates a valid 1200x630 PNG for a session with BrandFooter visibly inside bounds', async () => {
    const element = await buildSessionOgElement({
      session: mockSession,
      aggregates: mockAggregates,
      profile: mockProfile,
    });
    const svg = await renderOgElementToSvg(element);
    const footerDividerY = getBrandFooterDividerY(svg);
    expect(footerDividerY).not.toBeNull();
    expect(footerDividerY!).toBeGreaterThanOrEqual(450);
    expect(footerDividerY!).toBeLessThanOrEqual(550);
    expect(await countOrangeBrandPixelsInFooterBand(svg)).toBeGreaterThan(20);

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

  it('generates a valid 1200x630 PNG for a loadout snapshot with BrandFooter visibly inside bounds', async () => {
    const element = await buildLoadoutOgElement({
      snapshot: mockSnapshot,
      profile: mockProfile,
    });
    const svg = await renderOgElementToSvg(element);
    const footerDividerY = getBrandFooterDividerY(svg);
    expect(footerDividerY).not.toBeNull();
    expect(footerDividerY!).toBeGreaterThanOrEqual(450);
    expect(footerDividerY!).toBeLessThanOrEqual(550);
    expect(await countOrangeBrandPixelsInFooterBand(svg)).toBeGreaterThan(20);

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

  it('prefetches and caches remote icons and rejects oversized or invalid responses', async () => {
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

    const oversizedHeaderFetch = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(new Uint8Array(10), {
        status: 200,
        headers: {
          'content-type': 'image/png',
          'content-length': '1024',
        },
      }),
    );
    expect(
      await fetchIconAsDataUri('/common/too-big-header.png', {
        fetcher: oversizedHeaderFetch,
        maxBytes: 64,
      }),
    ).toBeNull();

    const oversizedStreamFetch = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        new ReadableStream({
          start(controller) {
            controller.enqueue(new Uint8Array(40));
            controller.enqueue(new Uint8Array(40));
            controller.close();
          },
        }),
        {
          status: 200,
          headers: { 'content-type': 'image/png' },
        },
      ),
    );
    expect(
      await fetchIconAsDataUri('/common/too-big-stream.png', {
        fetcher: oversizedStreamFetch,
        maxBytes: 64,
      }),
    ).toBeNull();

    const failingFetch = vi
      .fn<typeof fetch>()
      .mockRejectedValue(new Error('timeout'));
    expect(
      await fetchIconAsDataUri('/common/missing.png', {
        fetcher: failingFetch,
      }),
    ).toBeNull();

    const htmlFetch = vi.fn<typeof fetch>().mockResolvedValue(
      new Response('<html>error</html>', {
        status: 200,
        headers: { 'content-type': 'text/html' },
      }),
    );
    expect(
      await fetchIconAsDataUri('/common/not-an-image.png', {
        fetcher: htmlFetch,
      }),
    ).toBeNull();
  });

  it('aborts and rejects when runWithAbortDeadline exceeds timeoutMs', async () => {
    let observedAbort = false;
    await expect(
      runWithAbortDeadline(
        (signal) =>
          new Promise<string>((_resolve) => {
            signal.addEventListener('abort', () => {
              observedAbort = true;
            });
          }),
        20,
      ),
    ).rejects.toThrow(/timed out/i);
    expect(observedAbort).toBe(true);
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

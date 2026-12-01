import { createError, log } from 'evlog';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { ReactElement, ReactNode } from 'react';
import type { Font } from 'satori';
import type { Aggregate, CharacterSnapshot, Profile, Session } from '~/api';
import {
  ENERGY_BUCKET,
  KINETIC_BUCKET,
  POWER_BUCKET,
  SUBCLASS_BUCKET,
  getExotic,
} from '~/hooks/use-loadout';
import { getItemIconUrl } from '~/lib/utils';

const OG_WIDTH = 1200;
const OG_HEIGHT = 630;
const BUNGIE_ORIGIN = 'https://www.bungie.net';
const ICON_FETCH_TIMEOUT_MS = 1500;
const OG_RENDER_TIMEOUT_MS = 4500;
export const OG_UPSTREAM_TIMEOUT_MS = 3500;
const MAX_ICON_CACHE_ENTRIES = 500;
const MAX_ICON_BYTES = 256 * 1024;

export type OgCacheProfile = 'active' | 'completed' | 'fallback' | 'not-found';

const OG_CACHE_TTLS: Record<
  OgCacheProfile,
  { browserSeconds: number; edgeSeconds: number }
> = {
  active: { browserSeconds: 60, edgeSeconds: 60 },
  completed: { browserSeconds: 3600, edgeSeconds: 86400 },
  fallback: { browserSeconds: 60, edgeSeconds: 60 },
  'not-found': { browserSeconds: 300, edgeSeconds: 300 },
};

let cachedFontsPromise: Promise<Font[]> | null = null;
let cachedDefaultBgPromise: Promise<string | null> | null = null;
let cachedFallbackPngPromise: Promise<Buffer> | null = null;
let cachedWarmupPromise: Promise<void> | null = null;
let cachedRenderersPromise: Promise<{
  satori: typeof import('satori').default;
  renderAsync: typeof import('@resvg/resvg-js').renderAsync;
}> | null = null;

const iconDataUriCache = new Map<string, string>();
const inFlightIconFetches = new Map<string, Promise<string | null>>();

export function buildOgImageHeaders(
  profile: OgCacheProfile,
): Record<string, string> {
  const { browserSeconds, edgeSeconds } = OG_CACHE_TTLS[profile];
  const edgeDirective = `public, max-age=${edgeSeconds}`;
  const cacheControl = `public, max-age=${browserSeconds}, s-maxage=${edgeSeconds}`;

  return {
    'Content-Type': 'image/png',
    'Cache-Control': cacheControl,
    'CDN-Cache-Control': edgeDirective,
    'Cloudflare-CDN-Cache-Control': edgeDirective,
    'X-Content-Type-Options': 'nosniff',
  };
}

function loadOgRenderers() {
  if (!cachedRenderersPromise) {
    cachedRenderersPromise = Promise.all([
      import('satori'),
      import('@resvg/resvg-js'),
    ])
      .then(([satoriModule, resvgModule]) => ({
        satori: satoriModule.default,
        renderAsync: resvgModule.renderAsync,
      }))
      .catch((error) => {
        cachedRenderersPromise = null;
        throw error;
      });
  }
  return cachedRenderersPromise;
}

function toBungieUrl(rawUrl?: string | null): string | null {
  if (!rawUrl) return null;
  if (rawUrl.startsWith('data:')) return rawUrl;
  if (rawUrl.startsWith('http://') || rawUrl.startsWith('https://')) {
    return rawUrl;
  }
  return `${BUNGIE_ORIGIN}${rawUrl.startsWith('/') ? '' : '/'}${rawUrl}`;
}

function setBoundedIconCache(url: string, dataUri: string) {
  if (iconDataUriCache.has(url)) {
    iconDataUriCache.delete(url);
  } else if (iconDataUriCache.size >= MAX_ICON_CACHE_ENTRIES) {
    const oldestKey = iconDataUriCache.keys().next().value;
    if (oldestKey) {
      iconDataUriCache.delete(oldestKey);
    }
  }
  iconDataUriCache.set(url, dataUri);
}

export function clearOgIconCache() {
  iconDataUriCache.clear();
  inFlightIconFetches.clear();
}

async function readBoundedResponseBuffer(
  response: Response,
  maxBytes: number,
): Promise<Buffer | null> {
  const contentLengthHeader = response.headers.get('content-length');
  if (contentLengthHeader !== null) {
    const declaredBytes = Number(contentLengthHeader);
    if (Number.isFinite(declaredBytes) && declaredBytes > maxBytes) {
      await response.body?.cancel().catch(() => {});
      return null;
    }
  }

  if (!response.body) {
    const buffer = Buffer.from(await response.arrayBuffer());
    return buffer.byteLength > 0 && buffer.byteLength <= maxBytes
      ? buffer
      : null;
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value || value.byteLength === 0) continue;
      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        await reader.cancel().catch(() => {});
        return null;
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  if (totalBytes === 0) {
    return null;
  }
  return Buffer.concat(chunks, totalBytes);
}

export async function fetchIconAsDataUri(
  rawUrl?: string | null,
  options?: { timeoutMs?: number; maxBytes?: number; fetcher?: typeof fetch },
): Promise<string | null> {
  const url = toBungieUrl(rawUrl);
  if (!url) return null;
  if (url.startsWith('data:')) return url;

  const cached = iconDataUriCache.get(url);
  if (cached) return cached;

  const inFlight = inFlightIconFetches.get(url);
  if (inFlight) return inFlight;

  const timeoutMs = options?.timeoutMs ?? ICON_FETCH_TIMEOUT_MS;
  const maxBytes = options?.maxBytes ?? MAX_ICON_BYTES;
  const fetcher = options?.fetcher ?? fetch;

  const fetchPromise = (async () => {
    try {
      const response = await fetcher(url, {
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!response.ok) {
        await response.body?.cancel().catch(() => {});
        return null;
      }
      const rawContentType = response.headers.get('content-type') ?? '';
      const mimeType = rawContentType.split(';')[0]?.trim().toLowerCase();
      if (!mimeType || !mimeType.startsWith('image/')) {
        await response.body?.cancel().catch(() => {});
        return null;
      }
      const buffer = await readBoundedResponseBuffer(response, maxBytes);
      if (!buffer) {
        return null;
      }
      const dataUri = `data:${mimeType};base64,${buffer.toString('base64')}`;
      setBoundedIconCache(url, dataUri);
      return dataUri;
    } catch {
      return null;
    } finally {
      inFlightIconFetches.delete(url);
    }
  })();

  inFlightIconFetches.set(url, fetchPromise);
  return fetchPromise;
}

async function loadFonts(): Promise<Font[]> {
  if (!cachedFontsPromise) {
    cachedFontsPromise = (async (): Promise<Font[]> => {
      const fontsDir = path.join(process.cwd(), 'node_modules', '@fontsource');
      const [interRegular, interSemiBold, interBold, icelandRegular] =
        await Promise.all([
          fs.readFile(
            path.join(
              fontsDir,
              'inter',
              'files',
              'inter-latin-400-normal.woff',
            ),
          ),
          fs.readFile(
            path.join(
              fontsDir,
              'inter',
              'files',
              'inter-latin-600-normal.woff',
            ),
          ),
          fs.readFile(
            path.join(
              fontsDir,
              'inter',
              'files',
              'inter-latin-800-normal.woff',
            ),
          ),
          fs.readFile(
            path.join(
              fontsDir,
              'iceland',
              'files',
              'iceland-latin-400-normal.woff',
            ),
          ),
        ]);

      return [
        {
          name: 'Inter',
          data: interRegular,
          weight: 400,
          style: 'normal',
        },
        {
          name: 'Inter',
          data: interSemiBold,
          weight: 600,
          style: 'normal',
        },
        {
          name: 'Inter',
          data: interBold,
          weight: 800,
          style: 'normal',
        },
        {
          name: 'Iceland',
          data: icelandRegular,
          weight: 400,
          style: 'normal',
        },
      ];
    })().catch((error) => {
      cachedFontsPromise = null;
      throw error;
    });
  }
  return cachedFontsPromise;
}

async function loadDefaultBackgroundDataUri(): Promise<string | null> {
  if (!cachedDefaultBgPromise) {
    cachedDefaultBgPromise = (async () => {
      try {
        const jpgBuffer = await fs.readFile(
          path.join(process.cwd(), 'public', 'og-bg.jpg'),
        );
        return `data:image/jpeg;base64,${jpgBuffer.toString('base64')}`;
      } catch {
        try {
          const pngBuffer = await fs.readFile(
            path.join(process.cwd(), 'public', 'og-image.png'),
          );
          return `data:image/png;base64,${pngBuffer.toString('base64')}`;
        } catch {
          return null;
        }
      }
    })();
  }
  return cachedDefaultBgPromise;
}

export async function getFallbackOgPng(): Promise<Buffer> {
  if (!cachedFallbackPngPromise) {
    cachedFallbackPngPromise = fs
      .readFile(path.join(process.cwd(), 'public', 'og-image.png'))
      .catch((error) => {
        cachedFallbackPngPromise = null;
        throw error;
      });
  }
  return cachedFallbackPngPromise;
}

export async function renderOgElementToSvg(
  element: ReactElement,
): Promise<string> {
  const [fonts, { satori }] = await Promise.all([
    loadFonts(),
    loadOgRenderers(),
  ]);
  return satori(element, {
    width: OG_WIDTH,
    height: OG_HEIGHT,
    fonts,
  });
}

export async function runWithAbortDeadline<T>(
  task: (signal: AbortSignal) => Promise<T>,
  timeoutMs: number,
  timeoutMessage = `OG image render timed out after ${timeoutMs}ms`,
): Promise<T> {
  const controller = new AbortController();
  let timeoutId: ReturnType<typeof setTimeout> | undefined;

  const taskPromise = Promise.resolve().then(() => task(controller.signal));
  taskPromise.catch(() => {});

  const timeoutPromise = new Promise<never>((_resolve, reject) => {
    timeoutId = setTimeout(() => {
      const timeoutError = createError({
        message: timeoutMessage,
        status: 504,
        why: 'OG image rendering exceeded the deadline before crawler timeout',
        fix: 'Serve the fallback OG image so social unfurlers do not time out',
      });
      controller.abort(timeoutError);
      reject(timeoutError);
    }, timeoutMs);
  });

  try {
    return await Promise.race([taskPromise, timeoutPromise]);
  } finally {
    if (timeoutId !== undefined) {
      clearTimeout(timeoutId);
    }
  }
}

export async function renderOgElementToPng(
  element: ReactElement,
  options?: { timeoutMs?: number },
): Promise<Buffer> {
  const timeoutMs = options?.timeoutMs ?? OG_RENDER_TIMEOUT_MS;
  return runWithAbortDeadline(async (signal) => {
    const [svg, { renderAsync }] = await Promise.all([
      renderOgElementToSvg(element),
      loadOgRenderers(),
    ]);
    if (signal.aborted) {
      throw signal.reason;
    }
    const rendered = await renderAsync(
      svg,
      {
        fitTo: {
          mode: 'width',
          value: OG_WIDTH,
        },
        font: {
          loadSystemFonts: false,
        },
      },
      signal,
    );
    if (signal.aborted) {
      throw signal.reason;
    }
    return rendered.asPng();
  }, timeoutMs);
}

export function warmupOgRenderer(): Promise<void> {
  if (!cachedWarmupPromise) {
    cachedWarmupPromise = (async () => {
      const [fonts, { satori, renderAsync }] = await Promise.all([
        loadFonts(),
        loadOgRenderers(),
        loadDefaultBackgroundDataUri(),
        getFallbackOgPng().catch(() => null),
      ]);

      const svg = await satori(
        <div
          style={{
            display: 'flex',
            width: '64px',
            height: '32px',
            fontFamily: 'Inter',
          }}
        >
          1T
        </div>,
        {
          width: 64,
          height: 32,
          fonts,
        },
      );

      await renderAsync(svg, {
        fitTo: {
          mode: 'width',
          value: 64,
        },
        font: {
          loadSystemFonts: false,
        },
      });
    })().catch((error) => {
      cachedWarmupPromise = null;
      throw error;
    });
  }
  return cachedWarmupPromise;
}

export function scheduleOgRendererWarmup() {
  const timer = setTimeout(() => {
    void warmupOgRenderer()
      .then(() => {
        log.info({
          action: 'og.warmup',
          status: 'ready',
        });
      })
      .catch((error) => {
        log.error({
          action: 'og.warmup',
          status: 'failed',
          error: error instanceof Error ? error.message : String(error),
        });
      });
  }, 0);
  timer.unref();
}

function OgCardFrame({
  bgDataUri,
  padding,
  children,
}: {
  bgDataUri: string | null;
  padding: string;
  children: ReactNode;
}) {
  return (
    <div
      style={{
        display: 'flex',
        position: 'relative',
        width: `${OG_WIDTH}px`,
        height: `${OG_HEIGHT}px`,
        backgroundColor: '#090d16',
        color: '#f8fafc',
        fontFamily: 'Inter',
        overflow: 'hidden',
      }}
    >
      {bgDataUri && (
        <img
          src={bgDataUri}
          width={OG_WIDTH}
          height={OG_HEIGHT}
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            width: `${OG_WIDTH}px`,
            height: `${OG_HEIGHT}px`,
            objectFit: 'cover',
            opacity: 0.28,
          }}
        />
      )}
      <div
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          width: `${OG_WIDTH}px`,
          height: `${OG_HEIGHT}px`,
          background:
            'linear-gradient(135deg, rgba(9,13,22,0.92) 0%, rgba(15,23,42,0.85) 60%, rgba(249,115,22,0.18) 100%)',
        }}
      />

      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          flex: 1,
          width: '100%',
          height: '100%',
          padding,
          boxSizing: 'border-box',
          position: 'relative',
        }}
      >
        {children}
      </div>
    </div>
  );
}

function SessionStatCard({
  label,
  value,
  valueColor = '#f8fafc',
  subtitle,
}: {
  label: string;
  value: string;
  valueColor?: string;
  subtitle?: string;
}) {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        flex: 1,
        padding: '22px 26px',
        borderRadius: '16px',
        backgroundColor: 'rgba(15, 23, 42, 0.85)',
        border: '1.5px solid rgba(148, 163, 184, 0.22)',
        gap: '8px',
      }}
    >
      <span
        style={{
          fontSize: '15px',
          fontWeight: 600,
          textTransform: 'uppercase',
          letterSpacing: '1.5px',
          color: '#94a3b8',
        }}
      >
        {label}
      </span>
      {subtitle ? (
        <div style={{ display: 'flex', alignItems: 'baseline', gap: '10px' }}>
          <span
            style={{
              fontFamily: 'Iceland',
              fontSize: '56px',
              color: valueColor,
              lineHeight: 1,
            }}
          >
            {value}
          </span>
          <span
            style={{
              fontSize: '18px',
              fontWeight: 600,
              color: '#94a3b8',
            }}
          >
            {subtitle}
          </span>
        </div>
      ) : (
        <span
          style={{
            fontFamily: 'Iceland',
            fontSize: '56px',
            color: valueColor,
            lineHeight: 1,
          }}
        >
          {value}
        </span>
      )}
    </div>
  );
}

function BrandFooter() {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        width: '100%',
        borderTop: '1px solid rgba(148, 163, 184, 0.2)',
        paddingTop: '20px',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
        <span
          style={{
            fontFamily: 'Iceland',
            fontSize: '42px',
            letterSpacing: '2px',
            color: '#f97316',
          }}
        >
          1
        </span>
        <span
          style={{
            fontFamily: 'Iceland',
            fontSize: '42px',
            letterSpacing: '2px',
            color: '#f8fafc',
          }}
        >
          TRICK
        </span>
        <span
          style={{
            fontSize: '18px',
            color: '#94a3b8',
            marginLeft: '8px',
            fontWeight: 600,
          }}
        >
          Destiny 2 PvP Performance Tracker
        </span>
      </div>
      <span
        style={{
          fontSize: '18px',
          fontWeight: 600,
          color: '#cbd5e1',
          letterSpacing: '0.5px',
        }}
      >
        d2onetrick.com
      </span>
    </div>
  );
}

export interface SessionOgCardData {
  session: Session;
  aggregates: Aggregate[];
  profile?: Profile | null;
}

export async function buildSessionOgElement({
  session,
  aggregates,
  profile,
}: SessionOgCardData): Promise<ReactElement> {
  const character = profile?.characters?.find(
    (c) => c.id === session.characterId,
  );
  const [bgDataUri, emblemIconDataUri] = await Promise.all([
    loadDefaultBackgroundDataUri(),
    fetchIconAsDataUri(character?.emblemURL),
  ]);

  const summary = aggregates.reduce(
    (acc, agg) => {
      const p = agg.performance?.[session.characterId];
      if (!p) return acc;
      acc.kills += p.playerStats?.kills?.value ?? 0;
      acc.deaths += p.playerStats?.deaths?.value ?? 0;
      acc.assists += p.playerStats?.assists?.value ?? 0;
      acc.wins += p.playerStats?.standing?.value === 0 ? 1 : 0;
      acc.games += 1;
      return acc;
    },
    { kills: 0, deaths: 0, assists: 0, wins: 0, games: 0 },
  );

  const gamesCount =
    summary.games > 0 ? summary.games : (session.aggregateIds?.length ?? 0);
  const wins = summary.wins;
  const losses = Math.max(0, gamesCount - wins);
  const winRate = gamesCount > 0 ? Math.round((wins / gamesCount) * 100) : 0;
  const kd =
    summary.games > 0
      ? summary.deaths > 0
        ? summary.kills / summary.deaths
        : summary.kills
      : 0;
  const kda =
    summary.games > 0
      ? summary.deaths > 0
        ? (summary.kills + summary.assists) / summary.deaths
        : summary.kills + summary.assists
      : 0;

  const isLive = session.status === 'pending';
  const sessionTitle = session.name || 'Crucible Session';
  const guardianName = profile?.displayName || 'Guardian';
  const characterLabel = [character?.class, character?.currentTitle]
    .filter(Boolean)
    .join(' • ');

  return (
    <OgCardFrame bgDataUri={bgDataUri} padding="52px 64px">
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          width: '100%',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '18px' }}>
          {emblemIconDataUri ? (
            <img
              src={emblemIconDataUri}
              width={64}
              height={64}
              style={{
                borderRadius: '12px',
                border: '2px solid rgba(248, 250, 252, 0.25)',
              }}
            />
          ) : (
            <div
              style={{
                width: '64px',
                height: '64px',
                borderRadius: '12px',
                backgroundColor: '#1e293b',
                border: '2px solid rgba(249, 115, 22, 0.5)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '28px',
                fontWeight: 800,
                color: '#f97316',
              }}
            >
              1T
            </div>
          )}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <span
              style={{
                fontSize: '28px',
                fontWeight: 800,
                color: '#f8fafc',
              }}
            >
              {guardianName}
            </span>
            {characterLabel && (
              <span
                style={{
                  fontSize: '18px',
                  fontWeight: 600,
                  color: '#94a3b8',
                  textTransform: 'uppercase',
                  letterSpacing: '1.5px',
                }}
              >
                {characterLabel}
              </span>
            )}
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            padding: '10px 22px',
            borderRadius: '9999px',
            backgroundColor: isLive
              ? 'rgba(249, 115, 22, 0.2)'
              : 'rgba(51, 65, 85, 0.65)',
            border: isLive
              ? '2px solid #f97316'
              : '1.5px solid rgba(148, 163, 184, 0.35)',
          }}
        >
          <div
            style={{
              width: '12px',
              height: '12px',
              borderRadius: '9999px',
              backgroundColor: isLive ? '#f97316' : '#38bdf8',
            }}
          />
          <span
            style={{
              fontSize: '18px',
              fontWeight: 800,
              letterSpacing: '1.5px',
              textTransform: 'uppercase',
              color: isLive ? '#fb923c' : '#e2e8f0',
            }}
          >
            {isLive ? 'Active Session' : 'Session Summary'}
          </span>
        </div>
      </div>

      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: '28px',
          width: '100%',
        }}
      >
        <div
          style={{
            fontSize: '56px',
            fontWeight: 800,
            color: '#ffffff',
            lineHeight: 1.1,
            maxWidth: '1050px',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          {sessionTitle}
        </div>

        <div
          style={{
            display: 'flex',
            gap: '20px',
            width: '100%',
          }}
        >
          <SessionStatCard
            label="Matches"
            value={String(gamesCount)}
            subtitle={`(${wins}W - ${losses}L)`}
          />
          <SessionStatCard
            label="Win Rate"
            value={`${winRate}%`}
            valueColor={winRate >= 50 ? '#34d399' : '#f87171'}
          />
          <SessionStatCard label="K/D" value={kd.toFixed(2)} />
          <SessionStatCard
            label="Efficiency"
            value={kda.toFixed(2)}
            valueColor="#38bdf8"
          />
        </div>
      </div>

      <BrandFooter />
    </OgCardFrame>
  );
}

export async function generateSessionOgPng(
  data: SessionOgCardData,
): Promise<Buffer> {
  const element = await buildSessionOgElement(data);
  return renderOgElementToPng(element);
}

export interface LoadoutOgCardData {
  snapshot: CharacterSnapshot;
  profile?: Profile | null;
}

export async function buildLoadoutOgElement({
  snapshot,
  profile,
}: LoadoutOgCardData): Promise<ReactElement> {
  const character = profile?.characters?.find(
    (c) => c.id === snapshot.characterId,
  );
  const subclassItem = snapshot.loadout?.[SUBCLASS_BUCKET];
  const weaponBuckets = [
    { label: 'Kinetic', item: snapshot.loadout?.[KINETIC_BUCKET] },
    { label: 'Energy', item: snapshot.loadout?.[ENERGY_BUCKET] },
    { label: 'Power', item: snapshot.loadout?.[POWER_BUCKET] },
  ];
  const { armor: exoticArmor } = getExotic(snapshot.loadout);

  const [
    bgDataUri,
    emblemIconDataUri,
    subclassIconDataUri,
    exoticArmorIconDataUri,
    ...weaponIconDataUris
  ] = await Promise.all([
    loadDefaultBackgroundDataUri(),
    fetchIconAsDataUri(character?.emblemURL),
    fetchIconAsDataUri(
      getItemIconUrl(subclassItem?.details) ||
        subclassItem?.details?.baseInfo?.icon,
    ),
    fetchIconAsDataUri(
      getItemIconUrl(exoticArmor?.details) ||
        exoticArmor?.details?.baseInfo?.icon,
    ),
    ...weaponBuckets.map(({ item }) =>
      fetchIconAsDataUri(
        getItemIconUrl(item?.details) || item?.details?.baseInfo?.icon,
      ),
    ),
  ]);

  const subclassName =
    subclassItem?.details?.baseInfo?.name || subclassItem?.name || 'Subclass';
  const exoticArmorName =
    exoticArmor?.details?.baseInfo?.name || exoticArmor?.name;
  const guardianName = profile?.displayName || 'Guardian';
  const loadoutTitle = snapshot.name || 'Crucible Loadout';

  return (
    <OgCardFrame bgDataUri={bgDataUri} padding="48px 64px">
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          width: '100%',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          {emblemIconDataUri && (
            <img
              src={emblemIconDataUri}
              width={56}
              height={56}
              style={{
                borderRadius: '10px',
                border: '2px solid rgba(248, 250, 252, 0.25)',
              }}
            />
          )}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
            <span
              style={{
                fontSize: '24px',
                fontWeight: 800,
                color: '#f8fafc',
              }}
            >
              {guardianName}
            </span>
            <span
              style={{
                fontSize: '15px',
                fontWeight: 600,
                color: '#94a3b8',
                textTransform: 'uppercase',
                letterSpacing: '1.5px',
              }}
            >
              {character?.class
                ? `${character.class} Loadout`
                : 'Loadout Snapshot'}
            </span>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          {exoticArmorName && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                padding: '8px 18px',
                borderRadius: '12px',
                backgroundColor: 'rgba(234, 179, 8, 0.14)',
                border: '1.5px solid rgba(234, 179, 8, 0.45)',
              }}
            >
              {exoticArmorIconDataUri && (
                <img
                  src={exoticArmorIconDataUri}
                  width={36}
                  height={36}
                  style={{ borderRadius: '6px' }}
                />
              )}
              <span
                style={{
                  fontSize: '16px',
                  fontWeight: 600,
                  color: '#fde047',
                }}
              >
                {exoticArmorName}
              </span>
            </div>
          )}

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              padding: '8px 18px',
              borderRadius: '12px',
              backgroundColor: 'rgba(30, 41, 59, 0.85)',
              border: '1.5px solid rgba(148, 163, 184, 0.3)',
            }}
          >
            {subclassIconDataUri && (
              <img
                src={subclassIconDataUri}
                width={36}
                height={36}
                style={{ borderRadius: '6px' }}
              />
            )}
            <span
              style={{
                fontSize: '16px',
                fontWeight: 600,
                color: '#e2e8f0',
              }}
            >
              {subclassName}
            </span>
          </div>
        </div>
      </div>

      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: '24px',
          width: '100%',
        }}
      >
        <div
          style={{
            fontSize: '50px',
            fontWeight: 800,
            color: '#ffffff',
            lineHeight: 1.1,
            maxWidth: '1050px',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          {loadoutTitle}
        </div>

        <div
          style={{
            display: 'flex',
            gap: '20px',
            width: '100%',
          }}
        >
          {weaponBuckets.map(({ label, item }, index) => {
            const iconDataUri = weaponIconDataUris[index] ?? null;
            const itemName =
              item?.details?.baseInfo?.name || item?.name || 'Empty Slot';
            const itemType =
              item?.details?.baseInfo?.itemTypeDisplayName || label;

            return (
              <div
                key={label}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  flex: 1,
                  gap: '16px',
                  padding: '20px',
                  borderRadius: '16px',
                  backgroundColor: 'rgba(15, 23, 42, 0.85)',
                  border: '1.5px solid rgba(148, 163, 184, 0.22)',
                }}
              >
                {iconDataUri ? (
                  <img
                    src={iconDataUri}
                    width={76}
                    height={76}
                    style={{
                      borderRadius: '10px',
                      border: '1.5px solid rgba(248, 250, 252, 0.2)',
                    }}
                  />
                ) : (
                  <div
                    style={{
                      width: '76px',
                      height: '76px',
                      borderRadius: '10px',
                      backgroundColor: '#1e293b',
                    }}
                  />
                )}
                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '4px',
                    overflow: 'hidden',
                  }}
                >
                  <span
                    style={{
                      fontSize: '13px',
                      fontWeight: 600,
                      textTransform: 'uppercase',
                      letterSpacing: '1.5px',
                      color: '#f97316',
                    }}
                  >
                    {itemType}
                  </span>
                  <span
                    style={{
                      fontSize: '22px',
                      fontWeight: 800,
                      color: '#f8fafc',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                      maxWidth: '210px',
                    }}
                  >
                    {itemName}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <BrandFooter />
    </OgCardFrame>
  );
}

export async function generateLoadoutOgPng(
  data: LoadoutOgCardData,
): Promise<Buffer> {
  const element = await buildLoadoutOgElement(data);
  return renderOgElementToPng(element);
}

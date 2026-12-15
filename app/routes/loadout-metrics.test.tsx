import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cacheControlContext } from '~/.server/cache-control';
import { type TelemetryMatch, getCharacterTelemetry } from '~/api';
import {
  apiError,
  apiOk,
  makeOneTrickError,
  makeProfile,
} from '~/test/api-helpers';
import { makeSnapshot } from '~/test/loadout-fixtures';
import { makeLoaderArgs, makeRouterContext } from '~/test/router-helpers';
import {
  makeCharacterTelemetry,
  makeTelemetryMatch,
  makeTelemetrySnapshotSummary,
} from '~/test/telemetry-fixtures';

import { LoadoutMetrics, loader } from './loadout-metrics';

type LoadoutMetricsProps = ComponentProps<typeof LoadoutMetrics>;

const DEFAULT_PARAMS = {
  id: 'user-1',
  characterId: 'char-1',
  snapshotId: 'snap-1',
};

function makeLoadoutMetricsProps(
  loaderData: LoadoutMetricsProps['loaderData'],
  params: LoadoutMetricsProps['params'] = DEFAULT_PARAMS,
): LoadoutMetricsProps {
  return { loaderData, params } as LoadoutMetricsProps;
}

if (typeof window !== 'undefined' && !window.ResizeObserver) {
  class ResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  window.ResizeObserver = ResizeObserver;
  global.ResizeObserver = ResizeObserver;
}

const mockUseLoadoutData = vi.fn();
const mockUseOptionalProfileData = vi.fn();

vi.mock('~/hooks/use-route-loaders', () => ({
  useLoadoutData: () => mockUseLoadoutData(),
  useOptionalProfileData: () => mockUseOptionalProfileData(),
}));

vi.mock('~/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('~/api')>();
  return {
    ...actual,
    getCharacterTelemetry: vi.fn(),
  };
});

function makeLoadoutMatch(
  id: string,
  location: string,
  kills: number,
  deaths: number,
  won: boolean,
): TelemetryMatch {
  return makeTelemetryMatch({
    activityId: `act-${id}`,
    period: new Date(`2026-10-0${id.slice(-1)}T12:00:00Z`),
    location,
    activity: 'Control',
    estimatedGameMode: 'quickplay',
    kills,
    deaths,
    assists: 5,
    won,
    snapshotId: 'snap-1',
    snapshotConfidence: 'high',
  });
}

describe('loadout-metrics route loader and component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseLoadoutData.mockReturnValue({
      snapshot: makeSnapshot({ id: 'snap-1', name: 'Ace + Matador' }),
      path: 'https://d2onetrick.com/profile/user-1/c/char-1/loadouts/snap-1',
    });
    mockUseOptionalProfileData.mockReturnValue({
      profile: makeProfile({ id: 'user-1', displayName: 'Zone 6 Weegee' }),
    });
  });

  it('loads loadout telemetry via getCharacterTelemetry scoped by snapshotId and marks response public cacheable', async () => {
    const matches = [makeLoadoutMatch('1', 'Javelin-4', 20, 10, true)];
    vi.mocked(getCharacterTelemetry).mockResolvedValueOnce(
      apiOk(
        makeCharacterTelemetry({
          matches,
          snapshots: {
            'snap-1': makeTelemetrySnapshotSummary({
              id: 'snap-1',
              name: 'Ace + Matador',
            }),
          },
          weapons: {},
          totalCount: 1,
          truncated: false,
        }),
      ),
    );

    const cacheState = { publicEligible: false, optOut: false };
    const context = makeRouterContext((ctx) => {
      ctx.set(cacheControlContext, cacheState);
    });

    const res = await loader(
      makeLoaderArgs({
        params: DEFAULT_PARAMS,
        context,
        request:
          'http://localhost/profile/user-1/c/char-1/loadouts/snap-1/metrics',
      }),
    );

    expect(getCharacterTelemetry).toHaveBeenCalledTimes(1);
    expect(getCharacterTelemetry).toHaveBeenCalledWith({
      path: { userId: 'user-1', characterId: 'char-1' },
      query: { snapshotId: 'snap-1' },
    });
    expect(res.error).toBeUndefined();
    expect(res.matches).toHaveLength(1);
    expect(res.hasWeaponTelemetry).toBe(true);
    expect(res.totalCount).toBe(1);
    expect(res.truncated).toBe(false);
    expect(cacheState).toEqual({ publicEligible: true, optOut: false });
  });

  it('returns error state and opts out of public cache when getCharacterTelemetry fails', async () => {
    vi.mocked(getCharacterTelemetry).mockResolvedValueOnce(
      apiError(makeOneTrickError({ message: 'Not Found' }), 404),
    );

    const cacheState = { publicEligible: true, optOut: false };
    const context = makeRouterContext((ctx) => {
      ctx.set(cacheControlContext, cacheState);
    });

    const res = await loader(
      makeLoaderArgs({
        params: DEFAULT_PARAMS,
        context,
        request:
          'http://localhost/profile/user-1/c/char-1/loadouts/snap-1/metrics',
      }),
    );

    expect(res.error).toBe('Failed to load loadout metrics');
    expect(res.matches).toEqual([]);
    expect(cacheState.optOut).toBe(true);
  });

  it('returns error state when getCharacterTelemetry rejects with a network error', async () => {
    vi.mocked(getCharacterTelemetry).mockRejectedValueOnce(
      new Error('fetch failed'),
    );

    const res = await loader(
      makeLoaderArgs({
        params: DEFAULT_PARAMS,
        request:
          'http://localhost/profile/user-1/c/char-1/loadouts/snap-1/metrics',
      }),
    );

    expect(res.error).toBe('Failed to load loadout metrics');
    expect(res.matches).toEqual([]);
    expect(res.totalCount).toBe(0);
    expect(res.truncated).toBe(false);
  });

  it('renders MetricsTrendPanel, MapTelemetryPanel, and optional truncation notice when matches exist', () => {
    const matches = [
      makeLoadoutMatch('1', 'Javelin-4', 22, 10, true),
      makeLoadoutMatch('2', 'Javelin-4', 18, 9, true),
      makeLoadoutMatch('3', 'Meltdown', 8, 15, false),
      makeLoadoutMatch('4', 'Meltdown', 7, 14, false),
    ];

    render(
      <MemoryRouter>
        <LoadoutMetrics
          {...makeLoadoutMetricsProps({
            matches,
            weapons: {},
            hasWeaponTelemetry: false,
            totalCount: 520,
            truncated: true,
            error: undefined,
          })}
        />
      </MemoryRouter>,
    );

    expect(screen.getByRole('status')).toHaveTextContent(
      'Showing most recent 4 of 520 tracked matches.',
    );
    expect(
      screen.getByRole('tablist', { name: 'Performance metric selector' }),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Map Telemetry & Swap Insights'),
    ).toBeInTheDocument();
    expect(screen.getAllByText('Javelin-4').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Meltdown').length).toBeGreaterThan(0);
  });

  it('renders Empty state when matches are empty', () => {
    render(
      <MemoryRouter>
        <LoadoutMetrics
          {...makeLoadoutMetricsProps({
            matches: [],
            weapons: {},
            hasWeaponTelemetry: false,
            totalCount: 0,
            truncated: false,
            error: undefined,
          })}
        />
      </MemoryRouter>,
    );

    expect(screen.getByText('No Metrics Recorded Yet')).toBeInTheDocument();
  });
});

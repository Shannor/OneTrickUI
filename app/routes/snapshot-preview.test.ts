import { describe, expect, it, vi } from 'vitest';
import { PRIVATE_NO_STORE_CACHE_CONTROL } from '~/.server/cache-control';
import { getCachedSnapshot } from '~/.server/snapshots';
import {
  apiError,
  apiOk,
  makeOneTrickError,
} from '~/test/api-helpers';
import { makeSnapshot } from '~/test/loadout-fixtures';
import { makeLoaderArgs } from '~/test/router-helpers';

import { loader } from './snapshot-preview';

vi.mock('~/.server/snapshots', () => ({
  getCachedSnapshot: vi.fn(),
}));

vi.mock('~/.server/logger', () => ({
  getRequestLogger: () => ({
    set: vi.fn(),
    error: vi.fn(),
  }),
}));

describe('snapshot-preview resource loader', () => {
  it('returns typed data preserving bigint armorSetBonuses and Date fields for .data requests', async () => {
    const snapshot = makeSnapshot({
      id: 'snap-1',
      name: 'Trials Build',
      createdAt: new Date('2026-12-20T00:00:00Z'),
      armorSetBonuses: [
        {
          setHash: 1234567890123456n,
          setName: 'Artifice Bonus',
          activeCount: 4,
          activePerks: [
            {
              hash: 9876543210987654n,
              name: 'Bonus Perk',
              requiredSetCount: 4,
            },
          ],
        },
      ],
    });

    vi.mocked(getCachedSnapshot).mockResolvedValueOnce(apiOk(snapshot));

    const result = await loader(
      makeLoaderArgs({
        params: { snapshotId: 'snap-1' },
        request: new Request('http://localhost/resources/snapshots/snap-1.data'),
      }),
    );

    if (result instanceof Response) {
      throw new Error('Expected DataWithResponseInit for .data request');
    }
    expect(result.init?.status).toBeUndefined();
    expect(new Headers(result.init?.headers).get('Cache-Control')).toBe(
      PRIVATE_NO_STORE_CACHE_CONTROL,
    );
    expect(result.data.error).toBeNull();
    expect(result.data.snapshot?.createdAt).toBeInstanceOf(Date);
    expect(result.data.snapshot?.armorSetBonuses?.[0]?.setHash).toBe(
      1234567890123456n,
    );
    expect(
      result.data.snapshot?.armorSetBonuses?.[0]?.activePerks?.[0]?.hash,
    ).toBe(9876543210987654n);
  });

  it('returns a JSON-safe Response for direct GET requests with bigint armorSetBonuses', async () => {
    const snapshot = makeSnapshot({
      id: 'snap-direct',
      name: 'Direct Bonus Build',
      armorSetBonuses: [
        {
          setHash: 1234567890123456n,
          setName: 'Artifice Bonus',
          activeCount: 4,
          activePerks: [
            {
              hash: 9876543210987654n,
              name: 'Bonus Perk',
              requiredSetCount: 4,
            },
          ],
        },
      ],
    });

    vi.mocked(getCachedSnapshot).mockResolvedValueOnce(apiOk(snapshot));

    const response = await loader(
      makeLoaderArgs({
        params: { snapshotId: 'snap-direct' },
        request: new Request('http://localhost/resources/snapshots/snap-direct'),
      }),
    );

    expect(response).toBeInstanceOf(Response);
    if (!(response instanceof Response)) return;

    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe(
      PRIVATE_NO_STORE_CACHE_CONTROL,
    );
    const json = (await response.json()) as {
      snapshot: {
        id: string;
        armorSetBonuses: Array<{
          setHash: string;
          activePerks: Array<{ hash: string }>;
        }>;
      };
      error: null;
    };
    expect(json.error).toBeNull();
    expect(json.snapshot.id).toBe('snap-direct');
    expect(json.snapshot.armorSetBonuses[0]?.setHash).toBe('1234567890123456');
    expect(json.snapshot.armorSetBonuses[0]?.activePerks[0]?.hash).toBe(
      '9876543210987654',
    );
  });

  it('returns 400 when snapshotId is missing', async () => {
    const result = await loader(
      makeLoaderArgs({
        params: { snapshotId: '' },
        request: new Request('http://localhost/resources/snapshots/'),
      }),
    );

    if (result instanceof Response) {
      throw new Error('Expected DataWithResponseInit');
    }
    expect(result.init?.status).toBe(400);
    expect(result.data.snapshot).toBeNull();
    expect(result.data.error).toBe('Snapshot ID is required.');
  });

  it('returns 404 when the upstream snapshot is missing', async () => {
    vi.mocked(getCachedSnapshot).mockResolvedValueOnce(
      apiError(makeOneTrickError({ message: 'not found' }), 404),
    );

    const result = await loader(
      makeLoaderArgs({
        params: { snapshotId: 'missing' },
        request: new Request('http://localhost/resources/snapshots/missing'),
      }),
    );

    if (result instanceof Response) {
      throw new Error('Expected DataWithResponseInit');
    }
    expect(result.init?.status).toBe(404);
    expect(result.data.snapshot).toBeNull();
    expect(result.data.error).toBe('This loadout could not be found.');
  });

  it('returns 502 on upstream server failures', async () => {
    vi.mocked(getCachedSnapshot).mockResolvedValueOnce(
      apiError(makeOneTrickError({ message: 'boom' }), 500),
    );

    const result = await loader(
      makeLoaderArgs({
        params: { snapshotId: 'snap-err' },
        request: new Request('http://localhost/resources/snapshots/snap-err'),
      }),
    );

    if (result instanceof Response) {
      throw new Error('Expected DataWithResponseInit');
    }
    expect(result.init?.status).toBe(502);
    expect(result.data.snapshot).toBeNull();
    expect(result.data.error).toBe(
      'Unable to load full details for this loadout.',
    );
  });

  it('returns 500 when getCachedSnapshot throws unexpectedly', async () => {
    vi.mocked(getCachedSnapshot).mockRejectedValueOnce(new Error('network down'));

    const result = await loader(
      makeLoaderArgs({
        params: { snapshotId: 'snap-throw' },
        request: new Request('http://localhost/resources/snapshots/snap-throw'),
      }),
    );

    if (result instanceof Response) {
      throw new Error('Expected DataWithResponseInit');
    }
    expect(result.init?.status).toBe(500);
    expect(result.data.snapshot).toBeNull();
    expect(result.data.error).toBe(
      'Unable to load full details for this loadout.',
    );
  });
});

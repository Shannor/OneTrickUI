import { describe, expect, it, vi } from 'vitest';
import { getCachedSnapshot } from '~/.server/snapshots';
import type { CharacterSnapshot } from '~/api';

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

function makeArgs(snapshotId?: string) {
  return {
    params: { snapshotId: snapshotId ?? '' },
    request: new Request(
      `http://localhost/resources/snapshots/${snapshotId ?? ''}`,
    ),
    context: {},
  } as unknown as Parameters<typeof loader>[0];
}

describe('snapshot-preview resource loader', () => {
  it('returns typed data preserving bigint armorSetBonuses and Date fields', async () => {
    const snapshot = {
      id: 'snap-1',
      name: 'Trials Build',
      createdAt: new Date('2026-12-20T00:00:00Z'),
      armorSetBonuses: [
        {
          hash: 1234567890123456n,
          name: 'Artifice Bonus',
        },
      ],
    } as unknown as CharacterSnapshot;

    vi.mocked(getCachedSnapshot).mockResolvedValueOnce({
      data: snapshot,
      error: undefined,
      response: new Response(null, { status: 200 }),
    } as unknown as Awaited<ReturnType<typeof getCachedSnapshot>>);

    const result = await loader(makeArgs('snap-1'));
    expect(result.init?.status).toBeUndefined();
    expect(result.data.error).toBeNull();
    expect(result.data.snapshot?.id).toBe('snap-1');
    expect(result.data.snapshot?.createdAt).toBeInstanceOf(Date);
    expect(result.data.snapshot?.armorSetBonuses?.[0]).toEqual({
      hash: 1234567890123456n,
      name: 'Artifice Bonus',
    });
  });

  it('returns 404 when the upstream snapshot is missing', async () => {
    vi.mocked(getCachedSnapshot).mockResolvedValueOnce({
      data: undefined,
      error: { message: 'not found' },
      response: new Response(null, { status: 404 }),
    } as unknown as Awaited<ReturnType<typeof getCachedSnapshot>>);

    const result = await loader(makeArgs('missing'));
    expect(result.init?.status).toBe(404);
    expect(result.data.snapshot).toBeNull();
    expect(result.data.error).toBe('This loadout could not be found.');
  });

  it('returns 502 on upstream server failures', async () => {
    vi.mocked(getCachedSnapshot).mockResolvedValueOnce({
      data: undefined,
      error: { message: 'boom' },
      response: new Response(null, { status: 500 }),
    } as unknown as Awaited<ReturnType<typeof getCachedSnapshot>>);

    const result = await loader(makeArgs('snap-err'));
    expect(result.init?.status).toBe(502);
    expect(result.data.snapshot).toBeNull();
    expect(result.data.error).toBe(
      'Unable to load full details for this loadout.',
    );
  });
});

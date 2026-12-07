import { describe, expect, it } from 'vitest';

import { previewBackend, previewSlug } from './ui-preview.mjs';

const slug = 'feat-ot-77-abcdef012345';

function cloudRunService(name, database, ready = true) {
  return {
    metadata: { name },
    spec: {
      template: {
        spec: {
          containers: [
            { env: [{ name: 'FIRESTORE_DATABASE_ID', value: database }] },
          ],
        },
      },
    },
    status: {
      url: `https://${name}-abc-uc.a.run.app`,
      conditions: [{ type: 'Ready', status: ready ? 'True' : 'False' }],
    },
  };
}

describe('previewSlug', () => {
  it('matches the backend hash of the full branch name', () => {
    expect(previewSlug('feat/OT-77-pair')).toBe('feat-ot-77-pair-1554c6d7b963');
  });

  it('keeps long names bounded and distinguishes branches with equivalent prefixes', () => {
    expect(previewSlug('feat/abcdefghijklmnopqrstuvwxyz').length).toBe(40);
    expect(previewSlug('feat/a-b')).not.toBe(previewSlug('feat/a/b'));
  });

  it.each(['feat/../main', '@', '-branch'])(
    'rejects invalid branch %s',
    (branch) => {
      expect(() => previewSlug(branch)).toThrow();
    },
  );
});

describe('previewBackend', () => {
  const baseline = cloudRunService('onetrick-sandbox', 'sandbox');
  const paired = cloudRunService(`onetrick-${slug}`, `sbx-${slug}`);

  it('prefers the matching branch backend', () => {
    expect(previewBackend([baseline, paired], slug)).toEqual({
      name: `onetrick-${slug}`,
      database: `sbx-${slug}`,
      url: `https://onetrick-${slug}-abc-uc.a.run.app`,
    });
  });

  it('uses the baseline when the branch has no backend', () => {
    expect(previewBackend([baseline], slug).database).toBe('sandbox');
  });

  it('fails when the backend is unready or points at the wrong database', () => {
    const name = `onetrick-${slug}`;
    expect(() =>
      previewBackend(
        [baseline, cloudRunService(name, `sbx-${slug}`, false)],
        slug,
      ),
    ).toThrow();
    expect(() =>
      previewBackend([baseline, cloudRunService(name, '(default)')], slug),
    ).toThrow();
    expect(() => previewBackend([], slug)).toThrow();
  });

  it('rejects origins outside the selected Cloud Run service', () => {
    const service = structuredClone(baseline);
    service.status.url =
      'https://onetrick-sandbox-abc-uc.a.run.app.example.com';
    expect(() => previewBackend([service], slug)).toThrow();
  });
});

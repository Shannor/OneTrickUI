import { describe, expect, it } from 'vitest';

import { previewBackend, previewSlug } from './ui-preview.mjs';

const slug = 'feat-ot-77-abcdef012345';

function cloudRunService(name, ready = true) {
  return {
    metadata: { name },
    status: {
      url: `https://${name}-abc-uc.a.run.app`,
      conditions: [{ type: 'Ready', status: ready ? 'True' : 'False' }],
      traffic: [{ revisionName: `${name}-00001`, percent: 100 }],
    },
  };
}

function cloudRunRevision(name, database) {
  return {
    metadata: { name },
    spec: {
      containers: [
        { env: [{ name: 'FIRESTORE_DATABASE_ID', value: database }] },
      ],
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
  const pairedName = `onetrick-${slug}`;
  const pairedDatabase = `sbx-${slug}`;
  const baseline = cloudRunService('onetrick-sandbox');
  const paired = cloudRunService(pairedName);
  const listRevisions = (name) => [
    cloudRunRevision(
      `${name}-00001`,
      name === pairedName ? pairedDatabase : 'sandbox',
    ),
  ];

  it('prefers the matching branch backend', () => {
    expect(previewBackend([baseline, paired], slug, listRevisions)).toEqual({
      name: pairedName,
      database: pairedDatabase,
      url: `https://${pairedName}-abc-uc.a.run.app`,
    });
  });

  it('uses the baseline when the branch has no backend', () => {
    expect(previewBackend([baseline], slug, listRevisions).database).toBe(
      'sandbox',
    );
  });

  it('requires the matching backend when requested by a backend deployment', () => {
    const options = { requirePaired: true };
    expect(() =>
      previewBackend([baseline], slug, listRevisions, options),
    ).toThrow(`Expected matching backend service ${pairedName}`);
    expect(
      previewBackend([baseline, paired], slug, listRevisions, options).database,
    ).toBe(pairedDatabase);
  });

  it('fails when the selected backend is unready or missing', () => {
    expect(() =>
      previewBackend(
        [baseline, cloudRunService(pairedName, false)],
        slug,
        listRevisions,
      ),
    ).toThrow();
    expect(() => previewBackend([], slug, listRevisions)).toThrow();
  });

  it('rejects a split when an older serving revision uses the wrong database', () => {
    const service = structuredClone(paired);
    service.status.traffic[0].percent = 85;
    const olderRevision = `${pairedName}-00000`;
    service.status.traffic.push({ revisionName: olderRevision, percent: 15 });

    expect(() =>
      previewBackend([service], slug, () => [
        ...listRevisions(pairedName),
        cloudRunRevision(olderRevision, '(default)'),
      ]),
    ).toThrow('Every revision serving');
    expect(() => previewBackend([service], slug, listRevisions)).toThrow(
      'Every revision serving',
    );
    expect(
      previewBackend([service], slug, () => [
        ...listRevisions(pairedName),
        cloudRunRevision(olderRevision, pairedDatabase),
      ]).database,
    ).toBe(pairedDatabase);
  });

  it('ignores tagged revisions that receive none of the service URL traffic', () => {
    const service = structuredClone(paired);
    service.status.traffic.push({
      revisionName: 'old-tagged-revision',
      percent: 0,
    });
    expect(previewBackend([service], slug, listRevisions).database).toBe(
      pairedDatabase,
    );
  });

  it('rejects origins outside the selected Cloud Run service', () => {
    const service = structuredClone(baseline);
    service.status.url =
      'https://onetrick-sandbox-abc-uc.a.run.app.example.com';
    expect(() => previewBackend([service], slug, listRevisions)).toThrow();
  });
});

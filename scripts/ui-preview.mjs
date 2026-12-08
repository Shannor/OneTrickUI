import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export function previewSlug(branch) {
  if (branch === '@' || branch.startsWith('-')) {
    throw new Error('Expected a branch name');
  }
  execFileSync('git', ['check-ref-format', `refs/heads/${branch}`]);
  // Match OneTrick's scripts/preview namesForBranch.
  const base =
    branch
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'branch';
  const hash = createHash('sha256').update(branch).digest('hex').slice(0, 12);
  return `${base.slice(0, 27).replace(/-$/, '')}-${hash}`;
}

export function previewBackend(
  services,
  slug,
  listRevisions,
  { requirePaired = false } = {},
) {
  const paired = `onetrick-${slug}`;
  const target = services.find(({ metadata }) => metadata.name === paired);
  if (requirePaired && !target) {
    throw new Error(`Expected matching backend service ${paired}`);
  }
  const service =
    target ??
    services.find(({ metadata }) => metadata.name === 'onetrick-sandbox');
  const name = target ? paired : 'onetrick-sandbox';
  const database = target ? `sbx-${slug}` : 'sandbox';
  const url = URL.canParse(service?.status?.url)
    ? new URL(service.status.url)
    : undefined;
  const ready = service?.status?.conditions?.some(
    ({ type, status }) => type === 'Ready' && status === 'True',
  );
  if (
    !ready ||
    !url ||
    url.href !== `${url.origin}/` ||
    url.protocol !== 'https:' ||
    url.port ||
    !url.hostname.startsWith(`${name}-`) ||
    !url.hostname.endsWith('.run.app')
  ) {
    throw new Error(
      `Expected a ready ${name} Cloud Run service using ${database}`,
    );
  }

  const traffic =
    service.status.traffic?.filter(({ percent }) => percent > 0) ?? [];
  const revisions = listRevisions(name);
  const matchesDatabase = traffic.every(({ revisionName, latestRevision }) => {
    const servingRevision =
      revisionName ??
      (latestRevision ? service.status.latestReadyRevisionName : undefined);
    const revision = revisions.find(
      ({ metadata }) => metadata.name === servingRevision,
    );
    return revision?.spec?.containers?.[0]?.env?.some(
      ({ name, value }) =>
        name === 'FIRESTORE_DATABASE_ID' && value === database,
    );
  });
  if (
    traffic.reduce((total, { percent }) => total + percent, 0) !== 100 ||
    !matchesDatabase
  ) {
    throw new Error(`Every revision serving ${name} must use ${database}`);
  }

  return { name, database, url: url.origin };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [command, branch, ...flags] = process.argv.slice(2);
  const requirePaired =
    command === 'backend' &&
    flags.length === 1 &&
    flags[0] === '--require-paired';
  if (
    !branch ||
    !['name', 'account', 'backend'].includes(command) ||
    (flags.length > 0 && !requirePaired)
  ) {
    throw new Error(
      'Usage: node scripts/ui-preview.mjs <name|account|backend> <branch> [--require-paired]',
    );
  }

  const slug = previewSlug(branch);
  if (command === 'name') {
    console.log(slug);
  } else if (command === 'account') {
    const hash = createHash('sha256').update(branch).digest('hex').slice(0, 24);
    console.log(`otpui-${hash}`);
  } else {
    const services = JSON.parse(readFileSync(0, 'utf8'));
    const listRevisions = (service) =>
      JSON.parse(
        execFileSync(
          'gcloud',
          [
            'run',
            'revisions',
            'list',
            '--service',
            service,
            '--project',
            process.env.PROJECT,
            '--region',
            process.env.REGION,
            '--format=json',
          ],
          { encoding: 'utf8' },
        ),
      );
    console.log(
      JSON.stringify(
        previewBackend(services, slug, listRevisions, { requirePaired }),
      ),
    );
  }
}

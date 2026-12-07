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

export function previewBackend(services, slug) {
  const paired = `onetrick-${slug}`;
  const target = services.find(({ metadata }) => metadata.name === paired);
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
  const containers = service?.spec?.template?.spec?.containers;
  const configuredDatabase = containers?.[0]?.env?.find(
    ({ name }) => name === 'FIRESTORE_DATABASE_ID',
  )?.value;

  if (
    !ready ||
    configuredDatabase !== database ||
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

  return { name, database, url: url.origin };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [command, branch] = process.argv.slice(2);
  if (!branch || !['name', 'backend'].includes(command)) {
    throw new Error(
      'Usage: node scripts/ui-preview.mjs <name|backend> <branch>',
    );
  }

  const slug = previewSlug(branch);
  if (command === 'name') {
    console.log(slug);
  } else {
    const services = JSON.parse(readFileSync(0, 'utf8'));
    console.log(JSON.stringify(previewBackend(services, slug)));
  }
}

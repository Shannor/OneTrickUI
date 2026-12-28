import { execFileSync } from 'node:child_process';
import { createPrivateKey, sign } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

const owner = 'Shannor';
const supportedRepos = ['OneTrick', 'OneTrickUI'];

function git(args) {
  return execFileSync('git', args, { maxBuffer: 32 * 1024 * 1024 });
}

function appJWT(appId, keyReference) {
  const separator = keyReference.indexOf('/');
  const key = execFileSync(
    'op',
    [
      'document',
      'get',
      keyReference.slice(separator + 1),
      '--vault',
      keyReference.slice(0, separator),
    ],
    { stdio: ['ignore', 'pipe', 'ignore'] },
  );
  try {
    const encode = (value) =>
      Buffer.from(JSON.stringify(value)).toString('base64url');
    const now = Math.floor(Date.now() / 1000);
    const header = encode({ alg: 'RS256', typ: 'JWT' });
    const payload = encode({ iss: appId, iat: now - 60, exp: now + 540 });
    const unsigned = `${header}.${payload}`;
    const signature = sign(
      'RSA-SHA256',
      Buffer.from(unsigned),
      createPrivateKey(key),
    );
    return `${unsigned}.${signature.toString('base64url')}`;
  } finally {
    key.fill(0);
  }
}

async function github(
  path,
  token,
  body,
  { allowMissing = false, timeoutMs = 60_000 } = {},
) {
  const response = await fetch(`https://api.github.com${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: {
      authorization: `Bearer ${token}`,
      accept: 'application/vnd.github+json',
      'content-type': 'application/json',
      'x-github-api-version': '2022-11-28',
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    redirect: 'error',
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (allowMissing && response.status === 404) return null;
  if (!response.ok) throw new Error(`${path} returned HTTP ${response.status}`);
  return response.json();
}

function stagedChanges() {
  const additions = [];
  const deletions = [];
  const raw = git([
    'diff',
    '--cached',
    '--raw',
    '--no-abbrev',
    '--no-renames',
    '-z',
    'HEAD',
  ]);
  const parts = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true })
    .decode(raw)
    .split('\0');

  for (let index = 0; index < parts.length - 1; index += 2) {
    const [oldMode, newMode, , newBlob, status] = parts[index]
      .slice(1)
      .split(' ');
    const path = parts[index + 1];
    if (
      !['A', 'D', 'M'].includes(status) ||
      !['000000', '100644', '100755'].includes(oldMode) ||
      ![oldMode, '100644', '000000'].includes(newMode) ||
      (status === 'M' && oldMode !== newMode)
    ) {
      throw new Error(
        `The GitHub commit API cannot safely represent the staged mode change or file type for ${path}.`,
      );
    }
    if (path.startsWith('.github/workflows/')) {
      throw new Error(
        `The ticket App lacks Workflows write permission for ${path}.`,
      );
    }
    if (status === 'D') {
      deletions.push({ path });
    } else {
      additions.push({
        path,
        contents: git(['cat-file', 'blob', newBlob]).toString('base64'),
      });
    }
  }
  return { additions, deletions };
}

export function parsePublishArguments(args) {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: { draft: { type: 'boolean', default: false } },
  });
  const [repo, headline, title, bodyFile] = positionals;
  if (
    positionals.length !== 4 ||
    !supportedRepos.includes(repo) ||
    !headline ||
    !title ||
    !bodyFile
  ) {
    throw new Error(
      'Usage: node publish-ticket-pr.mjs <OneTrick|OneTrickUI> <commit headline> <PR title> <PR body file> [--draft]',
    );
  }
  return { repo, headline, title, bodyFile, draft: values.draft };
}

export async function waitForPRHead({
  pr,
  expectedAuthor,
  expectedSha,
  expectedBase = 'main',
  fetchPR,
  maxAttempts = 8,
  delayMs = 750,
  timeoutMs = maxAttempts * delayMs,
  now = () => Date.now(),
  sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
}) {
  const deadline = now() + timeoutMs;
  let current = pr;
  for (let attempt = 0; attempt <= maxAttempts; attempt += 1) {
    if (current.user?.login !== expectedAuthor) {
      throw new Error(
        `PR #${current.number} has an unexpected author (${current.user?.login ?? 'unknown'}).`,
      );
    }
    if (current.state !== 'open') {
      throw new Error(
        `PR #${current.number} is no longer open (state: ${current.state ?? 'unknown'}).`,
      );
    }
    if (current.base?.ref !== expectedBase) {
      throw new Error(
        `PR #${current.number} targets unexpected base branch (${current.base?.ref ?? 'unknown'}), expected ${expectedBase}.`,
      );
    }
    if (current.head?.sha === expectedSha) {
      return current;
    }
    const remainingMs = deadline - now();
    if (attempt === maxAttempts || remainingMs <= 0) {
      throw new Error(
        `PR #${current.number} head commit is ${current.head?.sha ?? 'unknown'}, expected ${expectedSha}.`,
      );
    }
    await sleep(Math.min(delayMs, remainingMs));
    const requestTimeoutMs = deadline - now();
    if (requestTimeoutMs <= 0) {
      throw new Error(
        `PR #${current.number} head commit is ${current.head?.sha ?? 'unknown'}, expected ${expectedSha}.`,
      );
    }
    current = await fetchPR(current.number, requestTimeoutMs);
  }
}

async function publish() {
  const { repo, headline, title, bodyFile, draft } = parsePublishArguments(
    process.argv.slice(2),
  );
  const appId = process.env.ONETRICK_APP_ID ?? '';
  const installationId = process.env.ONETRICK_APP_INSTALLATION_ID ?? '';
  const keyReference = process.env.ONETRICK_APP_KEY_DOCUMENT ?? '';
  if (
    !/^\d+$/.test(appId) ||
    !/^\d+$/.test(installationId) ||
    !/^[^/]+\/[^/]+$/.test(keyReference) ||
    !process.env.OP_SERVICE_ACCOUNT_TOKEN
  ) {
    throw new Error(
      'Configure ONETRICK_APP_ID, ONETRICK_APP_INSTALLATION_ID, ONETRICK_APP_KEY_DOCUMENT (vault/document), and OP_SERVICE_ACCOUNT_TOKEN.',
    );
  }
  const body = readFileSync(bodyFile, 'utf8');
  const branch = git(['branch', '--show-current']).toString().trim();
  const ticket =
    /^(?:feat|fix|refactor|perf|chore|docs)\/ot-(\d+)(?:-[a-z0-9-]+)?$/.exec(
      branch,
    );
  if (
    !ticket ||
    !title.startsWith(`[OT-${ticket[1]}]: `) ||
    !headline.includes(`OT-${ticket[1]}`)
  ) {
    throw new Error(
      'Use a ticket branch and include its matching OT ID in the commit headline and PR title.',
    );
  }

  const fileChanges = stagedChanges();
  if (!fileChanges.additions.length && !fileChanges.deletions.length) {
    throw new Error('Stage the reviewed changes before publishing.');
  }
  const head = git(['rev-parse', 'HEAD']).toString().trim();
  const tree = git(['write-tree']).toString().trim();
  const jwt = appJWT(appId, keyReference);
  const app = await github('/app', jwt);
  if (String(app.id) !== appId || app.owner?.login !== owner)
    throw new Error('Unexpected GitHub App identity.');
  const { token } = await github(
    `/app/installations/${installationId}/access_tokens`,
    jwt,
    {
      repositories: [repo],
      permissions: { contents: 'write', pull_requests: 'write' },
    },
  );
  const path = `/repos/${owner}/${repo}`;
  const remoteRef = await github(
    `${path}/git/ref/heads/${branch}`,
    token,
    undefined,
    { allowMissing: true },
  );
  let commit;
  if (remoteRef && remoteRef.object.sha !== head) {
    commit = await github(`${path}/git/commits/${remoteRef.object.sha}`, token);
    if (
      commit.tree.sha !== tree ||
      commit.parents.length !== 1 ||
      commit.parents[0].sha !== head ||
      commit.message !== headline ||
      !commit.verification?.verified
    ) {
      throw new Error(
        'The remote branch has advanced. Inspect its commit before publishing.',
      );
    }
  } else {
    if (!remoteRef) {
      await github(`${path}/git/refs`, token, {
        ref: `refs/heads/${branch}`,
        sha: head,
      });
    }
    const result = await github('/graphql', token, {
      query: `mutation Publish($input: CreateCommitOnBranchInput!) {
        createCommitOnBranch(input: $input) { commit { oid } }
      }`,
      variables: {
        input: {
          branch: {
            repositoryNameWithOwner: `${owner}/${repo}`,
            branchName: branch,
          },
          expectedHeadOid: head,
          message: { headline },
          fileChanges,
        },
      },
    });
    const oid = result.data?.createCommitOnBranch?.commit?.oid;
    if (!oid || result.errors?.length) {
      throw new Error(
        result.errors?.map(({ message }) => message).join(' | ') ||
          'GitHub did not return a commit.',
      );
    }
    commit = await github(`${path}/git/commits/${oid}`, token);
    if (commit.tree.sha !== tree || !commit.verification?.verified) {
      throw new Error(
        `GitHub commit ${oid} did not match the staged tree or failed signature verification. No PR opened.`,
      );
    }
  }
  console.log(`Verified commit: ${commit.html_url}`);

  const query = new URLSearchParams({
    state: 'open',
    head: `${owner}:${branch}`,
    base: 'main',
  });
  const openPRs = await github(`${path}/pulls?${query}`, token);
  const pr = await waitForPRHead({
    pr:
      openPRs[0] ??
      (await github(`${path}/pulls`, token, {
        title,
        body,
        head: branch,
        base: 'main',
        draft,
      })),
    expectedAuthor: `${app.slug}[bot]`,
    expectedSha: commit.sha,
    expectedBase: 'main',
    fetchPR: (number, requestTimeoutMs) =>
      github(`${path}/pulls/${number}`, token, undefined, {
        timeoutMs: requestTimeoutMs,
      }),
  });
  console.log(`PR: ${pr.html_url}`);
}

if (
  process.argv[1] &&
  pathToFileURL(process.argv[1]).href === import.meta.url
) {
  publish().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}

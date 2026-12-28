import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { test } from 'vitest';

import { parsePublishArguments, waitForPRHead } from './publish-ticket-pr.mjs';

const publisher = resolve('scripts/publish-ticket-pr.mjs');

function withRepo(t) {
  const repo = mkdtempSync(join(tmpdir(), 'publish-ticket-pr-'));
  t.onTestFinished(() => rmSync(repo, { recursive: true, force: true }));
  const git = (...args) =>
    execFileSync('git', args, { cwd: repo, stdio: 'ignore' });
  git('init', '-q', '-b', 'chore/ot-87-test');
  git(
    '-c',
    'user.name=Test',
    '-c',
    'user.email=test@example.invalid',
    '-c',
    'commit.gpgsign=false',
    '-c',
    'core.hooksPath=/dev/null',
    'commit',
    '-q',
    '--allow-empty',
    '-m',
    'Initial commit',
  );
  const body = join(repo, '.git', 'pr-body');
  writeFileSync(body, 'Test body');
  return {
    repo,
    git,
    run: (env) =>
      spawnSync(
        process.execPath,
        [
          publisher,
          'OneTrickUI',
          'Test publish (OT-87)',
          '[OT-87]: Test publish',
          body,
        ],
        { cwd: repo, encoding: 'utf8', env: { ...process.env, ...env } },
      ),
  };
}

const fakeConfig = {
  OP_SERVICE_ACCOUNT_TOKEN: 'test-placeholder',
  ONETRICK_APP_ID: '1',
  ONETRICK_APP_INSTALLATION_ID: '2',
  ONETRICK_APP_KEY_DOCUMENT: 'vault/document',
};

test('requires dedicated App configuration', (t) => {
  const { run } = withRepo(t);
  const result = run({ ...fakeConfig, OP_SERVICE_ACCOUNT_TOKEN: '' });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Configure ONETRICK_APP_ID/);
});

test('requires staged changes before retrieving the key', (t) => {
  const { run, repo } = withRepo(t);
  writeFileSync(join(repo, 'unstaged.txt'), 'unstaged');
  const result = run(fakeConfig);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Stage the reviewed changes/);
});

test('rejects staged symlinks before retrieving the key', (t) => {
  const { git, run, repo } = withRepo(t);
  symlinkSync('target.txt', join(repo, 'link.txt'));
  git('add', 'link.txt');
  const result = run(fakeConfig);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /cannot safely represent.*link\.txt/);
});

test.each(['OneTrick', 'OneTrickUI'])(
  'opens %s PRs ready for review by default',
  (repo) => {
    const args = [
      repo,
      'Test publish (OT-88)',
      '[OT-88]: Test publish',
      'pr-body.md',
    ];
    assert.equal(parsePublishArguments(args).draft, false);
  },
);

test('opens a draft only when requested', () => {
  const args = [
    'OneTrickUI',
    'Test publish (OT-88)',
    '[OT-88]: Test publish',
    'pr-body.md',
  ];
  assert.equal(parsePublishArguments([...args, '--draft']).draft, true);
  assert.throws(
    () => parsePublishArguments([...args, '--drfat']),
    /Unknown option/,
  );
});

function makePR(overrides = {}) {
  return {
    number: 165,
    state: 'open',
    user: { login: '1-trick-ticket-bot[bot]' },
    base: { ref: 'main' },
    head: { sha: 'old-sha' },
    ...overrides,
  };
}

test('returns immediately when PR author, state, base, and head SHA already match', async () => {
  let fetches = 0;
  const pr = makePR({ head: { sha: 'new-sha' } });
  const result = await waitForPRHead({
    pr,
    expectedAuthor: '1-trick-ticket-bot[bot]',
    expectedSha: 'new-sha',
    fetchPR: async () => {
      fetches += 1;
      return pr;
    },
    sleep: async () => {},
  });
  assert.equal(result, pr);
  assert.equal(fetches, 0);
});

test('polls until an existing PR head SHA catches up after commit creation', async () => {
  const responses = [makePR(), makePR({ head: { sha: 'new-sha' } })];
  let fetches = 0;
  const delays = [];
  const timeouts = [];
  let clock = 1000;
  const result = await waitForPRHead({
    pr: makePR(),
    expectedAuthor: '1-trick-ticket-bot[bot]',
    expectedSha: 'new-sha',
    maxAttempts: 4,
    delayMs: 250,
    timeoutMs: 1000,
    now: () => clock,
    fetchPR: async (number, requestTimeoutMs) => {
      assert.equal(number, 165);
      timeouts.push(requestTimeoutMs);
      clock += 100;
      const next = responses[fetches];
      fetches += 1;
      return next;
    },
    sleep: async (ms) => {
      delays.push(ms);
      clock += ms;
    },
  });
  assert.equal(result.head.sha, 'new-sha');
  assert.equal(fetches, 2);
  assert.deepEqual(delays, [250, 250]);
  assert.deepEqual(timeouts, [750, 400]);
});

test('fails immediately without retrying on unexpected PR author', async () => {
  let fetches = 0;
  await assert.rejects(
    () =>
      waitForPRHead({
        pr: makePR({ user: { login: 'someone-else' } }),
        expectedAuthor: '1-trick-ticket-bot[bot]',
        expectedSha: 'new-sha',
        fetchPR: async () => {
          fetches += 1;
          return null;
        },
        sleep: async () => {},
      }),
    /unexpected author \(someone-else\)/,
  );
  assert.equal(fetches, 0);
});

test('fails if PR closes or retargets away from main during polling', async () => {
  await assert.rejects(
    () =>
      waitForPRHead({
        pr: makePR(),
        expectedAuthor: '1-trick-ticket-bot[bot]',
        expectedSha: 'new-sha',
        fetchPR: async () =>
          makePR({ state: 'closed', head: { sha: 'new-sha' } }),
        sleep: async () => {},
      }),
    /no longer open \(state: closed\)/,
  );

  await assert.rejects(
    () =>
      waitForPRHead({
        pr: makePR(),
        expectedAuthor: '1-trick-ticket-bot[bot]',
        expectedSha: 'new-sha',
        fetchPR: async () =>
          makePR({ base: { ref: 'develop' }, head: { sha: 'new-sha' } }),
        sleep: async () => {},
      }),
    /unexpected base branch \(develop\), expected main/,
  );
});

test('stops early without sleeping up to the deadline when no request budget remains', async () => {
  let clock = 0;
  let fetches = 0;
  const delays = [];
  await assert.rejects(
    () =>
      waitForPRHead({
        pr: makePR(),
        expectedAuthor: '1-trick-ticket-bot[bot]',
        expectedSha: 'new-sha',
        maxAttempts: 5,
        delayMs: 200,
        timeoutMs: 350,
        now: () => clock,
        fetchPR: async () => {
          fetches += 1;
          clock += 100;
          return makePR();
        },
        sleep: async (ms) => {
          delays.push(ms);
          clock += ms;
        },
      }),
    /PR #165 head commit is old-sha, expected new-sha/,
  );
  assert.equal(fetches, 1);
  assert.deepEqual(delays, [200]);
});

test('default schedule reserves request time so all eight polls can run', async () => {
  let clock = 0;
  let fetches = 0;
  const delays = [];
  const timeouts = [];
  const result = await waitForPRHead({
    pr: makePR(),
    expectedAuthor: '1-trick-ticket-bot[bot]',
    expectedSha: 'new-sha',
    now: () => clock,
    fetchPR: async (_number, requestTimeoutMs) => {
      timeouts.push(requestTimeoutMs);
      fetches += 1;
      clock += 250;
      return fetches === 8 ? makePR({ head: { sha: 'new-sha' } }) : makePR();
    },
    sleep: async (ms) => {
      delays.push(ms);
      clock += ms;
    },
  });
  assert.equal(result.head.sha, 'new-sha');
  assert.equal(fetches, 8);
  assert.equal(delays.length, 8);
  assert.ok(timeouts.every((ms) => ms > 0));
});

test('fails with observed and expected SHAs after exhausting retries', async () => {
  let fetches = 0;
  const stale = makePR();
  await assert.rejects(
    () =>
      waitForPRHead({
        pr: stale,
        expectedAuthor: '1-trick-ticket-bot[bot]',
        expectedSha: 'new-sha',
        maxAttempts: 2,
        delayMs: 10,
        fetchPR: async () => {
          fetches += 1;
          return stale;
        },
        sleep: async () => {},
      }),
    /PR #165 head commit is old-sha, expected new-sha/,
  );
  assert.equal(fetches, 2);
});

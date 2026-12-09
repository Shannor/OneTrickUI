import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { test } from 'vitest';

import { parsePublishArguments } from './publish-ticket-pr.mjs';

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

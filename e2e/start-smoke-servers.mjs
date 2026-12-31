import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

import { createFixtureApiServer } from './fixture-api-server.mjs';

const uiPort = Number(process.env.E2E_UI_PORT || 4100);
const apiPort = Number(process.env.E2E_API_PORT || 4101);
const serverBuildPath = path.resolve(process.cwd(), 'build/server/index.js');

if (!fs.existsSync(serverBuildPath)) {
  console.error(
    'Missing build/server/index.js. Run `npm run build` before `npm run test:e2e`.',
  );
  process.exit(1);
}

const apiServer = createFixtureApiServer();
await new Promise((resolve, reject) => {
  apiServer.once('error', reject);
  apiServer.listen(apiPort, '127.0.0.1', resolve);
});

const uiChild = spawn(process.execPath, ['./server.js'], {
  cwd: process.cwd(),
  stdio: 'inherit',
  env: {
    ...process.env,
    NODE_ENV: 'production',
    ENABLE_LOADOUT_FILTERS: 'true',
    ENABLE_MERGED_BUILD_REVIEW: 'true',
    HOST: '127.0.0.1',
    PORT: String(uiPort),
    API_URL: `http://127.0.0.1:${apiPort}`,
  },
});

let shuttingDown = false;

function closeApiAndExit(exitCode) {
  apiServer.close(() => {
    process.exit(exitCode);
  });
  apiServer.closeAllConnections?.();
}

function shutdown(exitCode = 0) {
  shuttingDown = true;
  if (!uiChild.killed) {
    uiChild.kill('SIGTERM');
  }
  closeApiAndExit(exitCode);
}

process.once('SIGINT', () => shutdown(0));
process.once('SIGTERM', () => shutdown(0));
uiChild.once('exit', (code) => {
  closeApiAndExit(code ?? (shuttingDown ? 0 : 1));
});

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
    HOST: '127.0.0.1',
    PORT: String(uiPort),
    API_URL: `http://127.0.0.1:${apiPort}`,
  },
});

function shutdown(exitCode = 0) {
  if (!uiChild.killed) {
    uiChild.kill('SIGTERM');
  }
  apiServer.close(() => {
    process.exit(exitCode);
  });
}

process.once('SIGINT', () => shutdown(0));
process.once('SIGTERM', () => shutdown(0));
uiChild.once('exit', (code) => {
  apiServer.close(() => {
    process.exit(code ?? 0);
  });
});

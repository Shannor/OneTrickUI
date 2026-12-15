import fs from 'node:fs';
import { builtinModules } from 'node:module';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';

const mockRequestHandler = vi.fn((_req, res) => {
  res.status(200).send('react-router');
});

vi.mock('@react-router/express', () => ({
  createRequestHandler: vi.fn(() => mockRequestHandler),
}));

const NODE_BUILTINS = new Set([
  ...builtinModules,
  ...builtinModules.map((mod) => `node:${mod}`),
]);

function extractExternalPackages(source: string): string[] {
  const packages = new Set<string>();
  const staticImportRe =
    /(?:^|\n)import\s+(?:[^'"]*?\s+from\s+)?['"]([^'"]+)['"]/g;
  const dynamicImportRe = /import\(\s*['"]([^'"]+)['"]\s*\)/g;

  for (const regex of [staticImportRe, dynamicImportRe]) {
    for (const match of source.matchAll(regex)) {
      const specifier = match[1];
      if (
        !specifier ||
        specifier.startsWith('.') ||
        specifier.startsWith('/') ||
        NODE_BUILTINS.has(specifier)
      ) {
        continue;
      }
      const pkgName = specifier.startsWith('@')
        ? specifier.split('/').slice(0, 2).join('/')
        : specifier.split('/')[0];
      packages.add(pkgName);
    }
  }

  return [...packages].sort();
}

function collectServerBundleFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectServerBundleFiles(fullPath));
    } else if (entry.isFile() && /\.(?:m?js|cjs)$/.test(entry.name)) {
      results.push(fullPath);
    }
  }
  return results.sort();
}

function findNonProductionPackages(
  files: Array<{ label: string; source: string }>,
  lockfilePackages: Record<string, { dev?: boolean }>,
): string[] {
  const missingOrDevPackages: string[] = [];
  for (const { label, source } of files) {
    for (const pkg of extractExternalPackages(source)) {
      const lockEntry = lockfilePackages[`node_modules/${pkg}`];
      if (!lockEntry || lockEntry.dev) {
        missingOrDevPackages.push(`${label} -> ${pkg}`);
      }
    }
  }
  return missingOrDevPackages;
}

describe('createServerApp', () => {
  it('serves GET /healthz with 200 ok before invoking React Router', async () => {
    const { createServerApp } = await import('./server.js');
    const app = createServerApp({} as never, 'production');

    const server = await new Promise<ReturnType<typeof app.listen>>(
      (resolve) => {
        const instance = app.listen(0, '127.0.0.1', () => resolve(instance));
      },
    );

    try {
      const { port } = server.address() as AddressInfo;
      const response = await fetch(`http://127.0.0.1:${port}/healthz`);
      const text = await response.text();

      expect(response.status).toBe(200);
      expect(response.headers.get('content-type')).toContain('text/plain');
      expect(text).toBe('ok');
      expect(mockRequestHandler).not.toHaveBeenCalled();
    } finally {
      await new Promise<void>((resolve, reject) => {
        server.close((err?: Error) => (err ? reject(err) : resolve()));
      });
    }
  });

  it('redirects malformed &amp; pagination spider-trap URLs with 301 before invoking React Router', async () => {
    mockRequestHandler.mockClear();
    const { createServerApp } = await import('./server.js');
    const app = createServerApp({} as never, 'production');

    const server = await new Promise<ReturnType<typeof app.listen>>(
      (resolve) => {
        const instance = app.listen(0, '127.0.0.1', () => resolve(instance));
      },
    );

    try {
      const { port } = server.address() as AddressInfo;
      const response = await fetch(
        `http://127.0.0.1:${port}/profile/u1/c/c1/loadouts?minimum=1&amp;amp%3Bpage=2&amp;page=2`,
        { redirect: 'manual' },
      );

      expect(response.status).toBe(301);
      expect(response.headers.get('location')).toBe(
        '/profile/u1/c/c1/loadouts?minimum=1&page=2',
      );
      expect(response.headers.get('cache-control')).toBe(
        'public, max-age=3600, s-maxage=86400',
      );
      expect(mockRequestHandler).not.toHaveBeenCalled();
    } finally {
      await new Promise<void>((resolve, reject) => {
        server.close((err?: Error) => (err ? reject(err) : resolve()));
      });
    }
  });

  it('flags devDependencies and undeclared packages while allowing builtins and production dependencies', () => {
    const lockfilePackages: Record<string, { dev?: boolean }> = {
      'node_modules/express': {},
      'node_modules/@react-router/express': {},
      'node_modules/vitest': { dev: true },
    };

    const source = [
      "import fs from 'node:fs';",
      "import path from 'path';",
      "import express from 'express';",
      "import { createRequestHandler } from '@react-router/express';",
      "import { helper } from './local.js';",
      "import { vi } from 'vitest';",
      "const extra = await import('undeclared-pkg/subpath');",
    ].join('\n');

    expect(
      findNonProductionPackages(
        [{ label: 'build/server/index.js', source }],
        lockfilePackages,
      ),
    ).toEqual([
      'build/server/index.js -> undeclared-pkg',
      'build/server/index.js -> vitest',
    ]);
  });

  it('only imports non-dev root production packages in server.js and built server bundle', () => {
    const lockfilePath = path.join(process.cwd(), 'package-lock.json');
    const lockfile = JSON.parse(fs.readFileSync(lockfilePath, 'utf8')) as {
      packages: Record<string, { dev?: boolean }>;
    };

    const filesToCheck = [path.join(process.cwd(), 'server.js')];
    const serverBuildDir = path.join(process.cwd(), 'build', 'server');
    const serverBuildPath = path.join(serverBuildDir, 'index.js');
    const requireServerBuild =
      process.env.REQUIRE_SERVER_BUILD_AUDIT === 'true';

    if (requireServerBuild) {
      expect(
        fs.existsSync(serverBuildPath),
        'Expected build/server/index.js to exist when REQUIRE_SERVER_BUILD_AUDIT=true. Run `npm run build` first.',
      ).toBe(true);
    }

    if (fs.existsSync(serverBuildPath)) {
      filesToCheck.push(...collectServerBundleFiles(serverBuildDir));
    }

    const sources = filesToCheck.map((filePath) => ({
      label: path.relative(process.cwd(), filePath),
      source: fs.readFileSync(filePath, 'utf8'),
    }));

    expect(findNonProductionPackages(sources, lockfile.packages)).toEqual([]);
  });
});

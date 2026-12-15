import fs from 'node:fs';
import { builtinModules } from 'node:module';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import ts from 'typescript';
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

interface LockfilePackage {
  dev?: boolean;
  dependencies?: Record<string, string>;
}

function toPackageName(specifier: string): string | null {
  if (
    !specifier ||
    specifier.startsWith('.') ||
    specifier.startsWith('/') ||
    NODE_BUILTINS.has(specifier)
  ) {
    return null;
  }
  return specifier.startsWith('@')
    ? specifier.split('/').slice(0, 2).join('/')
    : specifier.split('/')[0];
}

function extractExternalPackages(
  source: string,
  fileName = 'bundle.js',
): string[] {
  const packages = new Set<string>();
  const sourceFile = ts.createSourceFile(
    fileName,
    source,
    ts.ScriptTarget.Latest,
    false,
    ts.ScriptKind.JS,
  );

  function addSpecifier(specifier: string) {
    const pkgName = toPackageName(specifier);
    if (pkgName) {
      packages.add(pkgName);
    }
  }

  function visit(node: ts.Node) {
    if (
      (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) &&
      node.moduleSpecifier &&
      ts.isStringLiteral(node.moduleSpecifier)
    ) {
      addSpecifier(node.moduleSpecifier.text);
    } else if (
      ts.isCallExpression(node) &&
      node.expression.kind === ts.SyntaxKind.ImportKeyword &&
      node.arguments.length === 1
    ) {
      const [arg] = node.arguments;
      if (ts.isStringLiteral(arg) || ts.isNoSubstitutionTemplateLiteral(arg)) {
        addSpecifier(arg.text);
      }
    }
    ts.forEachChild(node, visit);
  }

  visit(sourceFile);
  return [...packages].sort();
}

function extractSsrNoExternalPackages(viteConfigSource: string): string[] {
  const packages = new Set<string>();
  const sourceFile = ts.createSourceFile(
    'vite.config.ts',
    viteConfigSource,
    ts.ScriptTarget.Latest,
    false,
    ts.ScriptKind.TS,
  );

  function visit(node: ts.Node) {
    if (
      ts.isPropertyAssignment(node) &&
      ts.isIdentifier(node.name) &&
      node.name.text === 'noExternal' &&
      ts.isArrayLiteralExpression(node.initializer)
    ) {
      for (const element of node.initializer.elements) {
        if (ts.isStringLiteral(element)) {
          packages.add(element.text);
        }
      }
    }
    ts.forEachChild(node, visit);
  }

  visit(sourceFile);
  return [...packages].sort();
}

function resolveAllowedBundlePackages(
  rootDependencies: Record<string, string>,
  lockfilePackages: Record<string, LockfilePackage>,
  ssrNoExternal: string[] = [],
): Set<string> {
  const allowed = new Set<string>();
  for (const pkg of Object.keys(rootDependencies)) {
    const lockEntry = lockfilePackages[`node_modules/${pkg}`];
    if (lockEntry && !lockEntry.dev) {
      allowed.add(pkg);
    }
  }

  // Vite's ssr.noExternal bundles listed dependencies directly into build/server,
  // lifting their own direct production dependencies into top-level imports.
  for (const bundledPkg of ssrNoExternal) {
    const bundledEntry = lockfilePackages[`node_modules/${bundledPkg}`];
    if (!bundledEntry || bundledEntry.dev) {
      continue;
    }
    for (const transitivePkg of Object.keys(bundledEntry.dependencies ?? {})) {
      const lockEntry = lockfilePackages[`node_modules/${transitivePkg}`];
      if (lockEntry && !lockEntry.dev) {
        allowed.add(transitivePkg);
      }
    }
  }

  return allowed;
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
  files: Array<{ label: string; source: string; allowedPackages: Set<string> }>,
): string[] {
  const missingOrDevPackages: string[] = [];
  for (const { label, source, allowedPackages } of files) {
    for (const pkg of extractExternalPackages(source, label)) {
      if (!allowedPackages.has(pkg)) {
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

  it('flags devDependencies, undeclared hoisted transitives, and ESM re-exports while allowing declared and ssr.noExternal production dependencies', () => {
    const rootDependencies = {
      express: '^5.2.1',
      '@react-router/express': '^8.5.1',
      recharts: '^2.15.4',
    };
    const lockfilePackages: Record<string, LockfilePackage> = {
      'node_modules/express': { dependencies: { cookie: '^1.0.0' } },
      'node_modules/cookie': {},
      'node_modules/@react-router/express': {},
      'node_modules/recharts': {
        dependencies: { 'recharts-scale': '^0.4.5' },
      },
      'node_modules/recharts-scale': {},
      'node_modules/vitest': { dev: true },
    };

    const directAllowed = resolveAllowedBundlePackages(
      rootDependencies,
      lockfilePackages,
    );
    const bundledAllowed = resolveAllowedBundlePackages(
      rootDependencies,
      lockfilePackages,
      ['recharts'],
    );

    const serverSource = [
      "import express from 'express';",
      "import { parse } from 'cookie';",
      "import { getNiceTickValues } from 'recharts-scale';",
    ].join('\n');

    const bundleSource = [
      "import fs from 'node:fs';",
      "import path from 'path';",
      "import express from 'express';",
      "import { createRequestHandler } from '@react-router/express';",
      "import { getNiceTickValues } from 'recharts-scale';",
      "import { helper } from './local.js';",
      "import { parse } from 'cookie';",
      "export { vi } from 'vitest';",
      "export * from 'undeclared-reexport';",
      "const extra = await import('undeclared-pkg/subpath');",
    ].join('\n');

    expect(
      findNonProductionPackages([
        {
          label: 'server.js',
          source: serverSource,
          allowedPackages: directAllowed,
        },
        {
          label: 'build/server/index.js',
          source: bundleSource,
          allowedPackages: bundledAllowed,
        },
      ]),
    ).toEqual([
      'server.js -> cookie',
      'server.js -> recharts-scale',
      'build/server/index.js -> cookie',
      'build/server/index.js -> undeclared-pkg',
      'build/server/index.js -> undeclared-reexport',
      'build/server/index.js -> vitest',
    ]);
  });

  it('only imports declared production packages in server.js and built server bundle', () => {
    const packageJson = JSON.parse(
      fs.readFileSync(path.join(process.cwd(), 'package.json'), 'utf8'),
    ) as { dependencies?: Record<string, string> };
    const lockfile = JSON.parse(
      fs.readFileSync(path.join(process.cwd(), 'package-lock.json'), 'utf8'),
    ) as { packages: Record<string, LockfilePackage> };
    const viteConfigSource = fs.readFileSync(
      path.join(process.cwd(), 'vite.config.ts'),
      'utf8',
    );

    const rootDependencies = packageJson.dependencies ?? {};
    const directAllowed = resolveAllowedBundlePackages(
      rootDependencies,
      lockfile.packages,
    );
    const bundledAllowed = resolveAllowedBundlePackages(
      rootDependencies,
      lockfile.packages,
      extractSsrNoExternalPackages(viteConfigSource),
    );

    const filesToAudit: Array<{
      label: string;
      source: string;
      allowedPackages: Set<string>;
    }> = [
      {
        label: 'server.js',
        source: fs.readFileSync(path.join(process.cwd(), 'server.js'), 'utf8'),
        allowedPackages: directAllowed,
      },
    ];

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
      for (const filePath of collectServerBundleFiles(serverBuildDir)) {
        filesToAudit.push({
          label: path.relative(process.cwd(), filePath),
          source: fs.readFileSync(filePath, 'utf8'),
          allowedPackages: bundledAllowed,
        });
      }
    }

    expect(findNonProductionPackages(filesToAudit)).toEqual([]);
  });
});

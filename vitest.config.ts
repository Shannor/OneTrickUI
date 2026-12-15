import tsconfigPaths from 'vite-tsconfig-paths';
import { configDefaults, defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [tsconfigPaths()],
  test: {
    environment: 'jsdom',
    // Let jsdom supply Web Storage instead of inheriting Node's globals.
    execArgv: ['--no-webstorage'],
    globals: true,
    setupFiles: ['./vitest.setup.ts'],
    exclude: [...configDefaults.exclude, '.worktrees/**', 'e2e/**'],
  },
});

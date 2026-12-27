import reactHooks from 'eslint-plugin-react-hooks';
import reactYouMightNotNeedAnEffect from 'eslint-plugin-react-you-might-not-need-an-effect';
import { defineConfig, globalIgnores } from 'eslint/config';
import tseslint from 'typescript-eslint';

export default defineConfig([
  globalIgnores([
    'build/**',
    '.react-router/**',
    '.worktrees/**',
    'coverage/**',
    'playwright-report/**',
    'test-results/**',
    'public/**',
    'app/api/**',
  ]),
  {
    files: ['**/*.{ts,tsx}'],
    languageOptions: {
      parser: tseslint.parser,
      parserOptions: {
        ecmaFeatures: {
          jsx: true,
        },
      },
    },
    rules: {
      'no-nested-ternary': 'error',
    },
  },
  reactHooks.configs.flat.recommended,
  {
    ...reactYouMightNotNeedAnEffect.configs.recommended,
    rules: Object.fromEntries(
      Object.entries(
        reactYouMightNotNeedAnEffect.configs.recommended.rules ?? {},
      ).map(([name, value]) => {
        if (value === 'warn') return [name, 'error'];
        if (Array.isArray(value) && value[0] === 'warn') {
          return [name, ['error', ...value.slice(1)]];
        }
        return [name, value];
      }),
    ),
  },
  {
    files: ['app/.server/**', 'app/actions/**', '**/*.server.ts'],
    rules: {
      'react-hooks/rules-of-hooks': 'off',
    },
  },
  {
    files: ['app/**/*.test.{ts,tsx}', 'app/test/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: 'TSAsExpression[typeAnnotation.type="TSAnyKeyword"]',
          message:
            'Do not use `as any` in tests. Use strictly typed OpenAPI fixture builders and router helpers from `~/test/*`.',
        },
        {
          selector: 'TSAsExpression[typeAnnotation.type="TSNeverKeyword"]',
          message:
            'Do not use `as never` in tests. Use `makeLoaderArgs`, `makeActionArgs`, `makeRouteArgs`, `apiOk`, and `apiError` from `~/test/*`.',
        },
      ],
    },
  },
]);

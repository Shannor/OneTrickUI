import { afterEach, expect, it, vi } from 'vitest';

import { isLoadoutFiltersEnabled } from './loadout-filters';

afterEach(() => vi.unstubAllEnvs());

it.each([
  [undefined, true],
  ['', true],
  ['true', true],
  ['1', true],
  ['false', false],
] as const)(
  'enables Loadouts filtering by default and disables only when ENABLE_LOADOUT_FILTERS=%s is false',
  (value, enabled) => {
    vi.stubEnv('ENABLE_LOADOUT_FILTERS', value);
    expect(isLoadoutFiltersEnabled()).toBe(enabled);
  },
);

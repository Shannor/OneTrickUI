import { afterEach, expect, it, vi } from 'vitest';

import { isLoadoutFiltersEnabled } from './loadout-filters';

afterEach(() => vi.unstubAllEnvs());

it.each([
  [undefined, false],
  ['false', false],
  ['1', false],
  ['true', true],
] as const)(
  'enables Loadouts filtering with ENABLE_LOADOUT_FILTERS=%s only when explicitly true',
  (value, enabled) => {
    vi.stubEnv('ENABLE_LOADOUT_FILTERS', value);
    expect(isLoadoutFiltersEnabled()).toBe(enabled);
  },
);

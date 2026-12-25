export function isLoadoutFiltersEnabled(): boolean {
  return process.env.ENABLE_LOADOUT_FILTERS !== 'false';
}

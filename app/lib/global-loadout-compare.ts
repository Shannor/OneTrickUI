import {
  LOADOUT_COMPARE_PARAM,
  MAX_COMPARED_LOADOUTS,
  parseLoadoutSelection,
} from '~/lib/query-params';

export type ComparedBuild = { id: string; name?: string };

export const COMPARE_FROM_PARAM = 'compareFrom';
export const COMPARE_DOCK_ID = 'loadout-compare-dock';
export const DELETED_SNAPSHOT_PARAM = 'deletedSnapshot';
export const COMPARE_LOADOUT_MERGE_FETCHER = 'compare-loadout-merge';

export type CompareLoadoutMergeResult = {
  ok: boolean;
  error?: string;
  compareCleanup?: { characterPath: string; sourceIds: string[] };
};

export function toggleComparedBuild(
  builds: ComparedBuild[],
  build: ComparedBuild,
) {
  if (builds.some(({ id }) => id === build.id)) {
    return builds.filter(({ id }) => id !== build.id);
  }
  return builds.length < MAX_COMPARED_LOADOUTS ? [...builds, build] : builds;
}

export function getCompareOrigin(
  raw: string | null,
  characterPath: string,
  remaining: string[],
) {
  const fallback = { href: `${characterPath}/loadouts`, label: 'Loadouts' };
  const base = 'https://d2onetrick.com';
  if (
    !raw?.startsWith('/') ||
    /^\/[\\/]/.test(raw) ||
    !URL.canParse(raw, base)
  ) {
    return fallback;
  }
  const url = new URL(raw, base);
  const section = url.pathname.slice(characterPath.length).replace(/^\//, '');
  if (
    url.origin !== base ||
    (url.pathname !== characterPath &&
      !url.pathname.startsWith(`${characterPath}/`)) ||
    /^loadouts\/compare\/?$/i.test(section)
  ) {
    return fallback;
  }

  const [sectionName, detail, tab] = section.split('/');
  const loadoutDetailLabel = tab === 'similar' ? 'Similar Loadouts' : 'Loadout';
  const sessionLabel = detail ? 'Session' : 'Sessions';
  const labels = new Map([
    ['loadouts', detail ? loadoutDetailLabel : 'Loadouts'],
    ['sessions', tab === 'activities' ? 'Match' : sessionLabel],
    ['metrics', 'Metrics'],
    ['fireteam', 'Fireteam'],
    ['activities', 'Match'],
  ]);
  const label = labels.get(sectionName) ?? 'Overview';

  const ids = url.searchParams.get(LOADOUT_COMPARE_PARAM);
  if (
    ids !== null &&
    parseLoadoutSelection(ids).join(',') !== remaining.join(',')
  ) {
    url.searchParams.set(LOADOUT_COMPARE_PARAM, remaining.join(','));
    return { href: `${url.pathname}${url.search}${url.hash}`, label };
  }
  return { href: raw, label };
}

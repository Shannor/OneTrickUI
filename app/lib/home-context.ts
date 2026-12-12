import type {
  BaselineMatchStats,
  EquippedBuild,
  EquippedBuildItem,
} from '~/api';

export type HomeBuildItem = Omit<
  EquippedBuildItem,
  'itemHash' | 'bucketHash'
> & {
  bucketHash: string;
};

export type HomeBuild = Pick<EquippedBuild, 'matchedSnapshotId'> & {
  checkedAt: string;
  subclass?: HomeBuildItem;
  weapons: HomeBuildItem[];
  exoticArmor: HomeBuildItem[];
};

export type HomeContextResult =
  | { section: 'build'; build: HomeBuild | null }
  | { section: 'baseline'; baseline: BaselineMatchStats | null }
  | { section: 'unavailable' };

export async function fetchHomeContext(
  path: string,
  signal: AbortSignal,
): Promise<HomeContextResult> {
  try {
    const response = await fetch(path, { signal });
    if (response.ok) return (await response.json()) as HomeContextResult;
  } catch {
    // A context read can fail independently of the rest of Home.
  }
  return { section: 'unavailable' };
}

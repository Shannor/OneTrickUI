export function isMergedBuildReviewEnabled(): boolean {
  return (process.env.ENABLE_MERGED_BUILD_REVIEW ?? 'true') === 'true';
}

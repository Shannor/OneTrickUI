export function isSimilarityV2Enabled(): boolean {
  return process.env.ENABLE_SIMILARITY_V2 !== 'false';
}

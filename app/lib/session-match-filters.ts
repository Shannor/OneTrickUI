import type { SessionLoadout, SessionMatch } from '~/api';
import { hasMatchLoadoutConfidence } from '~/components/session-match-card';

export function getSessionMatchFilterOptions(
  matches?: readonly SessionMatch[],
  loadouts?: Record<string, SessionLoadout>,
) {
  const modes = new Set<string>();
  const loadoutIds = new Set<string>();
  for (const match of matches ?? []) {
    const mode = match.mode || match.activity;
    if (mode) modes.add(mode);
    if (
      match.snapshotId &&
      loadouts?.[match.snapshotId] &&
      hasMatchLoadoutConfidence(match.confidenceLevel)
    ) {
      loadoutIds.add(match.snapshotId);
    }
  }
  return { modes, loadoutIds };
}

import { getPreferences, setPreferences } from '~/.server/preferences';
import { mergeFireteamCharacterPreferences } from '~/lib/fireteam-sessions';

export interface FireteamPreferenceTarget {
  userId: string;
  characterId: string;
}

export async function saveFireteamMemberPreferences(
  request: Request,
  targets: FireteamPreferenceTarget[],
) {
  const updates: Record<string, string> = {};
  for (const target of targets) {
    if (target.userId && target.characterId) {
      updates[target.userId] = target.characterId;
    }
  }
  const { fireteam: existingPreferences } = await getPreferences(request);
  return setPreferences(request, {
    fireteam: mergeFireteamCharacterPreferences(existingPreferences, updates),
  });
}

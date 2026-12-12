import { getAuth } from '~/.server/auth';
import { hasAuthCookie } from '~/.server/cache-control';
import { listCharacterGoals } from '~/api';

export async function loadPlayerGoals(
  request: Request,
  userId: string,
  characterId: string,
) {
  if (!request || !hasAuthCookie(request)) return undefined;

  const auth = await getAuth(request);
  if (auth?.id !== userId) return undefined;

  const result = await listCharacterGoals({
    path: { userId, characterId },
    headers: {
      Authorization: `Bearer ${auth.accessToken}`,
      'X-Membership-ID': auth.primaryMembershipId,
      'X-User-ID': auth.id,
    },
  }).catch(() => undefined);

  if (!result || result.response.status >= 500) return null;
  return result.data;
}

import { redirect } from 'react-router';
import { getAuth } from '~/.server/auth';
import { isGlobalLoadoutCompareEnabled } from '~/.server/global-loadout-compare';
import { getRequestLogger } from '~/.server/logger';
import { deleteSnapshot } from '~/api';
import { DELETED_SNAPSHOT_PARAM } from '~/lib/global-loadout-compare';
import {
  LOADOUT_COMPARE_PARAM,
  parseLoadoutSelection,
} from '~/lib/query-params';

import type { Route } from './+types/delete-snapshot';

export async function action({ request, context }: Route.ActionArgs) {
  const log = getRequestLogger(context);
  log.set({ action: 'deleteSnapshot', route: 'actions/delete-snapshot' });
  const formData = await request.formData();
  const snapshotId = formData.get('snapshotId');
  const characterId = formData.get('characterId');
  const ownerId = formData.get('userId');
  const redirectTo = formData.get('redirectTo');

  if (!snapshotId) {
    log.set({ snapshot: { error: 'missing_snapshot_id' } });
    return { error: 'No snapshot id provided' };
  }

  const auth = await getAuth(request);
  if (!auth) {
    log.set({
      snapshot: { id: snapshotId.toString(), error: 'unauthorized' },
    });
    return { error: 'Unauthorized' };
  }

  log.set({
    user: { id: auth.id },
    snapshot: {
      id: snapshotId.toString(),
      characterId: characterId?.toString(),
    },
  });

  if (ownerId && ownerId.toString() !== auth.id) {
    log.warn('Unauthorized attempt to delete another user snapshot', {
      authUser: auth.id,
      targetOwner: ownerId.toString(),
    });
    return { error: 'Forbidden: You can only delete your own loadouts' };
  }

  const { error } = await deleteSnapshot({
    path: {
      snapshotId: snapshotId.toString(),
    },
    headers: {
      Authorization: `Bearer ${auth.accessToken}`,
      'X-Membership-ID': auth.primaryMembershipId,
      'X-User-ID': auth.id,
    },
  });

  if (error) {
    log.error('failed to delete snapshot', {
      snapshot: { id: snapshotId.toString(), error },
    });
    return { error };
  }

  return redirect(
    resolveDeleteRedirect(
      redirectTo,
      auth.id,
      characterId,
      new URL(request.url).origin,
      isGlobalLoadoutCompareEnabled() ? snapshotId.toString() : undefined,
    ),
  );
}

const SAFE_SEGMENT_RE = /^[A-Za-z0-9_-]+$/;

function resolveDeleteRedirect(
  redirectTo: FormDataEntryValue | null,
  authId: string,
  characterId: FormDataEntryValue | null,
  origin: string,
  deletedSnapshotId?: string,
): string {
  const rawCharacterId = characterId?.toString();
  const safeCharacterId =
    rawCharacterId && SAFE_SEGMENT_RE.test(rawCharacterId)
      ? rawCharacterId
      : undefined;
  const profilePath = `/profile/${authId}`;
  const fallback = safeCharacterId
    ? `${profilePath}/c/${safeCharacterId}/loadouts`
    : profilePath;
  const target = new URL(fallback, origin);
  const raw = redirectTo?.toString();
  if (raw && URL.canParse(raw, origin)) {
    const parsed = new URL(raw, origin);
    if (
      parsed.origin === origin &&
      /^\/(?![/\\])/.test(parsed.pathname) &&
      parsed.pathname === fallback
    ) {
      parsed.searchParams.forEach((value, key) => {
        target.searchParams.append(key, value);
      });
    }
  }
  target.searchParams.set('toast', 'snapshot_deleted');
  if (safeCharacterId && deletedSnapshotId) {
    const ids = target.searchParams.get(LOADOUT_COMPARE_PARAM);
    if (ids !== null) {
      const remaining = parseLoadoutSelection(ids).filter(
        (id) => id !== deletedSnapshotId,
      );
      if (remaining.length > 0) {
        target.searchParams.set(LOADOUT_COMPARE_PARAM, remaining.join(','));
      } else {
        target.searchParams.delete(LOADOUT_COMPARE_PARAM);
      }
    }
    target.searchParams.set(DELETED_SNAPSHOT_PARAM, deletedSnapshotId);
  }
  if (target.origin !== origin || !/^\/(?![/\\])/.test(target.pathname)) {
    return `${profilePath}?toast=snapshot_deleted`;
  }
  return `${target.pathname}${target.search}`;
}

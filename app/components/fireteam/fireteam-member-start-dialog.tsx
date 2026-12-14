import { Play } from 'lucide-react';
import { useMemo } from 'react';
import {
  type StartSessionCustomSubmission,
  StartSessionDialog,
} from '~/components/start-session-dialog';
import { getStartSessionErrorMessage } from '~/lib/fireteam-sessions';

import type { FireteamMemberStartController } from './use-fireteam-bulk-start';

export interface FireteamMemberStartDialogProps {
  userId?: string;
  characterId?: string;
  disabled?: boolean;
  isLoading?: boolean;
  memberStart?: FireteamMemberStartController;
}

export function FireteamMemberStartDialog({
  userId,
  characterId,
  disabled = false,
  isLoading = false,
  memberStart,
}: FireteamMemberStartDialogProps) {
  const targetKey =
    userId && characterId ? `${userId}:${characterId}` : undefined;
  const activeData =
    memberStart?.targetKey === targetKey ? memberStart?.data : undefined;
  const hasError =
    memberStart?.state !== 'submitting' && activeData?.ok === false;
  const errorMessage =
    hasError && activeData?.ok === false
      ? getStartSessionErrorMessage(activeData.error)
      : undefined;

  const customSubmission = useMemo<StartSessionCustomSubmission>(
    () => ({
      isSubmitting: Boolean(
        memberStart && memberStart.state !== 'idle' && !hasError,
      ),
      errorMessage,
      onSubmit: (trackComp, callbacks) => {
        if (!userId || !characterId || !memberStart) {
          callbacks.onSettled();
          return;
        }
        memberStart.submit({ userId, characterId }, trackComp, callbacks);
      },
      onClose: () => memberStart?.clearError(),
    }),
    [characterId, errorMessage, hasError, memberStart, userId],
  );

  return (
    <StartSessionDialog
      characterId={characterId}
      userId={userId}
      triggerLabel="Start a Session"
      triggerIcon={<Play className="h-4 w-4" />}
      triggerClassName="w-full sm:w-full gap-2 font-medium"
      disabled={disabled}
      isLoading={isLoading}
      customSubmission={customSubmission}
    />
  );
}

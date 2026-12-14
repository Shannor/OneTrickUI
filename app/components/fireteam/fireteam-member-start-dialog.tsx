import { Play } from 'lucide-react';
import {
  type FormEvent,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from 'react';
import { useFetcher } from 'react-router';
import type { FireteamSessionResult } from '~/api';
import {
  StartSessionDialogShell,
  StartSessionFormFields,
  getStartSessionErrorMessage,
  useStartSessionDialogShell,
} from '~/components/start-session-dialog';
import { toast } from '~/components/ui/sonner';
import {
  type DevFireteamMockScenario,
  type StartFireteamSessionsActionData,
  formatBulkStartSummary,
} from '~/lib/fireteam-sessions';

import {
  type FireteamMemberStartController,
  buildBulkStartFormData,
} from './use-fireteam-bulk-start';

interface FireteamMemberStartFormProps {
  userId?: string;
  characterId?: string;
  devMockScenario?: DevFireteamMockScenario;
  disabled: boolean;
  isLoading: boolean;
  memberStart?: FireteamMemberStartController;
  onSessionResults?: (results: FireteamSessionResult[]) => void;
}

function FireteamMemberStartForm({
  userId,
  characterId,
  devMockScenario,
  disabled,
  isLoading,
  memberStart,
  onSessionResults,
}: FireteamMemberStartFormProps) {
  const { onSubmittingChange, onSuccess } = useStartSessionDialogShell();
  const notifySessionResults = useEffectEvent(
    (results: FireteamSessionResult[]) => {
      onSessionResults?.(results);
    },
  );
  const clearExternalError = useEffectEvent(() => {
    memberStart?.clearError();
  });
  const localFetcher = useFetcher<StartFireteamSessionsActionData>();
  const [trackComp, setTrackComp] = useState(false);
  const notifiedData = useRef<StartFireteamSessionsActionData | undefined>(
    undefined,
  );

  const currentTargetKey =
    userId && characterId ? `${userId}:${characterId}` : undefined;
  const localState = localFetcher.state;
  const localData = localFetcher.data;
  const state = memberStart ? memberStart.state : localState;
  const data = memberStart
    ? memberStart.targetKey === currentTargetKey
      ? memberStart.data
      : undefined
    : localData;

  const hasActionError = state !== 'submitting' && data?.ok === false;
  const isSubmitting = (state !== 'idle' && !hasActionError) || isLoading;
  const isSubmitDisabled = disabled || !characterId || !userId || isSubmitting;

  useEffect(() => {
    return () => {
      clearExternalError();
      onSubmittingChange(false);
    };
  }, [onSubmittingChange]);

  useEffect(() => {
    if (
      localState === 'submitting' ||
      !localData ||
      notifiedData.current === localData
    ) {
      return;
    }

    notifiedData.current = localData;
    onSubmittingChange(false);

    if (!localData.ok) {
      toast.error(getStartSessionErrorMessage(localData.error));
      return;
    }

    notifySessionResults(localData.results);
    toast.success(formatBulkStartSummary(localData.results).title);
    onSuccess();
  }, [localData, localState, onSubmittingChange, onSuccess]);

  const errorMessage =
    hasActionError && data?.ok === false
      ? getStartSessionErrorMessage(data.error)
      : undefined;

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!userId || !characterId || isSubmitting) return;
    onSubmittingChange(true);
    if (memberStart) {
      memberStart.submit({ userId, characterId }, trackComp, {
        onSettled: () => onSubmittingChange(false),
        onSuccess,
      });
      return;
    }
    const formData = buildBulkStartFormData(
      [{ userId, characterId }],
      trackComp,
      import.meta.env.DEV ? devMockScenario : undefined,
    );
    void localFetcher.submit(formData, {
      method: 'post',
      action: '/action/start-fireteam-sessions',
    });
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <StartSessionFormFields
        trackComp={trackComp}
        onTrackCompChange={setTrackComp}
        errorMessage={errorMessage}
        isSubmitting={isSubmitting}
        isSubmitDisabled={isSubmitDisabled}
      />
    </form>
  );
}

export interface FireteamMemberStartDialogProps {
  userId?: string;
  characterId?: string;
  devMockScenario?: DevFireteamMockScenario;
  disabled?: boolean;
  isLoading?: boolean;
  memberStart?: FireteamMemberStartController;
  onSessionResults?: (results: FireteamSessionResult[]) => void;
}

export function FireteamMemberStartDialog({
  userId,
  characterId,
  devMockScenario,
  disabled = false,
  isLoading = false,
  memberStart,
  onSessionResults,
}: FireteamMemberStartDialogProps) {
  return (
    <StartSessionDialogShell
      characterId={characterId}
      userId={userId}
      triggerLabel="Start a Session"
      triggerIcon={<Play className="h-4 w-4" />}
      triggerClassName="w-full sm:w-full gap-2 font-medium"
      disabled={disabled}
      isLoading={isLoading}
    >
      <FireteamMemberStartForm
        userId={userId}
        characterId={characterId}
        devMockScenario={import.meta.env.DEV ? devMockScenario : undefined}
        disabled={disabled}
        isLoading={isLoading}
        memberStart={memberStart}
        onSessionResults={onSessionResults}
      />
    </StartSessionDialogShell>
  );
}

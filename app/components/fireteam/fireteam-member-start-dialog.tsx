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

import { buildBulkStartFormData } from './use-fireteam-bulk-start';

interface FireteamMemberStartFormProps {
  userId?: string;
  characterId?: string;
  devMockScenario?: DevFireteamMockScenario;
  disabled: boolean;
  isLoading: boolean;
  onSessionResults?: (results: FireteamSessionResult[]) => void;
}

function FireteamMemberStartForm({
  userId,
  characterId,
  devMockScenario,
  disabled,
  isLoading,
  onSessionResults,
}: FireteamMemberStartFormProps) {
  const { onSubmittingChange, onSuccess } = useStartSessionDialogShell();
  const notifySessionResults = useEffectEvent(
    (results: FireteamSessionResult[]) => {
      onSessionResults?.(results);
    },
  );
  const fetcher = useFetcher<StartFireteamSessionsActionData>();
  const [trackComp, setTrackComp] = useState(false);
  const notifiedData = useRef<StartFireteamSessionsActionData | undefined>(
    undefined,
  );
  const { state, data, submit } = fetcher;

  const hasActionError = state !== 'submitting' && data?.ok === false;
  const isSubmitting = (state !== 'idle' && !hasActionError) || isLoading;
  const isSubmitDisabled = disabled || !characterId || !userId || isSubmitting;

  useEffect(() => {
    return () => {
      onSubmittingChange(false);
    };
  }, [onSubmittingChange]);

  useEffect(() => {
    if (state === 'submitting' || !data || notifiedData.current === data) {
      return;
    }

    if (!data.ok) {
      notifiedData.current = data;
      onSubmittingChange(false);
      toast.error(getStartSessionErrorMessage(data.error));
      return;
    }

    if (state === 'idle') {
      notifiedData.current = data;
      onSubmittingChange(false);
      notifySessionResults(data.results);
      toast.success(formatBulkStartSummary(data.results).title);
      onSuccess();
    }
  }, [data, onSubmittingChange, onSuccess, state]);

  const errorMessage =
    hasActionError && data?.ok === false
      ? getStartSessionErrorMessage(data.error)
      : undefined;

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!userId || !characterId || isSubmitting) return;
    onSubmittingChange(true);
    const formData = buildBulkStartFormData(
      [{ userId, characterId }],
      trackComp,
      import.meta.env.DEV ? devMockScenario : undefined,
    );
    void submit(formData, {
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
  onSessionResults?: (results: FireteamSessionResult[]) => void;
}

export function FireteamMemberStartDialog({
  userId,
  characterId,
  devMockScenario,
  disabled = false,
  isLoading = false,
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
        onSessionResults={onSessionResults}
      />
    </StartSessionDialogShell>
  );
}

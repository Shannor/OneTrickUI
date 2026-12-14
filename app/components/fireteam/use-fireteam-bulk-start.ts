import { useCallback, useEffect, useRef, useState } from 'react';
import { useFetcher } from 'react-router';
import type { FireteamSessionMemberTarget, FireteamSessionResult } from '~/api';
import { toast } from '~/components/ui/sonner';
import {
  type DevFireteamMockScenario,
  type StartFireteamSessionsActionData,
  formatBulkStartSummary,
  mergeFireteamSessionResults,
} from '~/lib/fireteam-sessions';

export function buildBulkStartFormData(
  targets: FireteamSessionMemberTarget[],
  trackComp: boolean,
  devMockScenario?: DevFireteamMockScenario,
): FormData {
  const formData = new FormData();
  formData.append('members', JSON.stringify(targets));
  formData.append('trackComp', String(trackComp));
  if (import.meta.env.DEV && devMockScenario) {
    formData.append('mockScenario', devMockScenario);
  }
  return formData;
}

export interface UseFireteamBulkStartResult {
  isBulkSubmitting: boolean;
  bulkResults?: FireteamSessionResult[];
  visibleResults?: FireteamSessionResult[];
  errorMessage?: string;
  submitBulkStart: (
    targets: FireteamSessionMemberTarget[],
    trackComp: boolean,
  ) => void;
  recordSessionResults: (results: FireteamSessionResult[]) => void;
  dismissResults: () => void;
}

export function useFireteamBulkStart(
  devMockScenario?: DevFireteamMockScenario,
): UseFireteamBulkStartResult {
  const bulkFetcher = useFetcher<StartFireteamSessionsActionData>();
  const [dismissedData, setDismissedData] = useState<
    StartFireteamSessionsActionData | undefined
  >(undefined);
  const [appliedBulkData, setAppliedBulkData] = useState<
    StartFireteamSessionsActionData | undefined
  >(undefined);
  const [sessionResults, setSessionResults] = useState<
    FireteamSessionResult[] | undefined
  >(undefined);
  const { data, state } = bulkFetcher;
  const notifiedData = useRef(data);

  if (data !== appliedBulkData) {
    setAppliedBulkData(data);
    if (data?.ok) {
      setSessionResults((prev) =>
        mergeFireteamSessionResults(prev, data.results),
      );
    }
  }

  const isBulkSubmitting = bulkFetcher.state !== 'idle';

  useEffect(() => {
    if (state !== 'idle' || !data || data === notifiedData.current) return;

    notifiedData.current = data;
    if (data.ok) {
      const summary = formatBulkStartSummary(data.results);
      toast.success(summary.title);
    } else {
      toast.error(data.error);
    }
  }, [data, state]);

  const latestBulkResults = bulkFetcher.data?.ok
    ? bulkFetcher.data.results
    : undefined;
  const visibleResults =
    latestBulkResults && dismissedData !== bulkFetcher.data
      ? latestBulkResults
      : undefined;
  const errorMessage =
    bulkFetcher.state === 'idle' && bulkFetcher.data?.ok === false
      ? bulkFetcher.data.error
      : undefined;

  const { submit } = bulkFetcher;
  const submitBulkStart = useCallback(
    (targets: FireteamSessionMemberTarget[], trackComp: boolean) => {
      if (targets.length === 0 || isBulkSubmitting) return;
      setDismissedData(undefined);
      const formData = buildBulkStartFormData(
        targets,
        trackComp,
        devMockScenario,
      );
      submit(formData, {
        method: 'post',
        action: '/action/start-fireteam-sessions',
      });
    },
    [devMockScenario, isBulkSubmitting, submit],
  );

  const recordSessionResults = useCallback(
    (results: FireteamSessionResult[]) => {
      setSessionResults((prev) => mergeFireteamSessionResults(prev, results));
    },
    [],
  );

  const dismissResults = useCallback(() => {
    setDismissedData(bulkFetcher.data);
  }, [bulkFetcher.data]);

  return {
    isBulkSubmitting,
    bulkResults: sessionResults,
    visibleResults,
    errorMessage,
    submitBulkStart,
    recordSessionResults,
    dismissResults,
  };
}

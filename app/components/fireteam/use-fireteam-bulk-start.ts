import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useFetcher } from 'react-router';
import type {
  FireteamMember,
  FireteamSessionMemberTarget,
  FireteamSessionResult,
} from '~/api';
import { toast } from '~/components/ui/sonner';
import {
  type DevFireteamMockScenario,
  HTTP_SERVICE_UNAVAILABLE,
  type StartFireteamSessionsActionData,
  type TrackedFireteamSessionEntry,
  type TrackedFireteamSessionResult,
  attachExpectedSessionIds,
  formatBulkStartSummary,
  getStartSessionErrorMessage,
  mergeTrackedFireteamSessionEntries,
  reconcileTrackedFireteamSessionEntries,
} from '~/lib/fireteam-sessions';

import { useFireteamCooldown } from './use-fireteam-cooldown';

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
  cooldownSecondsRemaining: number;
  bulkResults?: TrackedFireteamSessionResult[];
  visibleResults?: FireteamSessionResult[];
  errorMessage?: string;
  submitBulkStart: (
    targets: FireteamSessionMemberTarget[],
    trackComp: boolean,
  ) => void;
  dismissResults: () => void;
}

const EMPTY_MEMBERS: FireteamMember[] = [];

export function useFireteamBulkStart(
  devMockScenario?: DevFireteamMockScenario,
  members: FireteamMember[] = EMPTY_MEMBERS,
): UseFireteamBulkStartResult {
  const bulkFetcher = useFetcher<StartFireteamSessionsActionData>();
  const { cooldownSecondsRemaining, recordThrottle, resetThrottle } =
    useFireteamCooldown();
  const [dismissedData, setDismissedData] = useState<
    StartFireteamSessionsActionData | undefined
  >(undefined);
  const [appliedBulkData, setAppliedBulkData] = useState<
    StartFireteamSessionsActionData | undefined
  >(undefined);
  const [submittedTargets, setSubmittedTargets] = useState<
    FireteamSessionMemberTarget[]
  >([]);
  const [sessionEntries, setSessionEntries] = useState<
    TrackedFireteamSessionEntry[] | undefined
  >(undefined);
  const [lastMembers, setLastMembers] = useState<FireteamMember[]>(members);
  const { data, state } = bulkFetcher;
  const notifiedData = useRef(data);

  if (data !== appliedBulkData) {
    setAppliedBulkData(data);
    if (data?.ok) {
      resetThrottle();
      const enriched = attachExpectedSessionIds(data.results, submittedTargets);
      setSessionEntries((prev) =>
        mergeTrackedFireteamSessionEntries(prev, enriched, members),
      );
    } else if (data?.ok === false) {
      if (data.status === HTTP_SERVICE_UNAVAILABLE) {
        recordThrottle(data.retryAfterSeconds);
      } else {
        resetThrottle();
      }
    }
  }

  const isFetcherIdle = state === 'idle';

  if (members !== lastMembers && isFetcherIdle) {
    setLastMembers(members);
    if (!devMockScenario && sessionEntries?.length) {
      const reconciled = reconcileTrackedFireteamSessionEntries(
        sessionEntries,
        members,
      );
      if (reconciled !== sessionEntries) {
        setSessionEntries(reconciled);
      }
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
      toast.error(getStartSessionErrorMessage(data.error));
    }
  }, [data, state]);

  const effectiveEntries = useMemo(
    () =>
      !devMockScenario && isFetcherIdle
        ? reconcileTrackedFireteamSessionEntries(sessionEntries, members)
        : sessionEntries,
    [devMockScenario, isFetcherIdle, members, sessionEntries],
  );

  const bulkResults = useMemo(
    () => effectiveEntries?.map((entry) => entry.result),
    [effectiveEntries],
  );

  const latestBulkResults = bulkFetcher.data?.ok
    ? bulkFetcher.data.results
    : undefined;
  const visibleResults =
    latestBulkResults && dismissedData !== bulkFetcher.data
      ? latestBulkResults
      : undefined;
  const errorMessage =
    bulkFetcher.state === 'idle' && bulkFetcher.data?.ok === false
      ? getStartSessionErrorMessage(bulkFetcher.data.error)
      : undefined;

  const { submit } = bulkFetcher;
  const submitBulkStart = useCallback(
    (targets: FireteamSessionMemberTarget[], trackComp: boolean) => {
      if (
        targets.length === 0 ||
        isBulkSubmitting ||
        cooldownSecondsRemaining > 0
      ) {
        return;
      }
      setDismissedData(undefined);
      setSubmittedTargets(targets);
      const formData = buildBulkStartFormData(
        targets,
        trackComp,
        devMockScenario,
      );
      void submit(formData, {
        method: 'post',
        action: '/action/start-fireteam-sessions',
      });
    },
    [cooldownSecondsRemaining, devMockScenario, isBulkSubmitting, submit],
  );

  const dismissResults = useCallback(() => {
    setDismissedData(bulkFetcher.data);
  }, [bulkFetcher.data]);

  return {
    isBulkSubmitting,
    cooldownSecondsRemaining,
    bulkResults,
    visibleResults,
    errorMessage,
    submitBulkStart,
    dismissResults,
  };
}

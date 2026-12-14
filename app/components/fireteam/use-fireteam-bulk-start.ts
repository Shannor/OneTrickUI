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
  type StartFireteamSessionsActionData,
  type TrackedFireteamSessionEntry,
  type TrackedFireteamSessionResult,
  attachExpectedSessionIds,
  formatBulkStartSummary,
  getStartSessionErrorMessage,
  mergeTrackedFireteamSessionEntries,
  reconcileTrackedFireteamSessionEntries,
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

export interface FireteamMemberStartCallbacks {
  onSettled?: () => void;
  onSuccess?: () => void;
}

export interface FireteamMemberStartController {
  state: 'idle' | 'loading' | 'submitting';
  data?: StartFireteamSessionsActionData;
  targetKey?: string;
  submit: (
    target: FireteamSessionMemberTarget,
    trackComp: boolean,
    callbacks?: FireteamMemberStartCallbacks,
  ) => void;
  clearError: () => void;
}

export interface UseFireteamBulkStartResult {
  isBulkSubmitting: boolean;
  bulkResults?: TrackedFireteamSessionResult[];
  visibleResults?: FireteamSessionResult[];
  errorMessage?: string;
  submitBulkStart: (
    targets: FireteamSessionMemberTarget[],
    trackComp: boolean,
  ) => void;
  memberStart: FireteamMemberStartController;
  recordSessionResults: (results: TrackedFireteamSessionResult[]) => void;
  dismissResults: () => void;
}

const EMPTY_MEMBERS: FireteamMember[] = [];

export function useFireteamBulkStart(
  devMockScenario?: DevFireteamMockScenario,
  members: FireteamMember[] = EMPTY_MEMBERS,
): UseFireteamBulkStartResult {
  const bulkFetcher = useFetcher<StartFireteamSessionsActionData>();
  const memberFetcher = useFetcher<StartFireteamSessionsActionData>();
  const [dismissedData, setDismissedData] = useState<
    StartFireteamSessionsActionData | undefined
  >(undefined);
  const [appliedBulkData, setAppliedBulkData] = useState<
    StartFireteamSessionsActionData | undefined
  >(undefined);
  const [submittedTargets, setSubmittedTargets] = useState<
    FireteamSessionMemberTarget[]
  >([]);
  const [appliedMemberData, setAppliedMemberData] = useState<
    StartFireteamSessionsActionData | undefined
  >(undefined);
  const [dismissedMemberData, setDismissedMemberData] = useState<
    StartFireteamSessionsActionData | undefined
  >(undefined);
  const [memberSubmittedTarget, setMemberSubmittedTarget] = useState<
    FireteamSessionMemberTarget | undefined
  >(undefined);
  const [sessionEntries, setSessionEntries] = useState<
    TrackedFireteamSessionEntry[] | undefined
  >(undefined);
  const [lastMembers, setLastMembers] = useState<FireteamMember[]>(members);
  const latestMembersRef = useRef(members);
  const { data, state } = bulkFetcher;
  const {
    data: memberData,
    state: memberState,
    submit: submitMember,
  } = memberFetcher;
  const notifiedData = useRef(data);
  const notifiedMemberData = useRef(memberData);
  const memberCallbacksRef = useRef<FireteamMemberStartCallbacks | undefined>(
    undefined,
  );

  useEffect(() => {
    latestMembersRef.current = members;
  }, [members]);

  if (data !== appliedBulkData) {
    setAppliedBulkData(data);
    if (data?.ok) {
      const enriched = attachExpectedSessionIds(data.results, submittedTargets);
      setSessionEntries((prev) =>
        mergeTrackedFireteamSessionEntries(prev, enriched, members),
      );
    }
  }

  if (memberData !== appliedMemberData) {
    setAppliedMemberData(memberData);
    if (memberData?.ok) {
      const enriched = memberSubmittedTarget
        ? attachExpectedSessionIds(memberData.results, [memberSubmittedTarget])
        : memberData.results;
      setSessionEntries((prev) =>
        mergeTrackedFireteamSessionEntries(prev, enriched, members),
      );
    }
  }

  const areFetchersIdle = state === 'idle' && memberState === 'idle';

  if (members !== lastMembers && areFetchersIdle) {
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
      toast.error(data.error);
    }
  }, [data, state]);

  useEffect(() => {
    if (
      memberState === 'submitting' ||
      !memberData ||
      memberData === notifiedMemberData.current
    ) {
      return;
    }

    notifiedMemberData.current = memberData;
    const callbacks = memberCallbacksRef.current;
    memberCallbacksRef.current = undefined;
    callbacks?.onSettled?.();
    if (memberData.ok) {
      toast.success(formatBulkStartSummary(memberData.results).title);
      callbacks?.onSuccess?.();
    } else {
      toast.error(getStartSessionErrorMessage(memberData.error));
    }
  }, [memberData, memberState]);

  const effectiveEntries = useMemo(
    () =>
      !devMockScenario && areFetchersIdle
        ? reconcileTrackedFireteamSessionEntries(sessionEntries, members)
        : sessionEntries,
    [areFetchersIdle, devMockScenario, members, sessionEntries],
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
      ? bulkFetcher.data.error
      : undefined;

  const { submit } = bulkFetcher;
  const submitBulkStart = useCallback(
    (targets: FireteamSessionMemberTarget[], trackComp: boolean) => {
      if (targets.length === 0 || isBulkSubmitting) return;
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
    [devMockScenario, isBulkSubmitting, submit],
  );

  const isMemberSubmitting = memberState !== 'idle';
  const submitMemberStart = useCallback(
    (
      target: FireteamSessionMemberTarget,
      trackComp: boolean,
      callbacks?: FireteamMemberStartCallbacks,
    ) => {
      if (isMemberSubmitting) return;
      memberCallbacksRef.current = callbacks;
      setDismissedMemberData(undefined);
      setMemberSubmittedTarget(target);
      const formData = buildBulkStartFormData(
        [target],
        trackComp,
        devMockScenario,
      );
      void submitMember(formData, {
        method: 'post',
        action: '/action/start-fireteam-sessions',
      });
    },
    [devMockScenario, isMemberSubmitting, submitMember],
  );

  const clearMemberError = useCallback(() => {
    setDismissedMemberData(memberData);
  }, [memberData]);

  const memberTargetKey = memberSubmittedTarget
    ? `${memberSubmittedTarget.userId}:${memberSubmittedTarget.characterId}`
    : undefined;
  const activeMemberData =
    memberData && dismissedMemberData !== memberData ? memberData : undefined;

  const memberStart = useMemo<FireteamMemberStartController>(
    () => ({
      state: memberState,
      data: activeMemberData,
      targetKey: memberTargetKey,
      submit: submitMemberStart,
      clearError: clearMemberError,
    }),
    [
      activeMemberData,
      clearMemberError,
      memberState,
      memberTargetKey,
      submitMemberStart,
    ],
  );

  const recordSessionResults = useCallback(
    (results: TrackedFireteamSessionResult[]) => {
      setSessionEntries((prev) =>
        mergeTrackedFireteamSessionEntries(
          prev,
          results,
          latestMembersRef.current,
        ),
      );
    },
    [],
  );

  const dismissResults = useCallback(() => {
    setDismissedData(bulkFetcher.data);
  }, [bulkFetcher.data]);

  return {
    isBulkSubmitting,
    bulkResults,
    visibleResults,
    errorMessage,
    submitBulkStart,
    memberStart,
    recordSessionResults,
    dismissResults,
  };
}

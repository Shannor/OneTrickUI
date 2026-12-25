import {
  type ReactNode,
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
} from 'react';
import type {
  FireteamMember,
  FireteamSessionMemberTarget,
  FireteamSessionResult,
} from '~/api';
import { useIsNavigating } from '~/hooks/use-route-loaders';
import {
  type DevFireteamMockScenario,
  type FireteamMemberView,
  buildFireteamDefaultStateMap,
  buildFireteamViewModel,
} from '~/lib/fireteam-sessions';

import { useFireteamBulkStart } from './use-fireteam-bulk-start';
import { useFireteamSelection } from './use-fireteam-selection';

export interface FireteamContextValue {
  memberViews: FireteamMemberView[];
  devMockScenario?: DevFireteamMockScenario;
  memberNames: Record<string, string>;
  selectedTargets: FireteamSessionMemberTarget[];
  unregisteredCount: number;
  readyCount: number;
  compUpgradeCount: number;
  selectedCompUpgradeCount: number;
  activeHeaderCount: number;
  activeSelectedCount: number;
  trackComp: boolean;
  setTrackComp: (trackComp: boolean) => void;
  isBulkSubmitting: boolean;
  isSubmitting: boolean;
  cooldownSecondsRemaining: number;
  visibleResults?: FireteamSessionResult[];
  errorMessage?: string;
  submitBulkStart: () => void;
  dismissResults: () => void;
  toggleMemberBulkSelect: (memberKey: string, selected: boolean) => void;
  selectMemberCharacter: (
    memberKey: string,
    nextCharId?: string | null,
  ) => void;
}

export const FireteamContext = createContext<FireteamContextValue | null>(null);

export function useFireteam(): FireteamContextValue {
  const context = useContext(FireteamContext);
  if (!context) {
    throw new Error('useFireteam must be used within a FireteamProvider');
  }
  return context;
}

export interface FireteamProviderProps {
  members: FireteamMember[];
  devMockScenario?: DevFireteamMockScenario;
  children: ReactNode;
}

export function FireteamProvider({
  members,
  devMockScenario,
  children,
}: FireteamProviderProps) {
  const [isNavigating] = useIsNavigating();
  const [trackComp, setTrackComp] = useState(false);

  const {
    isBulkSubmitting,
    cooldownSecondsRemaining,
    bulkResults,
    visibleResults,
    errorMessage,
    submitBulkStart: submitBulkStartRequest,
    dismissResults,
  } = useFireteamBulkStart(devMockScenario, members);

  const defaultStates = useMemo(
    () => buildFireteamDefaultStateMap(members, bulkResults),
    [members, bulkResults],
  );

  const {
    draftCharacters,
    excludedMemberIds,
    toggleMemberBulkSelect,
    selectMemberCharacter,
  } = useFireteamSelection(defaultStates);

  const viewModel = useMemo(
    () =>
      buildFireteamViewModel({
        members,
        draftCharacters,
        excludedMemberIds,
        bulkResults,
        visibleResults,
        trackComp,
      }),
    [
      members,
      draftCharacters,
      excludedMemberIds,
      bulkResults,
      visibleResults,
      trackComp,
    ],
  );

  const submitBulkStart = useCallback(() => {
    submitBulkStartRequest(viewModel.selectedTargets, trackComp);
  }, [submitBulkStartRequest, viewModel.selectedTargets, trackComp]);

  const isSubmitting = isNavigating || isBulkSubmitting;

  const value = useMemo<FireteamContextValue>(
    () => ({
      ...viewModel,
      devMockScenario: import.meta.env.DEV ? devMockScenario : undefined,
      trackComp,
      setTrackComp,
      isBulkSubmitting,
      isSubmitting,
      cooldownSecondsRemaining,
      visibleResults,
      errorMessage,
      submitBulkStart,
      dismissResults,
      toggleMemberBulkSelect,
      selectMemberCharacter,
    }),
    [
      viewModel,
      devMockScenario,
      trackComp,
      isBulkSubmitting,
      isSubmitting,
      cooldownSecondsRemaining,
      visibleResults,
      errorMessage,
      submitBulkStart,
      dismissResults,
      toggleMemberBulkSelect,
      selectMemberCharacter,
    ],
  );

  return (
    <FireteamContext.Provider value={value}>
      {children}
    </FireteamContext.Provider>
  );
}

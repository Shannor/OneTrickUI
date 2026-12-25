import { Clock, Play, SwordsIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { LoadingButton } from '~/components/loading-button';
import { cn } from '~/lib/utils';

import { useFireteam } from './fireteam-context';

interface BulkStartStatusTextInput {
  readyCount: number;
  selectedCount: number;
  activeCount: number;
  unregisteredCount?: number;
  selectedCompUpgradeCount?: number;
  canSelectCompUpgrade?: boolean;
}

export function getBulkStartStatusText({
  readyCount,
  selectedCount,
  activeCount,
  unregisteredCount = 0,
  selectedCompUpgradeCount = 0,
  canSelectCompUpgrade = false,
}: BulkStartStatusTextInput): string {
  if (selectedCompUpgradeCount > 0) {
    const toStart = selectedCount - selectedCompUpgradeCount;
    const upgrades = `${selectedCompUpgradeCount} active ${selectedCompUpgradeCount === 1 ? 'session' : 'sessions'} to enable Competitive tracking`;
    return toStart > 0
      ? `${toStart} selected to start · ${upgrades}`
      : upgrades;
  }
  if (selectedCount === 0 && canSelectCompUpgrade) {
    return 'Select a teammate to start a session or enable Competitive tracking.';
  }
  if (readyCount === 0) {
    return unregisteredCount > 0
      ? 'No teammates are ready to start a session.'
      : 'All teammates are actively tracking a session.';
  }
  if (selectedCount === 0) {
    return 'Select at least one inactive teammate below to start.';
  }
  if (activeCount > 0) {
    return `${selectedCount} selected to start · ${activeCount} already tracking (skipped)`;
  }
  const teammateLabel = selectedCount === 1 ? 'teammate' : 'teammates';
  return `${selectedCount} ${teammateLabel} ready to start`;
}

export function TrackCompToggle() {
  const {
    trackComp,
    setTrackComp,
    isBulkSubmitting,
    readyCount,
    compUpgradeCount,
  } = useFireteam();
  const isDisabled =
    isBulkSubmitting ||
    (!trackComp && readyCount === 0 && compUpgradeCount === 0);

  return (
    <label
      className={cn(
        'flex cursor-pointer items-center gap-2 py-1 text-xs font-medium transition-colors sm:text-sm',
        trackComp
          ? 'text-foreground'
          : 'text-muted-foreground hover:text-foreground',
        isDisabled && 'cursor-not-allowed opacity-60',
      )}
    >
      <input
        type="checkbox"
        name="trackComp"
        checked={trackComp}
        disabled={isDisabled}
        onChange={(e) => setTrackComp(e.target.checked)}
        className="h-4 w-4 shrink-0 rounded border-border text-primary focus:ring-primary"
      />
      <SwordsIcon className="h-4 w-4 shrink-0 text-primary" />
      <span>Track Competitive Score</span>
    </label>
  );
}

function getStartFireteamButtonLabel(
  selectedCount: number,
  cooldownSecondsRemaining: number,
): string {
  if (cooldownSecondsRemaining > 0) {
    return `Retry in ${cooldownSecondsRemaining}s`;
  }
  if (selectedCount > 0) {
    return `Start Fireteam (${selectedCount})`;
  }
  return 'Start Fireteam';
}

export function StartFireteamButton() {
  const {
    selectedTargets,
    isBulkSubmitting,
    cooldownSecondsRemaining,
    submitBulkStart,
  } = useFireteam();
  const selectedCount = selectedTargets.length;
  const isCoolingDown = cooldownSecondsRemaining > 0;
  const isDisabled = selectedCount === 0 || isBulkSubmitting || isCoolingDown;

  return (
    <LoadingButton
      type="button"
      variant="default"
      onClick={submitBulkStart}
      disabled={isDisabled}
      isLoading={isBulkSubmitting}
      className="w-full justify-center gap-2 font-medium sm:w-auto"
    >
      {isCoolingDown ? (
        <Clock className="h-4 w-4" />
      ) : (
        <Play className="h-4 w-4" />
      )}
      <span>
        {getStartFireteamButtonLabel(selectedCount, cooldownSecondsRemaining)}
      </span>
    </LoadingButton>
  );
}

export interface StartFireteamBarProps {
  children?: ReactNode;
}

export function StartFireteamBar({ children }: StartFireteamBarProps) {
  const {
    selectedTargets,
    unregisteredCount,
    readyCount,
    activeSelectedCount,
    trackComp,
    compUpgradeCount,
    selectedCompUpgradeCount,
  } = useFireteam();
  const statusText = getBulkStartStatusText({
    readyCount,
    selectedCount: selectedTargets.length,
    activeCount: activeSelectedCount,
    unregisteredCount,
    selectedCompUpgradeCount,
    canSelectCompUpgrade: trackComp && compUpgradeCount > 0,
  });

  return (
    <section
      aria-label="Bulk fireteam session controls"
      className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 shadow-sm"
    >
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-col gap-0.5">
          <h2 className="font-sans text-base font-semibold tracking-tight">
            Start Fireteam Sessions
          </h2>
          <p className="text-xs text-muted-foreground sm:text-sm">
            {statusText}
          </p>
        </div>

        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-end">
          <TrackCompToggle />
          <StartFireteamButton />
        </div>
      </div>

      {children}
    </section>
  );
}

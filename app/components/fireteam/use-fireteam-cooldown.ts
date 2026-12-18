import { useCallback, useEffect, useState } from 'react';
import { resolveFireteamCooldownSeconds } from '~/lib/fireteam-sessions';

const COOLDOWN_TICK_INTERVAL_MS = 1000;

interface CooldownRequest {
  id: number;
  durationSeconds: number;
}

interface CooldownTickState {
  id: number;
  remainingSeconds: number;
}

function getRemainingCooldownSeconds(
  cooldownRequest: CooldownRequest | null,
  tickState: CooldownTickState | null,
): number {
  if (!cooldownRequest) {
    return 0;
  }
  if (tickState?.id === cooldownRequest.id) {
    return tickState.remainingSeconds;
  }
  return cooldownRequest.durationSeconds;
}

export interface UseFireteamCooldownResult {
  cooldownSecondsRemaining: number;
  recordThrottle: (explicitRetryAfterSeconds?: number) => void;
  resetThrottle: () => void;
}

export function useFireteamCooldown(): UseFireteamCooldownResult {
  const [consecutive503Count, setConsecutive503Count] = useState(0);
  const [requestSeq, setRequestSeq] = useState(0);
  const [cooldownRequest, setCooldownRequest] =
    useState<CooldownRequest | null>(null);
  const [tickState, setTickState] = useState<CooldownTickState | null>(null);

  useEffect(() => {
    if (!cooldownRequest) return;
    const { id, durationSeconds } = cooldownRequest;
    const deadlineMs = Date.now() + durationSeconds * COOLDOWN_TICK_INTERVAL_MS;

    const intervalId = window.setInterval(() => {
      const nextRemaining = Math.max(
        0,
        Math.ceil((deadlineMs - Date.now()) / COOLDOWN_TICK_INTERVAL_MS),
      );
      setTickState({ id, remainingSeconds: nextRemaining });
      if (nextRemaining <= 0) {
        window.clearInterval(intervalId);
      }
    }, COOLDOWN_TICK_INTERVAL_MS);

    return () => window.clearInterval(intervalId);
  }, [cooldownRequest]);

  const recordThrottle = useCallback(
    (explicitRetryAfterSeconds?: number) => {
      const nextCount = consecutive503Count + 1;
      const nextId = requestSeq + 1;
      const durationSeconds = resolveFireteamCooldownSeconds(
        explicitRetryAfterSeconds,
        nextCount,
      );
      setConsecutive503Count(nextCount);
      setRequestSeq(nextId);
      setCooldownRequest({
        id: nextId,
        durationSeconds,
      });
    },
    [consecutive503Count, requestSeq],
  );

  const resetThrottle = useCallback(() => {
    if (consecutive503Count !== 0) {
      setConsecutive503Count(0);
    }
    if (cooldownRequest !== null) {
      setCooldownRequest(null);
    }
    if (tickState !== null) {
      setTickState(null);
    }
  }, [consecutive503Count, cooldownRequest, tickState]);

  const cooldownSecondsRemaining = getRemainingCooldownSeconds(
    cooldownRequest,
    tickState,
  );

  return {
    cooldownSecondsRemaining,
    recordThrottle,
    resetThrottle,
  };
}

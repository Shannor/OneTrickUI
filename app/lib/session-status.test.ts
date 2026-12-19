import { describe, expect, it } from 'vitest';
import { makeSession } from '~/test/session-fixtures';

import {
  isSessionCompFinalizing,
  isSessionStillChanging,
} from './session-status';

describe('session status helpers', () => {
  it('treats pending sessions as still changing', () => {
    expect(isSessionStillChanging(makeSession({ status: 'pending' }))).toBe(
      true,
    );
  });

  it('treats completed sessions with an open competitive window as finalizing', () => {
    const finalizing = makeSession({
      status: 'complete',
      compTracking: { enabled: true, start: { points: 100 } },
    });
    expect(isSessionCompFinalizing(finalizing)).toBe(true);
    expect(isSessionStillChanging(finalizing)).toBe(true);
  });

  it('treats completed sessions without open competitive tracking as settled', () => {
    expect(isSessionStillChanging(makeSession({ status: 'complete' }))).toBe(
      false,
    );
  });
});

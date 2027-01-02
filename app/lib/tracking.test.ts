import LogRocket from 'logrocket';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('logrocket', () => ({
  default: {
    init: vi.fn(),
    identify: vi.fn(),
    track: vi.fn(),
    captureException: vi.fn(),
    startNewSession: vi.fn(),
  },
}));

async function loadFreshTracking() {
  vi.resetModules();
  return import('./tracking');
}

describe('tracking DEV gating', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('skips LogRocket init, session, and error tracking in DEV without opt-in', async () => {
    vi.stubEnv('DEV', true);
    vi.stubEnv('VITE_ENABLE_DEV_ANALYTICS', '');

    const tracking = await loadFreshTracking();
    await tracking.initTracking();
    await tracking.trackUserSession({ id: 'user-dev' });
    await tracking.trackUserSession(null);
    await tracking.trackError({ status: 404 });

    expect(LogRocket.init).not.toHaveBeenCalled();
    expect(LogRocket.identify).not.toHaveBeenCalled();
    expect(LogRocket.startNewSession).not.toHaveBeenCalled();
    expect(LogRocket.track).not.toHaveBeenCalled();
    expect(LogRocket.captureException).not.toHaveBeenCalled();
  });

  it('enables LogRocket tracking in DEV when VITE_ENABLE_DEV_ANALYTICS is true', async () => {
    vi.stubEnv('DEV', true);
    vi.stubEnv('VITE_ENABLE_DEV_ANALYTICS', 'true');

    const tracking = await loadFreshTracking();
    await tracking.initTracking();
    await tracking.trackUserSession({ id: 'user-dev-opt-in' });
    await tracking.trackError({ status: 404 });

    expect(LogRocket.init).toHaveBeenCalledTimes(1);
    expect(LogRocket.identify).toHaveBeenCalledWith('user-dev-opt-in', {});
    expect(LogRocket.track).toHaveBeenCalledWith(
      '404_page_not_found',
      expect.objectContaining({ pathname: expect.any(String) }),
    );
    expect(LogRocket.captureException).toHaveBeenCalledTimes(1);
  });
});

describe('initTracking', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv('DEV', false);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('lazily loads and initializes LogRocket once in the browser', async () => {
    const tracking = await loadFreshTracking();
    await tracking.initTracking();
    await tracking.initTracking();
    expect(LogRocket.init).toHaveBeenCalledTimes(1);
    expect(LogRocket.init).toHaveBeenCalledWith('gruntt/d2-one-trick');
  });

  it('does not reject when LogRocket initialization fails and retries on later tracking calls', async () => {
    vi.mocked(LogRocket.init).mockImplementationOnce(() => {
      throw new Error('Chunk load failure');
    });

    const freshTracking = await loadFreshTracking();

    await expect(freshTracking.initTracking()).resolves.toBeUndefined();
    await freshTracking.trackUserSession({ id: 'user-retry' });

    expect(LogRocket.init).toHaveBeenCalledTimes(2);
    expect(LogRocket.identify).toHaveBeenCalledWith('user-retry', {});
  });
});

describe('trackUserSession', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv('DEV', false);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('keeps guest visits anonymous and never calls identify or startNewSession', async () => {
    const tracking = await loadFreshTracking();
    await tracking.trackUserSession(null);
    await tracking.trackUserSession(undefined);
    await tracking.trackUserSession({ id: '' });

    expect(LogRocket.identify).not.toHaveBeenCalled();
    expect(LogRocket.startNewSession).not.toHaveBeenCalled();
    expect(LogRocket.init).not.toHaveBeenCalled();
  });

  it('identifies user with LogRocket including name and profile traits when provided', async () => {
    const tracking = await loadFreshTracking();
    await tracking.trackUserSession({
      id: 'user-123',
      name: 'Guardian#1234',
      displayName: 'Guardian#1234',
      uniqueName: 'Guardian#1234',
      membershipId: 'mem-456',
      primaryMembershipId: 'prim-789',
    });

    expect(LogRocket.identify).toHaveBeenCalledWith('user-123', {
      name: 'Guardian#1234',
      displayName: 'Guardian#1234',
      uniqueName: 'Guardian#1234',
      membershipId: 'mem-456',
      primaryMembershipId: 'prim-789',
    });
  });

  it('omits undefined traits when calling LogRocket.identify', async () => {
    const tracking = await loadFreshTracking();
    await tracking.trackUserSession({
      id: 'user-456',
    });

    expect(LogRocket.identify).toHaveBeenCalledWith('user-456', {});
  });

  it('updates traits for the same signed-in user without starting a new session', async () => {
    const tracking = await loadFreshTracking();
    await tracking.trackUserSession({ id: 'user-123' });
    await tracking.trackUserSession({
      id: 'user-123',
      displayName: 'Guardian#1234',
    });

    expect(LogRocket.startNewSession).not.toHaveBeenCalled();
    expect(LogRocket.identify).toHaveBeenNthCalledWith(1, 'user-123', {});
    expect(LogRocket.identify).toHaveBeenNthCalledWith(2, 'user-123', {
      displayName: 'Guardian#1234',
    });
  });

  it('starts a new anonymous session once on logout after an identified session', async () => {
    const tracking = await loadFreshTracking();
    await tracking.trackUserSession({ id: 'user-123' });
    vi.clearAllMocks();

    await tracking.trackUserSession(null);
    await tracking.trackUserSession(undefined);

    expect(LogRocket.startNewSession).toHaveBeenCalledTimes(1);
    expect(LogRocket.identify).not.toHaveBeenCalled();
  });

  it('starts a new session when switching directly to a different signed-in user', async () => {
    const tracking = await loadFreshTracking();
    await tracking.trackUserSession({ id: 'user-123' });
    vi.clearAllMocks();

    await tracking.trackUserSession({ id: 'user-456' });

    expect(LogRocket.startNewSession).toHaveBeenCalledTimes(1);
    expect(LogRocket.identify).toHaveBeenCalledWith('user-456', {});
  });
});

describe('trackError', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv('DEV', false);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('tracks 404 event and captures exception with LogRocket', async () => {
    const tracking = await loadFreshTracking();
    const error404 = { status: 404 };
    await tracking.trackError(error404);

    expect(LogRocket.track).toHaveBeenCalledWith(
      '404_page_not_found',
      expect.objectContaining({
        pathname: expect.any(String),
      }),
    );
    expect(LogRocket.captureException).toHaveBeenCalled();
  });
});

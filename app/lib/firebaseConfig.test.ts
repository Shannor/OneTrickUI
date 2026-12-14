import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mockInitializeApp = vi.fn((_options: unknown, _name?: string) => ({
  name: 'mock-app',
}));
const mockGetFirestore = vi.fn((_app: unknown, _databaseId: string) => ({
  type: 'mock-firestore',
}));
const mockDoc = vi.fn((_db: unknown, collection: string, id: string) => ({
  collection,
  id,
}));
const mockOnSnapshot = vi.fn();
const mockConnectFirestoreEmulator = vi.fn();

vi.mock('firebase/app', () => ({
  initializeApp: mockInitializeApp,
}));

vi.mock('firebase/firestore', () => ({
  connectFirestoreEmulator: mockConnectFirestoreEmulator,
  getFirestore: mockGetFirestore,
  doc: mockDoc,
  onSnapshot: mockOnSnapshot,
}));

describe('getFirestoreDb', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
  });

  afterEach(() => vi.unstubAllEnvs());

  it('does not initialize Firebase on module import and caches the Firestore instance on first call', async () => {
    const { getFirestoreDb } = await import('./firebaseConfig');

    expect(mockInitializeApp).not.toHaveBeenCalled();
    expect(mockGetFirestore).not.toHaveBeenCalled();

    const first = await getFirestoreDb();
    const second = await getFirestoreDb();

    expect(first).toBe(second);
    expect(mockInitializeApp).toHaveBeenCalledTimes(1);
    expect(mockGetFirestore).toHaveBeenCalledExactlyOnceWith(
      { name: 'mock-app' },
      '(default)',
    );
    expect(mockConnectFirestoreEmulator).not.toHaveBeenCalled();
  });

  it('connects once to the configured emulator in development', async () => {
    vi.stubEnv('DEV', true);
    vi.stubEnv('VITE_FIRESTORE_EMULATOR_HOST', '127.0.0.1:18655');
    const { getFirestoreDb } = await import('./firebaseConfig');

    const db = await getFirestoreDb();
    await getFirestoreDb();

    expect(mockConnectFirestoreEmulator).toHaveBeenCalledExactlyOnceWith(
      db,
      '127.0.0.1',
      18655,
    );
  });

  it('ignores the emulator address for production builds', async () => {
    vi.stubEnv('DEV', false);
    vi.stubEnv('VITE_FIRESTORE_EMULATOR_HOST', '127.0.0.1:18655');
    const { getFirestoreDb } = await import('./firebaseConfig');

    await getFirestoreDb();

    expect(mockConnectFirestoreEmulator).not.toHaveBeenCalled();
  });
});

describe('subscribeToDocument', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
  });

  it('lazily loads Firestore, forwards snapshot data to onData, and unsubscribes cleanly', async () => {
    const mockFirestoreUnsubscribe = vi.fn();
    let capturedNext: ((snapshot: { data: () => unknown }) => void) | undefined;

    mockOnSnapshot.mockImplementationOnce((_docRef, next) => {
      capturedNext = next;
      return mockFirestoreUnsubscribe;
    });

    const { subscribeToDocument } = await import('./firebaseConfig');
    const onData = vi.fn();
    const unsubscribe = subscribeToDocument('sessions', 'session-123', {
      databaseId: 'sbx-ot-76',
      onData,
    });

    await vi.waitFor(() => {
      expect(mockOnSnapshot).toHaveBeenCalledTimes(1);
    });

    expect(mockGetFirestore).toHaveBeenCalledExactlyOnceWith(
      { name: 'mock-app' },
      'sbx-ot-76',
    );
    expect(mockDoc).toHaveBeenCalledWith(
      { type: 'mock-firestore' },
      'sessions',
      'session-123',
    );

    capturedNext!({ data: () => ({ id: 'session-123', status: 'pending' }) });
    expect(onData).toHaveBeenCalledWith({
      id: 'session-123',
      status: 'pending',
    });

    unsubscribe();
    expect(mockFirestoreUnsubscribe).toHaveBeenCalledTimes(1);
  });

  it('keeps equally named databases in different preview projects separate', async () => {
    const { subscribeToDocument } = await import('./firebaseConfig');
    const first = {
      projectId: 'preview-one',
      apiKey: 'web-key-one',
      appId: '1:123:web:abc',
    };
    const second = {
      projectId: 'preview-two',
      apiKey: 'web-key-two',
      appId: '1:456:web:def',
    };
    for (const [index, previewConfig] of [first, second, first].entries()) {
      subscribeToDocument('sessions', 'session-123', {
        databaseId: 'sandbox',
        previewConfig,
        onData: vi.fn(),
      });
      await vi.waitFor(() =>
        expect(mockOnSnapshot).toHaveBeenCalledTimes(index + 1),
      );
    }
    expect(mockInitializeApp).toHaveBeenCalledTimes(2);
    expect(mockInitializeApp).toHaveBeenCalledWith(first, expect.any(String));
    expect(mockInitializeApp).toHaveBeenCalledWith(second, expect.any(String));
    expect(mockInitializeApp.mock.calls[0]?.[1]).not.toBe(
      mockInitializeApp.mock.calls[1]?.[1],
    );
    expect(mockGetFirestore.mock.calls).toEqual([
      [{ name: 'mock-app' }, 'sandbox'],
      [{ name: 'mock-app' }, 'sandbox'],
    ]);
  });

  it('does not attach onSnapshot if unsubscribed before Firestore finishes loading', async () => {
    const { subscribeToDocument } = await import('./firebaseConfig');
    const unsubscribe = subscribeToDocument('sessions', 'session-cancelled', {
      onData: vi.fn(),
    });

    unsubscribe();
    await Promise.resolve();
    await Promise.resolve();

    expect(mockOnSnapshot).not.toHaveBeenCalled();
  });

  it('forwards both listener errors and initialization errors to onError', async () => {
    let capturedError: ((error: unknown) => void) | undefined;
    mockOnSnapshot.mockImplementationOnce((_docRef, _next, onError) => {
      capturedError = onError;
      return vi.fn();
    });

    const { subscribeToDocument } = await import('./firebaseConfig');
    const onError = vi.fn();
    subscribeToDocument('sessions', 'session-err', {
      onData: vi.fn(),
      onError,
    });

    await vi.waitFor(() => {
      expect(capturedError).toBeDefined();
    });

    const snapshotError = new Error('Connection lost');
    capturedError!(snapshotError);
    expect(onError).toHaveBeenCalledWith(snapshotError);

    vi.resetModules();
    mockInitializeApp.mockImplementationOnce(() => {
      throw new Error('Firebase init failed');
    });

    const fresh = await import('./firebaseConfig');
    const onInitError = vi.fn();
    fresh.subscribeToDocument('sessions', 'session-init-err', {
      onData: vi.fn(),
      onError: onInitError,
    });

    await vi.waitFor(() => {
      expect(onInitError).toHaveBeenCalledWith(
        expect.objectContaining({ message: 'Firebase init failed' }),
      );
    });
  });
});

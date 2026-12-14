import { log } from 'evlog';
import type { DocumentData, Firestore } from 'firebase/firestore';

const firebaseConfig = {
  apiKey: 'AIzaSyA6SF9UbC3df_PWgERiwrfzOF2h3tJDXe8',
  authDomain: 'gruntt-destiny.firebaseapp.com',
  projectId: 'gruntt-destiny',
  storageBucket: 'gruntt-destiny.firebasestorage.app',
  messagingSenderId: '63827765203',
  appId: '1:63827765203:web:7bd098550dcb2140d6f126',
  measurementId: 'G-EQN0Y59J6B',
};

export interface PreviewFirebaseConfig {
  projectId: string;
  apiKey: string;
  appId: string;
}

type FirestoreModule = typeof import('firebase/firestore');

interface LoadedFirestoreClient {
  db: Firestore;
  doc: FirestoreModule['doc'];
  onSnapshot: FirestoreModule['onSnapshot'];
}

const firestoreClients = new Map<string, Promise<LoadedFirestoreClient>>();

function loadFirestoreClient(
  databaseId = '(default)',
  previewConfig?: PreviewFirebaseConfig,
): Promise<LoadedFirestoreClient> {
  const appName = previewConfig
    ? JSON.stringify([
        previewConfig.projectId,
        previewConfig.apiKey,
        previewConfig.appId,
      ])
    : undefined;
  const cacheKey = JSON.stringify([appName, databaseId]);
  const cachedClient = firestoreClients.get(cacheKey);
  if (cachedClient) {
    return cachedClient;
  }

  const client = Promise.all([
    import('firebase/app'),
    import('firebase/firestore'),
  ])
    .then(
      ([
        { initializeApp },
        { connectFirestoreEmulator, getFirestore, doc, onSnapshot },
      ]) => {
        const app = previewConfig
          ? initializeApp(previewConfig, appName)
          : initializeApp(firebaseConfig);
        const db = getFirestore(app, databaseId);
        const emulator =
          import.meta.env.DEV && import.meta.env.VITE_FIRESTORE_EMULATOR_HOST;
        if (emulator) {
          const { hostname, port } = new URL(`http://${emulator}`);
          connectFirestoreEmulator(db, hostname, Number(port || 8081));
        }
        return { db, doc, onSnapshot };
      },
    )
    .catch((error) => {
      firestoreClients.delete(cacheKey);
      throw error;
    });

  firestoreClients.set(cacheKey, client);
  return client;
}

export function getFirestoreDb(): Promise<Firestore> {
  return loadFirestoreClient().then(({ db }) => db);
}

export interface DocumentSubscriptionCallbacks<T = DocumentData> {
  databaseId?: string;
  previewConfig?: PreviewFirebaseConfig;
  onData: (data: T | undefined) => void;
  onError?: (error: unknown) => void;
}

export function subscribeToDocument<T = DocumentData>(
  collectionName: string,
  documentId: string,
  callbacks: DocumentSubscriptionCallbacks<T>,
): () => void {
  let cancelled = false;
  let unsubscribe: (() => void) | undefined;

  const reportError = (error: unknown) => {
    if (callbacks.onError) {
      callbacks.onError(error);
      return;
    }
    log.error({
      action: 'firestore.subscription_error',
      message: 'Firestore document subscription error',
      collection: collectionName,
      documentId,
      error: error instanceof Error ? error.message : String(error),
    });
  };

  loadFirestoreClient(callbacks.databaseId, callbacks.previewConfig)
    .then(({ db, doc, onSnapshot }) => {
      if (cancelled) {
        return;
      }
      unsubscribe = onSnapshot(
        doc(db, collectionName, documentId),
        (snapshot) => {
          callbacks.onData(snapshot.data() as T | undefined);
        },
        reportError,
      );
    })
    .catch((error) => {
      if (cancelled) {
        return;
      }
      reportError(error);
    });

  return () => {
    cancelled = true;
    unsubscribe?.();
  };
}

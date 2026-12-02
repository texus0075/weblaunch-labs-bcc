import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  connectAuthEmulator,
  browserLocalPersistence,
  setPersistence,
  type Auth,
} from 'firebase/auth';
import {
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  connectFirestoreEmulator,
  type Firestore,
} from 'firebase/firestore';
import { getRemoteConfig, fetchAndActivate, getValue, type RemoteConfig } from 'firebase/remote-config';
import { getStorage, connectStorageEmulator, type FirebaseStorage } from 'firebase/storage';
import { getAnalytics, isSupported as isAnalyticsSupported, logEvent, type Analytics } from 'firebase/analytics';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID,
};

export const FIREBASE_DATABASE_ID = import.meta.env.VITE_FIREBASE_DATABASE_ID || '(default)';

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.appId
);

let app: FirebaseApp;
if (getApps().length > 0) {
  app = getApps()[0];
} else {
  app = initializeApp(firebaseConfig);
}

const auth: Auth = getAuth(app);
setPersistence(auth, browserLocalPersistence).catch(() => {
  // Ignore persistence errors in restricted browser modes
});

const googleProvider = new GoogleAuthProvider();
googleProvider.addScope('email');
googleProvider.addScope('profile');
googleProvider.setCustomParameters({ prompt: 'select_account' });

let db: Firestore;
try {
  db = initializeFirestore(
    app,
    {
      localCache: persistentLocalCache({
        tabManager: persistentMultipleTabManager(),
      }),
    },
    FIREBASE_DATABASE_ID
  );
} catch {
  db = getFirestore(app, FIREBASE_DATABASE_ID);
}

let storage: FirebaseStorage | null = null;
try {
  if (firebaseConfig.storageBucket) {
    storage = getStorage(app);
  }
} catch {
  storage = null;
}

if (import.meta.env.VITE_USE_FIREBASE_EMULATORS === 'true' && typeof window !== 'undefined') {
  const host = window.location.hostname || '127.0.0.1';
  try {
    connectAuthEmulator(auth, `http://${host}:9099`, { disableWarnings: true });
    connectFirestoreEmulator(db, host, 8080);
    if (storage) connectStorageEmulator(storage, host, 9199);
  } catch {
    // Emulators may already be connected across HMR updates
  }
}

let remoteConfig: RemoteConfig | null = null;
if (
  typeof window !== 'undefined' &&
  isFirebaseConfigured &&
  import.meta.env.VITE_ENABLE_REMOTE_CONFIG === 'true'
) {
  try {
    remoteConfig = getRemoteConfig(app);
    remoteConfig.settings.minimumFetchIntervalMillis = 1000 * 60 * 30;
    remoteConfig.defaultConfig = {
      app_announcement: '',
      max_firestore_audio_kb: 650,
      support_whatsapp_prefix: 'https://wa.me/',
      enable_cloud_storage_uploads: false,
    };
  } catch {
    remoteConfig = null;
  }
}

let analyticsInstance: Analytics | null = null;
if (typeof window !== 'undefined' && isFirebaseConfigured && firebaseConfig.measurementId) {
  isAnalyticsSupported()
    .then((supported) => {
      if (supported) {
        analyticsInstance = getAnalytics(app);
      }
    })
    .catch(() => {});
}

export async function loadRemoteWorkspaceFlags(): Promise<{
  announcement: string;
  maxAudioKb: number;
  enableCloudStorageUploads: boolean;
}> {
  if (!remoteConfig) {
    return {
      announcement: '',
      maxAudioKb: 650,
      enableCloudStorageUploads: false,
    };
  }
  try {
    await fetchAndActivate(remoteConfig);
    return {
      announcement: getValue(remoteConfig, 'app_announcement').asString(),
      maxAudioKb: getValue(remoteConfig, 'max_firestore_audio_kb').asNumber() || 650,
      enableCloudStorageUploads: getValue(remoteConfig, 'enable_cloud_storage_uploads').asBoolean(),
    };
  } catch {
    return {
      announcement: '',
      maxAudioKb: 650,
      enableCloudStorageUploads: false,
    };
  }
}

export function trackAppEvent(eventName: string, params?: Record<string, string | number | boolean>) {
  if (!analyticsInstance) return;
  try {
    logEvent(analyticsInstance, eventName, params);
  } catch {
    // Analytics must never interrupt CRM operations
  }
}

export { app, auth, db, storage, googleProvider, remoteConfig };

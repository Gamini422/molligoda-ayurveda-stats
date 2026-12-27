import { getApp, getApps, initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getDatabase } from 'firebase/database';

/**
 * Centralized Firebase configuration (Phase 2).
 * All values MUST come from Vite environment variables (.env.local / Netlify env).
 * Never hardcode API keys or database secrets here.
 */
const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY?.trim() || '',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN?.trim() || '',
  databaseURL: import.meta.env.VITE_FIREBASE_DATABASE_URL?.trim() || '',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID?.trim() || '',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET?.trim() || '',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID?.trim() || '',
  appId: import.meta.env.VITE_FIREBASE_APP_ID?.trim() || '',
};

const REQUIRED_ENV_MAP = [
  ['VITE_FIREBASE_API_KEY', firebaseConfig.apiKey],
  ['VITE_FIREBASE_AUTH_DOMAIN', firebaseConfig.authDomain],
  ['VITE_FIREBASE_DATABASE_URL', firebaseConfig.databaseURL],
  ['VITE_FIREBASE_PROJECT_ID', firebaseConfig.projectId],
];

const missingKeys = REQUIRED_ENV_MAP.filter(([, value]) => !value).map(([key]) => key);

export const isFirebaseConfigured = missingKeys.length === 0;

/**
 * Safe non-secret metadata for UI diagnostics (no API keys exposed).
 */
export const firebaseConfigStatus = {
  isConfigured: isFirebaseConfigured,
  missingKeys,
  projectId: firebaseConfig.projectId || null,
  databaseURL: firebaseConfig.databaseURL || null,
  authDomain: firebaseConfig.authDomain || null,
};

/**
 * Centralized Realtime Database paths.
 * Primary DB: Firebase Realtime Database (Firestore is not used in this app).
 * HOSPITAL_DATA preserves full backward compatibility with the legacy single-file app.
 */
export const DB_PATHS = {
  HOSPITAL_DATA: 'molligoda_hospital_data',
  USERS: 'users',
  ACCESS_REQUESTS: 'accessRequests',
  PRESENCE: 'presence',
  MODULE_LOCKS: 'moduleLocks',
  ADMINS: 'admins',
};

let app = null;
let auth = null;
let db = null;
let initError = null;

if (isFirebaseConfigured) {
  try {
    app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
    auth = getAuth(app);
    db = getDatabase(app);
  } catch (err) {
    initError = err?.message || 'Failed to initialize Firebase SDK.';
    console.error('Firebase initialization error:', err);
  }
}

export const firebaseInitError = initError;
export { app, auth, db };

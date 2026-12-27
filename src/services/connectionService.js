import { get, onValue, ref } from 'firebase/database';
import {
  DB_PATHS,
  auth,
  db,
  firebaseConfigStatus,
  firebaseInitError,
  isFirebaseConfigured,
} from '../config/firebase.js';

/**
 * Returns non-secret status about local Firebase env configuration and SDK init.
 */
export function getFirebaseSetupSummary() {
  return {
    ...firebaseConfigStatus,
    authReady: Boolean(auth),
    dbReady: Boolean(db),
    initError: firebaseInitError,
  };
}

/**
 * Subscribes to Firebase Realtime Database `.info/connected` live socket status.
 * Calls callback with: 'connected' | 'disconnected' | 'unconfigured' | 'error'
 * Returns an unsubscribe function.
 */
export function subscribeToConnectionState(callback) {
  if (!isFirebaseConfigured || !db) {
    callback('unconfigured');
    return () => {};
  }

  try {
    const connectedRef = ref(db, '.info/connected');
    return onValue(
      connectedRef,
      (snapshot) => {
        callback(snapshot.val() === true ? 'connected' : 'disconnected');
      },
      (err) => {
        console.error('Connection listener error:', err);
        callback('error');
      }
    );
  } catch (err) {
    console.error('Failed to subscribe to .info/connected:', err);
    callback('error');
    return () => {};
  }
}

/**
 * Performs a safe, read-only health check against the legacy `/molligoda_hospital_data` node.
 * Does NOT modify or overwrite any existing database records.
 */
export async function checkHospitalDataHealth() {
  if (!isFirebaseConfigured || !db) {
    return {
      ok: false,
      latencyMs: null,
      hasLegacyData: false,
      summary: null,
      errorCode: 'NOT_CONFIGURED',
      error: firebaseInitError || 'Missing required VITE_FIREBASE_* environment variables.',
    };
  }

  const start = performance.now();

  try {
    const snapshot = await get(ref(db, DB_PATHS.HOSPITAL_DATA));
    const latencyMs = Math.round(performance.now() - start);

    if (!snapshot.exists()) {
      return {
        ok: true,
        latencyMs,
        hasLegacyData: false,
        summary: {
          clinics: 0,
          records: 0,
          wardRecords: 0,
          pkRecords: 0,
          updatedAt: null,
        },
        errorCode: null,
        error: null,
      };
    }

    const data = snapshot.val() || {};
    return {
      ok: true,
      latencyMs,
      hasLegacyData: true,
      summary: {
        clinics: Array.isArray(data.clinics) ? data.clinics.length : 0,
        records: Array.isArray(data.records) ? data.records.length : 0,
        wardRecords: Array.isArray(data.wardRecords) ? data.wardRecords.length : 0,
        pkRecords: Array.isArray(data.pkRecords) ? data.pkRecords.length : 0,
        updatedAt: data.updatedAt || null,
      },
      errorCode: null,
      error: null,
    };
  } catch (err) {
    const latencyMs = Math.round(performance.now() - start);
    const code = err?.code || 'READ_FAILED';
    const message = err?.message || 'Unable to read from Realtime Database.';
    return {
      ok: false,
      latencyMs,
      hasLegacyData: false,
      summary: null,
      errorCode: code,
      error: message,
    };
  }
}

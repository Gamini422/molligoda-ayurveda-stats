import { onValue, ref, update } from 'firebase/database';
import { DB_PATHS, db, isFirebaseConfigured } from '../config/firebase.js';

export const MODULE_META = {
  opd: {
    key: 'opd',
    labelSi: 'බාහිර රෝගී අංශය සහ සායන',
    labelEn: 'OPD & Clinics',
    path: '/opd',
    icon: 'fa-stethoscope',
    accent: 'teal',
  },
  wards: {
    key: 'wards',
    labelSi: 'නේවාසික වාට්ටු (නොමිලේ)',
    labelEn: 'Inpatient Wards',
    path: '/wards',
    icon: 'fa-bed-pulse',
    accent: 'emerald',
  },
  panchakarma: {
    key: 'panchakarma',
    labelSi: 'පංචකර්ම ඒකකය (ගෙවන)',
    labelEn: 'Panchakarma Unit',
    path: '/panchakarma',
    icon: 'fa-spa',
    accent: 'amber',
  },
};

export const MODULE_KEYS = Object.keys(MODULE_META);

export function subscribeToModuleLocks(callback, onError) {
  if (!isFirebaseConfigured || !db) {
    callback({});
    return () => {};
  }

  const locksRef = ref(db, DB_PATHS.MODULE_LOCKS);
  return onValue(
    locksRef,
    (snapshot) => {
      const val = snapshot.exists() ? snapshot.val() : {};
      callback(val || {});
    },
    (err) => {
      console.error('Module locks subscribe error:', err);
      if (onError) onError(err);
    }
  );
}

/**
 * Sets lock status for one module across all devices.
 */
export async function setModuleLock(moduleKey, locked, { updatedBy = '', reason = '' } = {}) {
  if (!isFirebaseConfigured || !db) {
    throw new Error('Firebase is not configured.');
  }
  if (!MODULE_META[moduleKey]) {
    throw new Error(`Unknown module key: ${moduleKey}`);
  }

  await update(ref(db, `${DB_PATHS.MODULE_LOCKS}/${moduleKey}`), {
    locked: Boolean(locked),
    reason: locked ? reason.trim() : '',
    updatedBy,
    updatedAt: new Date().toISOString(),
  });
}

/**
 * Locks or unlocks all three operational modules at once.
 */
export async function setAllModuleLocks(locked, { updatedBy = '', reason = '' } = {}) {
  if (!isFirebaseConfigured || !db) {
    throw new Error('Firebase is not configured.');
  }
  const nowIso = new Date().toISOString();
  const patch = {};
  MODULE_KEYS.forEach((key) => {
    patch[key] = {
      locked: Boolean(locked),
      reason: locked ? reason.trim() : '',
      updatedBy,
      updatedAt: nowIso,
    };
  });
  await update(ref(db, DB_PATHS.MODULE_LOCKS), patch);
}

import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
} from 'firebase/auth';
import { get, onValue, ref, set, update } from 'firebase/database';
import {
  DB_PATHS,
  auth,
  db,
  isFirebaseConfigured,
} from '../config/firebase.js';

export const DEFAULT_ALLOWED_MODULES = {
  opd: true,
  wards: true,
  panchakarma: true,
};

/**
 * Maps Firebase Auth / RTDB error codes to clear user-facing messages.
 */
export function mapAuthErrorMessage(err) {
  const code = err?.code || '';
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'වැරදි විද්‍යුත් තැපෑලක් හෝ මුරපදයකි (Invalid email or password).';
    case 'auth/email-already-in-use':
      return 'මෙම විද්‍යුත් තැපැල් ලිපිනය දැනටමත් ලියාපදිංචි කර ඇත (Email already in use).';
    case 'auth/weak-password':
      return 'මුරපදය අවම වශයෙන් අක්ෂර 6ක් විය යුතුය (Password must be at least 6 characters).';
    case 'auth/invalid-email':
      return 'වලංගු විද්‍යුත් තැපැල් ලිපිනයක් ඇතුළත් කරන්න (Invalid email address).';
    case 'auth/too-many-requests':
      return 'උත්සාහයන් වැඩියි. මද වේලාවකින් නැවත උත්සාහ කරන්න (Too many attempts).';
    case 'auth/network-request-failed':
      return 'අන්තර්ජාල සම්බන්ධතාවය පරීක්ෂා කරන්න (Network connection failed).';
    case 'auth/operation-not-allowed':
      return 'Firebase Console හි Email/Password sign-in සක්‍රීය කර නොමැත (Enable Email/Password in Firebase Auth).';
    case 'auth/configuration-not-found':
      return 'Firebase Authentication configuration සොයාගත නොහැක. Firebase Console → Authentication → Get started → Email/Password enable කර Authorized domains වල localhost සහ ඔබගේ domain එක ඇතුළත් කරන්න.';
    case 'PERMISSION_DENIED':
      return 'දත්ත ගබඩා අවසර ප්‍රතික්ෂේප විය (Realtime Database permission denied).';
    default:
      return err?.message || 'ක්‍රියාවලිය අසාර්ථක විය (Authentication error occurred).';
  }
}

function assertFirebaseReady() {
  if (!isFirebaseConfigured || !auth || !db) {
    throw new Error(
      'Firebase is not configured. Check your .env.local VITE_FIREBASE_* keys and restart Vite.'
    );
  }
}

export async function loginWithEmail(email, password) {
  assertFirebaseReady();
  const credential = await signInWithEmailAndPassword(auth, email.trim(), password);
  return credential.user;
}

export async function getAdminStatus(firebaseUser) {
  assertFirebaseReady();
  if (!firebaseUser) return false;

  try {
    const token = await firebaseUser.getIdTokenResult();
    if (token?.claims?.admin === true) return true;
  } catch (err) {
    console.warn('Unable to read Firebase Auth admin custom claim:', err);
  }

  try {
    const snap = await get(ref(db, `${DB_PATHS.ADMINS}/${firebaseUser.uid}`));
    return snap.exists() && snap.val() === true;
  } catch (err) {
    console.warn('Unable to read RTDB admin flag:', err);
    return false;
  }
}

/**
 * Registers a new Firebase Auth account and queues it for Admin approval.
 * Security rule: newly registered users ALWAYS start as role='staff', status='pending'.
 */
export async function registerAccessRequest({
  email,
  password,
  fullName,
  unit = 'opd',
  designation = '',
  legacyUsername = '',
}) {
  assertFirebaseReady();
  const cleanEmail = email.trim().toLowerCase();
  const cleanName = fullName.trim();
  const nowIso = new Date().toISOString();

  const credential = await createUserWithEmailAndPassword(auth, cleanEmail, password);
  const newUser = credential.user;

  if (cleanName) {
    await updateProfile(newUser, { displayName: cleanName });
  }

  const profilePayload = {
    uid: newUser.uid,
    email: cleanEmail,
    fullName: cleanName,
    designation: designation.trim(),
    requestedUnit: unit,
    role: 'staff',
    approved: false,
    status: 'pending',
    legacyUsername: legacyUsername.trim(),
    allowedModules: { ...DEFAULT_ALLOWED_MODULES },
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const requestPayload = {
    uid: newUser.uid,
    email: cleanEmail,
    fullName: cleanName,
    designation: designation.trim(),
    requestedUnit: unit,
    legacyUsername: legacyUsername.trim(),
    approved: false,
    status: 'pending',
    requestedAt: nowIso,
  };

  await set(ref(db, `${DB_PATHS.USERS}/${newUser.uid}`), profilePayload);
  await set(ref(db, `${DB_PATHS.ACCESS_REQUESTS}/${newUser.uid}`), requestPayload);

  return { user: newUser, profile: profilePayload };
}

export async function logoutUser() {
  if (!auth) return;
  await signOut(auth);
}

export async function sendUserPasswordReset(email) {
  assertFirebaseReady();
  await sendPasswordResetEmail(auth, email.trim());
}

export function subscribeToAuthChanges(callback) {
  if (!isFirebaseConfigured || !auth) {
    callback(null);
    return () => {};
  }
  return onAuthStateChanged(auth, callback);
}

/**
 * Subscribes live to a single user's profile node (`/users/{uid}`).
 * If the Auth user exists but has no RTDB profile yet, passes `null`.
 */
export function subscribeToUserProfile(uid, callback, onError) {
  if (!isFirebaseConfigured || !db || !uid) {
    callback(null);
    return () => {};
  }

  const profileRef = ref(db, `${DB_PATHS.USERS}/${uid}`);
  return onValue(
    profileRef,
    (snapshot) => {
      callback(snapshot.exists() ? snapshot.val() : null);
    },
    (err) => {
      console.error('User profile subscription error:', err);
      if (onError) onError(err);
    }
  );
}

export async function ensureUserProfileExists(firebaseUser) {
  assertFirebaseReady();
  const profileRef = ref(db, `${DB_PATHS.USERS}/${firebaseUser.uid}`);
  const snap = await get(profileRef);
  if (snap.exists()) return snap.val();

  const nowIso = new Date().toISOString();
  const fallbackProfile = {
    uid: firebaseUser.uid,
    email: (firebaseUser.email || '').toLowerCase(),
    fullName: firebaseUser.displayName || (firebaseUser.email || '').split('@')[0],
    designation: '',
    requestedUnit: 'opd',
    role: 'staff',
    approved: false,
    status: 'pending',
    allowedModules: { ...DEFAULT_ALLOWED_MODULES },
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  await set(profileRef, fallbackProfile);
  await set(ref(db, `${DB_PATHS.ACCESS_REQUESTS}/${firebaseUser.uid}`), {
    uid: firebaseUser.uid,
    email: fallbackProfile.email,
    fullName: fallbackProfile.fullName,
    designation: '',
    requestedUnit: 'opd',
    status: 'pending',
    requestedAt: nowIso,
  });

  return fallbackProfile;
}

/**
 * Admin: Live list of registration access requests.
 */
export function subscribeToAccessRequests(callback, onError) {
  if (!isFirebaseConfigured || !db) {
    callback([]);
    return () => {};
  }
  const reqRef = ref(db, DB_PATHS.ACCESS_REQUESTS);
  return onValue(
    reqRef,
    (snapshot) => {
      if (!snapshot.exists()) {
        callback([]);
        return;
      }
      const list = Object.values(snapshot.val() || {}).sort((a, b) =>
        String(b.requestedAt || '').localeCompare(String(a.requestedAt || ''))
      );
      callback(list);
    },
    (err) => {
      console.error('Access requests subscription error:', err);
      if (onError) onError(err);
    }
  );
}

/**
 * Admin: Live list of all registered users.
 */
export function subscribeToAllUsers(callback, onError) {
  if (!isFirebaseConfigured || !db) {
    callback([]);
    return () => {};
  }
  const usersRef = ref(db, DB_PATHS.USERS);
  return onValue(
    usersRef,
    (snapshot) => {
      if (!snapshot.exists()) {
        callback([]);
        return;
      }
      const list = Object.values(snapshot.val() || {}).sort((a, b) =>
        String(a.fullName || a.email || '').localeCompare(String(b.fullName || b.email || ''))
      );
      callback(list);
    },
    (err) => {
      console.error('All users subscription error:', err);
      if (onError) onError(err);
    }
  );
}

export async function approveAccessRequest(
  uid,
  { role = 'staff', allowedModules = DEFAULT_ALLOWED_MODULES, approvedBy = '' }
) {
  assertFirebaseReady();
  const nowIso = new Date().toISOString();
  await update(ref(db, `${DB_PATHS.USERS}/${uid}`), {
    role,
    approved: true,
    status: 'approved',
    allowedModules: {
      opd: Boolean(allowedModules.opd),
      wards: Boolean(allowedModules.wards),
      panchakarma: Boolean(allowedModules.panchakarma),
    },
    approvedBy,
    approvedAt: nowIso,
    updatedAt: nowIso,
  });

  await update(ref(db, `${DB_PATHS.ACCESS_REQUESTS}/${uid}`), {
    status: 'approved',
    reviewedBy: approvedBy,
    reviewedAt: nowIso,
  });
}

export async function rejectAccessRequest(uid, { reviewedBy = '', reason = '' } = {}) {
  assertFirebaseReady();
  const nowIso = new Date().toISOString();
  await update(ref(db, `${DB_PATHS.USERS}/${uid}`), {
    approved: false,
    status: 'rejected',
    rejectionReason: reason.trim(),
    updatedAt: nowIso,
  });

  await update(ref(db, `${DB_PATHS.ACCESS_REQUESTS}/${uid}`), {
    status: 'rejected',
    rejectionReason: reason.trim(),
    reviewedBy,
    reviewedAt: nowIso,
  });
}

export async function updateUserAccess(uid, { role, status, allowedModules }) {
  assertFirebaseReady();
  const patch = {
    updatedAt: new Date().toISOString(),
  };
  if (role !== undefined) patch.role = role;
  if (status !== undefined) patch.status = status;
  if (status !== undefined) patch.approved = status === 'approved';
  if (allowedModules !== undefined) {
    patch.allowedModules = {
      opd: Boolean(allowedModules.opd),
      wards: Boolean(allowedModules.wards),
      panchakarma: Boolean(allowedModules.panchakarma),
    };
  }
  await update(ref(db, `${DB_PATHS.USERS}/${uid}`), patch);
}

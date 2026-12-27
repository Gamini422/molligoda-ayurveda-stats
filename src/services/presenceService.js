import { onDisconnect, onValue, ref, remove, serverTimestamp, set, update } from 'firebase/database';
import { DB_PATHS, db, isFirebaseConfigured } from '../config/firebase.js';

export const HEARTBEAT_INTERVAL_MS = 30 * 1000; // 30 seconds
export const ACTIVE_WINDOW_MS = 90 * 1000; // consider online if seen within 90s

/**
 * Starts real-time presence tracking + heartbeat for the signed-in user.
 * Returns a cleanup function that stops the heartbeat and removes presence.
 */
export function startPresenceTracking(user, profile) {
  if (!isFirebaseConfigured || !db || !user?.uid) {
    return () => {};
  }

  const userPresenceRef = ref(db, `${DB_PATHS.PRESENCE}/${user.uid}`);
  const connectedRef = ref(db, '.info/connected');

  let stopped = false;

  const writeOnlinePayload = () => {
    if (stopped) return;
    set(userPresenceRef, {
      uid: user.uid,
      displayName: profile?.fullName || user.displayName || (user.email || '').split('@')[0],
      email: user.email || '',
      role: profile?.role || 'staff',
      online: true,
      lastSeen: serverTimestamp(),
    }).catch((err) => console.error('Presence write error:', err));
  };

  const sendHeartbeat = () => {
    if (stopped) return;
    update(userPresenceRef, {
      online: true,
      lastSeen: serverTimestamp(),
    }).catch((err) => console.error('Presence heartbeat error:', err));
  };

  const unsubConnected = onValue(connectedRef, (snap) => {
    if (stopped || snap.val() !== true) return;
    onDisconnect(userPresenceRef)
      .remove()
      .then(() => {
        writeOnlinePayload();
      })
      .catch((err) => console.error('onDisconnect setup error:', err));
  });

  const intervalId = window.setInterval(sendHeartbeat, HEARTBEAT_INTERVAL_MS);

  const handleVisibilityChange = () => {
    if (document.visibilityState === 'visible') {
      sendHeartbeat();
    }
  };
  document.addEventListener('visibilitychange', handleVisibilityChange);

  return () => {
    stopped = true;
    window.clearInterval(intervalId);
    document.removeEventListener('visibilitychange', handleVisibilityChange);
    unsubConnected();
    remove(userPresenceRef).catch(() => {});
  };
}

/**
 * Subscribes to active online users based on `online === true` and `lastSeen` window.
 * Calls callback with `{ onlineCount, onlineUsers }`.
 */
export function subscribeToOnlineUsers(callback) {
  if (!isFirebaseConfigured || !db) {
    callback({ onlineCount: 0, onlineUsers: [] });
    return () => {};
  }

  const presenceRef = ref(db, DB_PATHS.PRESENCE);
  let latestSnapshot = {};

  const computeAndEmit = () => {
    const now = Date.now();
    const active = Object.values(latestSnapshot || {})
      .filter((entry) => {
        if (!entry || entry.online !== true) return false;
        const lastSeenMs = Number(entry.lastSeen || 0);
        if (!lastSeenMs) return true; // right before server timestamp resolves
        return now - lastSeenMs <= ACTIVE_WINDOW_MS;
      })
      .sort((a, b) => Number(b.lastSeen || 0) - Number(a.lastSeen || 0));

    callback({
      onlineCount: active.length,
      onlineUsers: active,
    });
  };

  const unsub = onValue(
    presenceRef,
    (snapshot) => {
      latestSnapshot = snapshot.exists() ? snapshot.val() : {};
      computeAndEmit();
    },
    (err) => {
      console.error('Presence subscribe error:', err);
      callback({ onlineCount: 0, onlineUsers: [] });
    }
  );

  // Re-evaluate stale heartbeats every 30s even if no new RTDB event arrives
  const pruneId = window.setInterval(computeAndEmit, HEARTBEAT_INTERVAL_MS);

  return () => {
    window.clearInterval(pruneId);
    unsub();
  };
}

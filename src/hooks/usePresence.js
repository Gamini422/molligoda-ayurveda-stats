import { useEffect, useState } from 'react';
import { useAuth } from './useAuth.js';
import { startPresenceTracking, subscribeToOnlineUsers } from '../services/presenceService.js';

/**
 * Tracks the current user's live heartbeat AND subscribes to active online users.
 */
export function usePresence() {
  const { user, profile, isApproved } = useAuth();
  const [state, setState] = useState({ onlineCount: 0, onlineUsers: [] });

  useEffect(() => {
    if (!isApproved || !user?.uid) {
      setState({ onlineCount: 0, onlineUsers: [] });
      return () => {};
    }

    const stopTracking = startPresenceTracking(user, profile);
    const unsubList = subscribeToOnlineUsers(setState);

    return () => {
      stopTracking();
      unsubList();
    };
  }, [isApproved, user, profile?.fullName, profile?.role]);

  return state;
}

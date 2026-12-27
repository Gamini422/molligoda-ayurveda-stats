import { createContext, useCallback, useEffect, useMemo, useState } from 'react';
import { isFirebaseConfigured } from '../config/firebase.js';
import {
  DEFAULT_ALLOWED_MODULES,
  loginWithEmail,
  logoutUser,
  mapAuthErrorMessage,
  registerAccessRequest,
  getAdminStatus,
  sendUserPasswordReset,
  subscribeToAuthChanges,
  subscribeToUserProfile,
} from '../services/authService.js';

export const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [authLoading, setAuthLoading] = useState(isFirebaseConfigured);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileError, setProfileError] = useState(null);
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    if (!isFirebaseConfigured) {
      setAuthLoading(false);
      return () => {};
    }

    let unsubscribeProfile = () => {};

    const unsubscribeAuth = subscribeToAuthChanges((firebaseUser) => {
      unsubscribeProfile();
      setProfileError(null);

      if (!firebaseUser) {
        setUser(null);
        setProfile(null);
        setIsAdmin(false);
        setProfileLoading(false);
        setAuthLoading(false);
        return;
      }

      setUser(firebaseUser);
      setIsAdmin(false);
      setProfileLoading(true);
      setAuthLoading(false);

      unsubscribeProfile = subscribeToUserProfile(
        firebaseUser.uid,
        (nextProfile) => {
          setProfile(nextProfile);
          setProfileLoading(false);
          setIsAdmin(
            nextProfile?.role === 'admin' ||
              nextProfile?.isAdmin === true
          );
          getAdminStatus(firebaseUser)
            .then((adminFromFirebase) => {
              setIsAdmin(
                adminFromFirebase ||
                  nextProfile?.role === 'admin' ||
                  nextProfile?.isAdmin === true
              );
            })
            .catch(() => {
              setIsAdmin(nextProfile?.role === 'admin' || nextProfile?.isAdmin === true);
            });
        },
        (err) => {
          setProfileError(mapAuthErrorMessage(err));
          setProfileLoading(false);
        }
      );
    });

    return () => {
      unsubscribeAuth();
      unsubscribeProfile();
    };
  }, []);

  const login = useCallback(async (email, password) => {
    return loginWithEmail(email, password);
  }, []);

  const register = useCallback(async (payload) => {
    return registerAccessRequest(payload);
  }, []);

  const logout = useCallback(async () => {
    await logoutUser();
  }, []);

  const resetPassword = useCallback(async (email) => {
    await sendUserPasswordReset(email);
  }, []);

  const value = useMemo(() => {
    const status = profile?.status || (profile?.approved === true ? 'approved' : null) || (user && !profileLoading ? 'pending' : null);
    const isAuthenticated = Boolean(user);
    const isApproved = isAuthenticated && (profile?.approved === true || status === 'approved');
    const isPending = isAuthenticated && !isApproved && (profile?.approved === false || status === 'pending');
    const isDisabled =
      isAuthenticated && (status === 'disabled' || status === 'rejected');
    const allowedModules = profile?.allowedModules || DEFAULT_ALLOWED_MODULES;

    return {
      user,
      profile,
      loading: authLoading || profileLoading,
      profileError,
      configReady: isFirebaseConfigured,
      isAuthenticated,
      isApproved,
      isPending,
      isDisabled,
      isAdmin: isApproved && isAdmin,
      allowedModules,
      login,
      register,
      logout,
      resetPassword,
    };
  }, [user, profile, isAdmin, authLoading, profileLoading, profileError, login, register, logout, resetPassword]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

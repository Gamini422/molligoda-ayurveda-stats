import { useCallback, useEffect, useState } from 'react';
import {
  setAllModuleLocks,
  setModuleLock,
  subscribeToModuleLocks,
} from '../services/locksService.js';

/**
 * Live cross-device temporary lock state for OPD, Wards, and Panchakarma modules.
 */
export function useModuleLocks() {
  const [locks, setLocks] = useState({});
  const [loadingLocks, setLoadingLocks] = useState(true);
  const [lockError, setLockError] = useState(null);

  useEffect(() => {
    const unsub = subscribeToModuleLocks(
      (data) => {
        setLocks(data || {});
        setLoadingLocks(false);
        setLockError(null);
      },
      (err) => {
        setLockError(err?.message || 'Unable to load module locks.');
        setLoadingLocks(false);
      }
    );
    return unsub;
  }, []);

  const isModuleLocked = useCallback(
    (moduleKey) => Boolean(locks?.[moduleKey]?.locked),
    [locks]
  );

  const getLockInfo = useCallback(
    (moduleKey) => locks?.[moduleKey] || { locked: false, reason: '', updatedBy: '', updatedAt: null },
    [locks]
  );

  const toggleLock = useCallback(async (moduleKey, locked, meta = {}) => {
    await setModuleLock(moduleKey, locked, meta);
  }, []);

  const toggleAllLocks = useCallback(async (locked, meta = {}) => {
    await setAllModuleLocks(locked, meta);
  }, []);

  return {
    locks,
    loadingLocks,
    lockError,
    isModuleLocked,
    getLockInfo,
    toggleLock,
    toggleAllLocks,
  };
}

import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../hooks/useAuth.js';
import { useModuleLocks } from '../hooks/useModuleLocks.js';
import {
  DEFAULT_ALLOWED_MODULES,
  approveAccessRequest,
  mapAuthErrorMessage,
  rejectAccessRequest,
  sendUserPasswordReset,
  subscribeToAccessRequests,
  subscribeToAllUsers,
  updateUserAccess,
} from '../services/authService.js';
import { MODULE_KEYS, MODULE_META } from '../services/locksService.js';
import ConfirmModal from '../components/ConfirmModal.jsx';
import { subscribeToHospitalData, saveHospitalData } from '../services/statsService.js';
import { DEFAULT_PK_SETTINGS } from '../utils/constants.js';
import { hashClinicPin } from '../utils/pinHash.js';

const MODULE_OPTIONS = [
  { key: 'opd', label: 'OPD & Clinics' },
  { key: 'wards', label: 'Inpatient Wards' },
  { key: 'panchakarma', label: 'Panchakarma' },
];

export default function AdminPage() {
  const { user } = useAuth();
  const { locks, toggleLock, toggleAllLocks } = useModuleLocks();

  const [activeTab, setActiveTab] = useState('locks'); // 'locks' | 'queue' | 'users' | 'pricing' | 'clinics'
  const [requests, setRequests] = useState([]);
  const [users, setUsers] = useState([]);
  const [hospitalData, setHospitalData] = useState(null);
  const [pkPricingDraft, setPkPricingDraft] = useState(null);
  const [newPkTreatment, setNewPkTreatment] = useState({
    name: '',
    localFee: 1200,
    localPkg3Fee: 3000,
    foreignFee: 3000,
    foreignPkg3Fee: 7500,
  });
  const [clinicsDraft, setClinicsDraft] = useState(null);
  const clinicsDraftDirtyRef = useRef(false);
  const [lockReason, setLockReason] = useState('');
  const [feedback, setFeedback] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [confirmState, setConfirmState] = useState(null);

  useEffect(() => {
    const unsubReq = subscribeToAccessRequests(setRequests, (err) =>
      setFeedback({ type: 'error', text: mapAuthErrorMessage(err) })
    );
    const unsubUsers = subscribeToAllUsers(setUsers, (err) =>
      setFeedback({ type: 'error', text: mapAuthErrorMessage(err) })
    );
    const unsubHospital = subscribeToHospitalData((nextData) => {
      setHospitalData(nextData);
      setClinicsDraft((previous) => {
        if (clinicsDraftDirtyRef.current) return previous;
        return (nextData.clinics || []).map((clinic) => ({
          ...clinic,
          active: clinic.active !== false,
          pin: '',
          legacyPin: clinic.pinHash ? '' : String(clinic.pin || ''),
        }));
      });
      setPkPricingDraft((previous) => {
        if (previous) return previous;
        return {
          ...DEFAULT_PK_SETTINGS,
          ...nextData.pkSettings,
          roomNames: [...(nextData.pkSettings?.roomNames || DEFAULT_PK_SETTINGS.roomNames)],
          treatments: (
            Array.isArray(nextData.pkSettings?.treatments) && nextData.pkSettings.treatments.length > 0
              ? nextData.pkSettings.treatments
              : DEFAULT_PK_SETTINGS.treatments
          ).map((t) => ({ ...t, enabled: t.enabled !== false })),
          rooms: (nextData.pkSettings?.rooms || DEFAULT_PK_SETTINGS.roomNames.map((name, index) => ({
            id: `room_${index + 1}`,
            name,
            enabled: true,
            localDaily: nextData.pkSettings?.roomChargeLocal || 2500,
            localPackage: (nextData.pkSettings?.roomChargeLocal || 2500) * 3,
            foreignDaily: nextData.pkSettings?.roomChargeForeign || 6000,
            foreignPackage: (nextData.pkSettings?.roomChargeForeign || 6000) * 3,
          }))),
        };
      });
    }, (err) => setFeedback({ type: 'error', text: mapAuthErrorMessage(err) }));
    return () => {
      unsubReq();
      unsubUsers();
      unsubHospital();
    };
  }, []);

  const pendingRequests = (() => {
    const byUid = new Map();
    users
      .filter((u) => u.approved === false || u.status === 'pending')
      .forEach((u) => byUid.set(u.uid, u));
    requests
      .filter((r) => r.status === 'pending')
      .forEach((r) => {
        if (!byUid.has(r.uid)) byUid.set(r.uid, r);
      });
    return Array.from(byUid.values());
  })();

  function flash(type, text) {
    setFeedback({ type, text });
    setTimeout(() => {
      setFeedback((prev) => (prev?.text === text ? null : prev));
    }, 4500);
  }

  function updateClinic(index, patch) {
    clinicsDraftDirtyRef.current = true;
    setClinicsDraft((previous) =>
      previous.map((clinic, i) => (i === index ? { ...clinic, ...patch } : clinic))
    );
  }

  function addClinic() {
    clinicsDraftDirtyRef.current = true;
    setClinicsDraft((previous) => [
      ...previous,
      {
        id: `c_${Date.now()}`,
        name: '',
        nameEn: '',
        pin: '1234',
        doctor: '',
        schedule: '',
        active: true,
      },
    ]);
  }

  async function handleSaveClinics() {
    if (!hospitalData || !clinicsDraft) return;
    const invalid = clinicsDraft.find((clinic) => !String(clinic.name || '').trim());
    if (invalid) {
      flash('error', 'Every clinic must have a Sinhala clinic name.');
      return;
    }
    const invalidPin = clinicsDraft.find(
      (clinic) =>
        clinic.pin &&
        !/^\d{4}$/.test(String(clinic.pin))
    );
    if (invalidPin) {
      flash('error', 'Clinic doctor PIN must be exactly 4 digits.');
      return;
    }
    setBusyId('clinics');
    try {
      const savedClinics = [];
      for (const clinic of clinicsDraft) {
        let pinHash = clinic.pinHash || '';
        if (clinic.pin) pinHash = await hashClinicPin(clinic.pin);
        savedClinics.push({
          ...clinic,
          active: clinic.active !== false,
          pin: pinHash ? undefined : String(clinic.legacyPin || clinic.pin || '1234'),
          pinHash: pinHash || undefined,
        });
      }
      const cleanClinics = savedClinics.map(({ pin, pinHash, legacyPin, ...clinic }) =>
        pinHash ? { ...clinic, pinHash } : { ...clinic, pin: pin || '1234' }
      );
      await saveHospitalData({
        ...hospitalData,
        clinics: cleanClinics,
      }, 'clinics');
      clinicsDraftDirtyRef.current = false;
      flash('success', 'Clinic management settings saved to Firebase.');
    } catch (err) {
      flash('error', mapAuthErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  }

  function addPkTreatment() {
    const name = String(newPkTreatment.name || '').trim();
    if (!name) {
      flash('error', 'ප්‍රතිකාරයේ නම අවශ්‍ය වේ.');
      return;
    }
    const duplicate = pkPricingDraft.treatments.some(
      (treatment) => String(treatment.name || '').trim().replace(/\s+/g, ' ').toLowerCase()
        === name.replace(/\s+/g, ' ').toLowerCase()
    );
    if (duplicate) {
      flash('error', 'මෙම ප්‍රතිකාරය දැනටමත් ලැයිස්තුවේ ඇත.');
      return;
    }
    setPkPricingDraft((previous) => ({
      ...previous,
      treatments: [
        ...previous.treatments,
        {
          id: `t_${Date.now()}`,
          name,
          enabled: true,
          localFee: Math.max(0, Number(newPkTreatment.localFee) || 0),
          localPkg3Fee: Math.max(0, Number(newPkTreatment.localPkg3Fee) || 0),
          foreignFee: Math.max(0, Number(newPkTreatment.foreignFee) || 0),
          foreignPkg3Fee: Math.max(0, Number(newPkTreatment.foreignPkg3Fee) || 0),
        },
      ],
    }));
    setNewPkTreatment({
      name: '',
      localFee: 1200,
      localPkg3Fee: 3000,
      foreignFee: 3000,
      foreignPkg3Fee: 7500,
    });
  }

  async function handleSavePkPricing() {
    if (!hospitalData || !pkPricingDraft) return;
    const invalidTreatment = pkPricingDraft.treatments.find((t) => t.enabled && !String(t.name || '').trim());
    if (invalidTreatment) {
      flash('error', 'Enabled treatment names cannot be blank.');
      return;
    }
    if (!/^\d{4}$/.test(String(pkPricingDraft.pin || '').trim())) {
      flash('error', 'Panchakarma PIN must be exactly 4 digits.');
      return;
    }
    if (
      String(pkPricingDraft.roomChargeLocal ?? '').trim() === '' ||
      String(pkPricingDraft.roomChargeForeign ?? '').trim() === ''
    ) {
      flash('error', 'Both daily room charges are required.');
      return;
    }
    setBusyId('pk_pricing');
    try {
      const roomChargeLocal = Math.max(0, Number(pkPricingDraft.roomChargeLocal));
      const roomChargeForeign = Math.max(0, Number(pkPricingDraft.roomChargeForeign));
      const sourceRooms = Array.isArray(pkPricingDraft.rooms) && pkPricingDraft.rooms.length > 0
        ? pkPricingDraft.rooms
        : DEFAULT_PK_SETTINGS.rooms;
      const syncedRooms = sourceRooms.map((room) => ({
        ...room,
        enabled: room.enabled !== false,
        localDaily: roomChargeLocal,
        localPackage: roomChargeLocal * 3,
        foreignDaily: roomChargeForeign,
        foreignPackage: roomChargeForeign * 3,
      }));
      const nextPkSettings = {
        ...hospitalData.pkSettings,
        ...pkPricingDraft,
        doctor: String(pkPricingDraft.doctor || '').trim(),
        pin: String(pkPricingDraft.pin || '').trim(),
        roomNames: syncedRooms.map((room) => room.name),
        roomChargeLocal,
        roomChargeForeign,
        treatments: pkPricingDraft.treatments.map((treatment) => ({
          ...treatment,
          localFee: Math.max(0, Number(treatment.localFee) || 0),
          localPkg3Fee: Math.max(0, Number(treatment.localPkg3Fee) || 0),
          foreignFee: Math.max(0, Number(treatment.foreignFee) || 0),
          foreignPkg3Fee: Math.max(0, Number(treatment.foreignPkg3Fee) || 0),
        })),
        rooms: syncedRooms,
      };
      await saveHospitalData({ ...hospitalData, pkSettings: nextPkSettings }, 'pkSettings');
      setPkPricingDraft(nextPkSettings);
      flash('success', 'Panchakarma pricing saved and synced to Firebase.');
    } catch (err) {
      flash('error', mapAuthErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  }

  async function handleToggleModuleLock(moduleKey, nextLocked) {
    setBusyId(`lock_${moduleKey}`);
    try {
      await toggleLock(moduleKey, nextLocked, {
        updatedBy: user?.email || user?.uid || 'admin',
        reason: nextLocked ? lockReason || 'Maintenance / Admin review' : '',
      });
      flash(
        'success',
        `${MODULE_META[moduleKey].labelEn} ${nextLocked ? 'LOCKED' : 'UNLOCKED'} across all devices.`
      );
    } catch (err) {
      flash('error', mapAuthErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  }

  async function handleBulkLock(nextLocked) {
    setBusyId('lock_all');
    try {
      await toggleAllLocks(nextLocked, {
        updatedBy: user?.email || user?.uid || 'admin',
        reason: nextLocked ? lockReason || 'Temporary system maintenance' : '',
      });
      flash(
        'success',
        `All modules ${nextLocked ? 'LOCKED' : 'UNLOCKED'} across all devices.`
      );
    } catch (err) {
      flash('error', mapAuthErrorMessage(err));
    } finally {
      setBusyId(null);
      setConfirmState(null);
    }
  }

  async function handleApprove(req, role = 'staff') {
    setBusyId(req.uid);
    try {
      await approveAccessRequest(req.uid, {
        role,
        allowedModules: DEFAULT_ALLOWED_MODULES,
        approvedBy: user?.email || user?.uid || 'admin',
      });
      flash('success', `${req.fullName || req.email} approved as ${role.toUpperCase()}.`);
    } catch (err) {
      flash('error', mapAuthErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  }

  async function handleReject(req) {
    setBusyId(req.uid);
    try {
      await rejectAccessRequest(req.uid, {
        reviewedBy: user?.email || user?.uid || 'admin',
      });
      flash('success', `Request from ${req.fullName || req.email} rejected.`);
    } catch (err) {
      flash('error', mapAuthErrorMessage(err));
    } finally {
      setBusyId(null);
      setConfirmState(null);
    }
  }

  async function handleToggleModule(targetUser, moduleKey) {
    const current = targetUser.allowedModules || DEFAULT_ALLOWED_MODULES;
    const nextModules = { ...current, [moduleKey]: !current[moduleKey] };
    setBusyId(targetUser.uid);
    try {
      await updateUserAccess(targetUser.uid, { allowedModules: nextModules });
      flash('success', `Updated module permissions for ${targetUser.email}.`);
    } catch (err) {
      flash('error', mapAuthErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  }

  async function handleRoleChange(targetUser, nextRole) {
    setBusyId(targetUser.uid);
    try {
      await updateUserAccess(targetUser.uid, { role: nextRole });
      flash('success', `${targetUser.email} role changed to ${nextRole.toUpperCase()}.`);
    } catch (err) {
      flash('error', mapAuthErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  }

  async function handleStatusToggle(targetUser) {
    const nextStatus = targetUser.status === 'approved' ? 'disabled' : 'approved';
    setBusyId(targetUser.uid);
    try {
      await updateUserAccess(targetUser.uid, { status: nextStatus });
      flash('success', `${targetUser.email} status set to ${nextStatus.toUpperCase()}.`);
    } catch (err) {
      flash('error', mapAuthErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  }

  async function handlePasswordResetEmail(email) {
    setBusyId(email);
    try {
      await sendUserPasswordReset(email);
      flash('success', `Password reset link sent to ${email}.`);
    } catch (err) {
      flash('error', mapAuthErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-extrabold text-slate-900">
          පද්ධති සහ පරිශීලක කළමනාකරණය (Admin Controls)
        </h2>
        <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
          Manage temporary cross-device module locks, approve staff registrations, and control permissions.
        </p>
      </div>

      {feedback && (
        <div
          className={`rounded-xl px-4 py-3 text-xs font-bold border flex items-center gap-2 ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
              : 'bg-rose-50 border-rose-300 text-rose-900'
          }`}
        >
          <i
            className={`fa-solid ${
              feedback.type === 'success' ? 'fa-circle-check' : 'fa-circle-exclamation'
            }`}
          />
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Section Tabs */}
      <div className="ayurveda-card rounded-2xl p-2 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setActiveTab('locks')}
          className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition flex items-center gap-2 ${
            activeTab === 'locks'
              ? 'bg-amber-700 text-white shadow-sm'
              : 'text-slate-700 hover:bg-slate-100'
          }`}
        >
          <i className="fa-solid fa-lock" />
          <span>Module Locks</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('queue')}
          className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition flex items-center gap-2 ${
            activeTab === 'queue'
              ? 'bg-teal-800 text-white shadow-sm'
              : 'text-slate-700 hover:bg-slate-100'
          }`}
        >
          <i className="fa-solid fa-user-clock" />
          <span>Pending Approvals</span>
          <span className="px-2 py-0.5 rounded-full text-[11px] bg-amber-400 text-slate-950 font-extrabold">
            {pendingRequests.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('users')}
          className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition flex items-center gap-2 ${
            activeTab === 'users'
              ? 'bg-teal-800 text-white shadow-sm'
              : 'text-slate-700 hover:bg-slate-100'
          }`}
        >
          <i className="fa-solid fa-users-gear" />
          <span>Users &amp; Permissions ({users.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('pricing')}
          className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition flex items-center gap-2 ${
            activeTab === 'pricing'
              ? 'bg-amber-700 text-white shadow-sm'
              : 'text-slate-700 hover:bg-slate-100'
          }`}
        >
          <i className="fa-solid fa-tags" />
          <span>Panchakarma Pricing</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('clinics')}
          className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition flex items-center gap-2 ${
            activeTab === 'clinics'
              ? 'bg-amber-700 text-white shadow-sm'
              : 'text-slate-700 hover:bg-slate-100'
          }`}
        >
          <i className="fa-solid fa-hospital" />
          <span>Clinics Management</span>
        </button>
      </div>

      {/* Tab 1: Cross-Device Temporary Module Locks */}
      {activeTab === 'locks' && (
        <section className="ayurveda-card rounded-2xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
            <div>
              <h3 className="font-bold text-slate-900 text-base">
                Temporary Module Locks (Live Across All Devices)
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Locking a module immediately restricts Staff access across every connected browser.
                Admins remain able to inspect and unlock.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={busyId === 'lock_all'}
                onClick={() =>
                  setConfirmState({
                    title: 'Lock All Modules?',
                    message:
                      'OPD, Inpatient Wards, and Panchakarma will be temporarily locked for all staff devices.',
                    variant: 'warning',
                    confirmLabel: 'Yes, Lock All',
                    onConfirm: () => handleBulkLock(true),
                  })
                }
                className="bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold px-3.5 py-2 rounded-xl transition"
              >
                <i className="fa-solid fa-lock mr-1" /> Lock All
              </button>
              <button
                type="button"
                disabled={busyId === 'lock_all'}
                onClick={() => handleBulkLock(false)}
                className="bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold px-3.5 py-2 rounded-xl transition"
              >
                <i className="fa-solid fa-lock-open mr-1" /> Unlock All
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Optional Lock Reason (shown to staff)
            </label>
            <input
              type="text"
              value={lockReason}
              onChange={(e) => setLockReason(e.target.value)}
              placeholder="e.g., Monthly audit in progress / මාසික පරීක්ෂාවක් සිදු වෙමින් පවතී"
              className="w-full max-w-lg rounded-xl border border-slate-300 px-3.5 py-2 text-xs sm:text-sm bg-white"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {MODULE_KEYS.map((key) => {
              const meta = MODULE_META[key];
              const info = locks?.[key] || { locked: false };
              const isLocked = Boolean(info.locked);

              return (
                <div
                  key={key}
                  className={`rounded-2xl p-5 border space-y-4 transition ${
                    isLocked
                      ? 'bg-amber-50/70 border-amber-300'
                      : 'bg-emerald-50/40 border-emerald-200'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-extrabold text-sm text-slate-900 flex items-center gap-2">
                        <i className={`fa-solid ${meta.icon}`} />
                        <span>{meta.labelEn}</span>
                      </p>
                      <p className="text-[11px] text-slate-600 mt-0.5">{meta.labelSi}</p>
                    </div>
                    <span
                      className={`text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full ${
                        isLocked
                          ? 'bg-amber-200 text-amber-950'
                          : 'bg-emerald-200 text-emerald-950'
                      }`}
                    >
                      {isLocked ? 'Locked' : 'Open'}
                    </span>
                  </div>

                  {isLocked && info.reason && (
                    <p className="text-[11px] text-amber-900 bg-white/80 rounded-lg px-2.5 py-1.5 border border-amber-200">
                      {info.reason}
                    </p>
                  )}

                  <button
                    type="button"
                    disabled={busyId === `lock_${key}`}
                    onClick={() => handleToggleModuleLock(key, !isLocked)}
                    className={`w-full py-2.5 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 ${
                      isLocked
                        ? 'bg-emerald-700 hover:bg-emerald-800 text-white'
                        : 'bg-amber-600 hover:bg-amber-700 text-white'
                    }`}
                  >
                    <i className={`fa-solid ${isLocked ? 'fa-lock-open' : 'fa-lock'}`} />
                    <span>{isLocked ? 'Unlock Module' : 'Lock Module'}</span>
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Tab 2: Pending Approval Queue */}
      {activeTab === 'queue' && (
        <section className="ayurveda-card rounded-2xl overflow-hidden">
          <div className="px-6 py-4 bg-slate-50 border-b border-slate-200">
            <h3 className="font-bold text-slate-900 text-sm sm:text-base">
              අනුමැතිය බලාපොරොත්තු වන ලියාපදිංචි ඉල්ලීම් (Approval Queue)
            </h3>
          </div>

          {pendingRequests.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-400">
              <i className="fa-solid fa-circle-check text-2xl text-emerald-500 mb-2 block" />
              No pending registration requests right now.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {pendingRequests.map((req) => (
                <div
                  key={req.uid}
                  className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-teal-50/30 transition"
                >
                  <div className="space-y-1">
                    <p className="font-bold text-slate-900">{req.fullName || 'Unnamed User'}</p>
                    <p className="text-xs text-slate-600">{req.email}</p>
                    <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold pt-0.5">
                      <span className="bg-teal-50 text-teal-900 border border-teal-200 px-2 py-0.5 rounded uppercase">
                        Unit: {req.requestedUnit || 'opd'}
                      </span>
                      {req.designation && (
                        <span className="bg-slate-100 text-slate-700 px-2 py-0.5 rounded">
                          {req.designation}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={busyId === req.uid}
                      onClick={() => handleApprove(req, 'staff')}
                      className="bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-300 text-white text-xs font-bold px-3.5 py-2 rounded-xl transition"
                    >
                      Approve as Staff
                    </button>
                    <button
                      type="button"
                      disabled={busyId === req.uid}
                      onClick={() => handleApprove(req, 'admin')}
                      className="bg-amber-600 hover:bg-amber-700 disabled:bg-slate-300 text-white text-xs font-bold px-3.5 py-2 rounded-xl transition"
                    >
                      Approve as Admin
                    </button>
                    <button
                      type="button"
                      disabled={busyId === req.uid}
                      onClick={() =>
                        setConfirmState({
                          title: 'Reject Registration?',
                          message: `Reject access request from ${req.fullName || req.email}?`,
                          variant: 'danger',
                          confirmLabel: 'Reject',
                          onConfirm: () => handleReject(req),
                        })
                      }
                      className="bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold px-3.5 py-2 rounded-xl transition"
                    >
                      Reject
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Tab 3: Users & Permissions */}
      {activeTab === 'users' && (
        <section className="ayurveda-card rounded-2xl overflow-hidden">
          <div className="px-6 py-4 bg-slate-50 border-b border-slate-200">
            <h3 className="font-bold text-slate-900 text-sm sm:text-base">
              සියලුම පරිශීලකයින් සහ අවසර (Roles, Module Access &amp; Password Reset)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Firebase client apps send a secure password reset email instead of overwriting passwords directly.
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs sm:text-sm text-left">
              <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3">User</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Module Permissions</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((u) => {
                  const mods = u.allowedModules || DEFAULT_ALLOWED_MODULES;
                  const isSelf = u.uid === user?.uid;
                  return (
                    <tr key={u.uid} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <p className="font-bold text-slate-900">
                          {u.fullName || '—'}{' '}
                          {isSelf && (
                            <span className="text-[10px] font-bold bg-teal-100 text-teal-800 px-1.5 py-0.5 rounded ml-1">
                              You
                            </span>
                          )}
                        </p>
                        <p className="text-[11px] text-slate-500">{u.email}</p>
                      </td>

                      <td className="px-4 py-3">
                        <select
                          value={u.role || 'staff'}
                          disabled={isSelf || busyId === u.uid}
                          onChange={(e) => handleRoleChange(u, e.target.value)}
                          className="rounded-lg border border-slate-300 px-2 py-1 text-xs font-bold bg-white disabled:bg-slate-100"
                        >
                          <option value="staff">Staff</option>
                          <option value="admin">Admin</option>
                        </select>
                      </td>

                      <td className="px-4 py-3">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-full text-[11px] font-bold uppercase ${
                            u.status === 'approved'
                              ? 'bg-emerald-100 text-emerald-900'
                              : u.status === 'pending'
                                ? 'bg-amber-100 text-amber-900'
                                : 'bg-rose-100 text-rose-900'
                          }`}
                        >
                          {u.status || 'pending'}
                        </span>
                      </td>

                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1.5">
                          {MODULE_OPTIONS.map((m) => (
                            <button
                              key={m.key}
                              type="button"
                              disabled={busyId === u.uid}
                              onClick={() => handleToggleModule(u, m.key)}
                              className={`px-2 py-1 rounded-md text-[11px] font-bold border transition ${
                                mods[m.key]
                                  ? 'bg-teal-50 text-teal-900 border-teal-300'
                                  : 'bg-slate-100 text-slate-400 border-slate-200 line-through'
                              }`}
                            >
                              {m.label}
                            </button>
                          ))}
                        </div>
                      </td>

                      <td className="px-4 py-3 text-right whitespace-nowrap space-x-1.5">
                        {u.email && (
                          <button
                            type="button"
                            disabled={busyId === u.email}
                            onClick={() => handlePasswordResetEmail(u.email)}
                            className="bg-slate-100 hover:bg-slate-200 text-slate-800 text-[11px] font-bold px-2.5 py-1.5 rounded-lg transition"
                          >
                            Reset PW
                          </button>
                        )}
                        {!isSelf && (
                          <button
                            type="button"
                            disabled={busyId === u.uid}
                            onClick={() => handleStatusToggle(u)}
                            className={`text-[11px] font-bold px-2.5 py-1.5 rounded-lg transition ${
                              u.status === 'approved'
                                ? 'bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200'
                                : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200'
                            }`}
                          >
                            {u.status === 'approved' ? 'Disable' : 'Enable'}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {activeTab === 'pricing' && (
        <section className="ayurveda-card rounded-2xl p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
            <div>
              <h3 className="font-bold text-slate-900 text-base">Panchakarma Pricing</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Manage paid-room and treatment prices synced live to Firebase `/molligoda_hospital_data/pkSettings`.
              </p>
            </div>
          </div>

          {!pkPricingDraft ? (
            <div className="text-center text-sm text-slate-400 py-10">
              <i className="fa-solid fa-spinner animate-spin mr-2" />
              Loading Panchakarma pricing…
            </div>
          ) : (
            <>
              <div className="space-y-3">
                <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4">
                  <div className="flex flex-wrap items-end gap-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 flex-1">
                      <label className="text-xs font-bold text-slate-700">
                        වෛද්‍ය නම (Doctor Name)
                        <input
                          type="text"
                          value={pkPricingDraft.doctor || ''}
                          onChange={(e) => setPkPricingDraft((previous) => ({ ...previous, doctor: e.target.value }))}
                          className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm"
                        />
                      </label>
                      <label className="text-xs font-bold text-slate-700">
                        PIN (4 digits)
                        <input
                          type="password"
                          inputMode="numeric"
                          maxLength="4"
                          value={pkPricingDraft.pin || ''}
                          onChange={(e) => setPkPricingDraft((previous) => ({ ...previous, pin: e.target.value.replace(/\D/g, '').slice(0, 4) }))}
                          className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm"
                        />
                      </label>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(`${window.location.origin}/login`);
                          flash('success', 'Invite link copied.');
                        } catch {
                          flash('error', 'Could not copy the invite link.');
                        }
                      }}
                      className="rounded-lg border border-amber-300 bg-white px-4 py-2.5 text-xs font-bold text-amber-800 hover:bg-amber-100"
                    >
                      <i className="fa-solid fa-link mr-1.5" />
                      Invite Copy
                    </button>
                  </div>

                  <div className="mt-4">
                    <h4 className="font-extrabold text-slate-900 text-sm">
                      දෛනික පංචකර්ම කාමර ගාස්තුව (Daily Room Charge)
                    </h4>
                    <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label className="text-xs font-bold text-slate-700">
                        දේශීය රෝගීන් (Local - රු.)
                        <input
                          type="number"
                          min="0"
                          step="50"
                          value={pkPricingDraft.roomChargeLocal ?? 2500}
                          onChange={(e) => setPkPricingDraft((previous) => ({ ...previous, roomChargeLocal: e.target.value }))}
                          className="mt-1.5 w-full rounded-lg border border-amber-200 bg-white px-3 py-2.5 text-sm font-bold"
                        />
                      </label>
                      <label className="text-xs font-bold text-slate-700">
                        විදේශීය රෝගීන් (Foreign - රු.)
                        <input
                          type="number"
                          min="0"
                          step="50"
                          value={pkPricingDraft.roomChargeForeign ?? 6000}
                          onChange={(e) => setPkPricingDraft((previous) => ({ ...previous, roomChargeForeign: e.target.value }))}
                          className="mt-1.5 w-full rounded-lg border border-amber-200 bg-white px-3 py-2.5 text-sm font-bold"
                        />
                      </label>
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={busyId === 'pk_pricing' || !pkPricingDraft}
                  onClick={handleSavePkPricing}
                  className="rounded-xl bg-amber-800 hover:bg-amber-900 disabled:bg-slate-400 px-5 py-2.5 text-sm font-bold text-white shadow-sm"
                >
                  <i className={`fa-solid ${busyId === 'pk_pricing' ? 'fa-spinner animate-spin' : 'fa-floppy-disk'} mr-1.5`} />
                  පංචකර්ම සැකසුම් සුරකින්න
                </button>
              </div>

              <div className="space-y-3">
                <h4 className="font-extrabold text-slate-900 text-sm">
                  පංචකර්ම ප්‍රතිකාර මිල ලැයිස්තුව (දින 1 සහ දින 3 පැකේජ මිල ගණන් - දේශීය / විදේශීය)
                </h4>

                <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-3">
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-2 items-end">
                    <label className="md:col-span-3 text-[11px] font-bold text-slate-700">
                      ප්‍රතිකාරයේ නම
                      <input
                        type="text"
                        value={newPkTreatment.name}
                        onChange={(e) => setNewPkTreatment((previous) => ({ ...previous, name: e.target.value }))}
                        placeholder="උදා: ඒකාංග නාඩි ස්වේදය"
                        className="mt-1 w-full rounded-lg border border-amber-200 bg-white px-3 py-2.5 text-sm"
                      />
                    </label>
                    {[
                      ['localFee', 'දේශීය - දින 1 (රු.)'],
                      ['localPkg3Fee', 'දේශීය - දින 3 පැකේජ (රු.)'],
                      ['foreignFee', 'විදේශීය - දින 1 (රු.)'],
                      ['foreignPkg3Fee', 'විදේශීය - දින 3 (රු.)'],
                    ].map(([field, label]) => (
                      <label key={field} className="md:col-span-2 text-[11px] font-bold text-slate-700">
                        {label}
                        <input
                          type="number"
                          min="0"
                          step="50"
                          value={newPkTreatment[field]}
                          onChange={(e) => setNewPkTreatment((previous) => ({ ...previous, [field]: e.target.value }))}
                          className="mt-1 w-full rounded-lg border border-amber-200 bg-white px-2 py-2.5 text-sm font-bold"
                        />
                      </label>
                    ))}
                    <button
                      type="button"
                      onClick={addPkTreatment}
                      className="md:col-span-1 mx-auto h-11 w-11 rounded-full bg-orange-500 hover:bg-orange-600 text-white shadow-md flex items-center justify-center"
                      title="Add treatment"
                    >
                      <i className="fa-solid fa-plus" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {pkPricingDraft.treatments.map((treatment, index) => (
                    <article
                      key={treatment.id || index}
                      className="rounded-2xl border-2 border-amber-100 bg-amber-50/40 p-2 shadow-sm"
                    >
                      <div className="rounded-xl border border-amber-100 bg-white p-4">
                        <div className="flex items-start justify-between gap-3">
                          <h5 className="font-extrabold text-slate-900 leading-snug">
                            {treatment.name || 'නම නොමැති ප්‍රතිකාරය'}
                          </h5>
                          <button
                            type="button"
                            onClick={() =>
                              setPkPricingDraft((previous) => ({
                                ...previous,
                                treatments: previous.treatments.filter((_, i) => i !== index),
                              }))
                            }
                            className="shrink-0 text-rose-600 hover:text-rose-800"
                            title="Remove treatment"
                          >
                            <i className="fa-solid fa-trash" />
                          </button>
                        </div>
                        <div className="mt-4 grid grid-cols-2 divide-x divide-amber-100">
                          <div className="pr-3">
                            <p className="text-xs font-extrabold text-slate-800">දේශීය (Local)</p>
                            <p className="mt-2 text-xs text-slate-700">දින 1: රු. {Number(treatment.localFee) || 0}</p>
                            <p className="mt-1 text-xs text-slate-700">දින 3 Pkg: රු. {Number(treatment.localPkg3Fee) || 0}</p>
                          </div>
                          <div className="pl-3">
                            <p className="text-xs font-extrabold text-slate-800">විදේශීය (Foreign)</p>
                            <p className="mt-2 text-xs text-slate-700">දින 1: රු. {Number(treatment.foreignFee) || 0}</p>
                            <p className="mt-1 text-xs text-slate-700">දින 3 Pkg: රු. {Number(treatment.foreignPkg3Fee) || 0}</p>
                          </div>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              </div>
            </>
          )}
        </section>
      )}

      {activeTab === 'clinics' && (
        <section className="ayurveda-card rounded-2xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
            <div>
              <h3 className="font-bold text-slate-900 text-base">Clinics Management</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Add, rename, enable, and protect clinic entry with a 4-digit doctor PIN.
              </p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={addClinic}
                className="bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold px-3.5 py-2.5 rounded-xl"
              >
                <i className="fa-solid fa-plus mr-1" />
                Add Clinic
              </button>
              <button
                type="button"
                disabled={busyId === 'clinics' || !clinicsDraft}
                onClick={handleSaveClinics}
                className="bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-400 text-white text-xs sm:text-sm font-bold px-5 py-2.5 rounded-xl"
              >
                <i className={`fa-solid ${busyId === 'clinics' ? 'fa-spinner animate-spin' : 'fa-floppy-disk'} mr-1.5`} />
                Save Clinics
              </button>
            </div>
          </div>

          {!clinicsDraft ? (
            <div className="text-center text-sm text-slate-400 py-10">Loading clinics…</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[940px] text-xs text-left border-collapse">
                <thead className="bg-slate-50 border-y border-slate-200">
                  <tr>
                    <th className="px-3 py-2">Clinic ID</th>
                    <th className="px-3 py-2">Sinhala / Display Name</th>
                    <th className="px-3 py-2">English Name</th>
                    <th className="px-3 py-2">Doctor / Schedule</th>
                    <th className="px-3 py-2">Doctor PIN</th>
                    <th className="px-3 py-2">Enabled</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {clinicsDraft.map((clinic, index) => (
                    <tr key={clinic.id || index}>
                      <td className="px-3 py-2">
                        <input
                          type="text"
                          value={clinic.id}
                          disabled={clinic.id.startsWith('c_opd') || clinic.id.startsWith('c_arthritis') || clinic.id.startsWith('c_skin') || clinic.id.startsWith('c_diabetes')}
                          onChange={(e) => updateClinic(index, { id: e.target.value.trim() })}
                          className="w-full min-w-28 rounded-lg border border-slate-300 px-2 py-1.5 font-mono disabled:bg-slate-100"
                        />
                      </td>
                      <td className="px-3 py-2">
                        <input
                          type="text"
                          value={clinic.name}
                          onChange={(e) => updateClinic(index, { name: e.target.value })}
                          className="w-full min-w-56 rounded-lg border border-slate-300 px-2 py-1.5 font-semibold"
                        />
                      </td>
                      <td className="px-3 py-2">
                        <input
                          type="text"
                          value={clinic.nameEn || ''}
                          onChange={(e) => updateClinic(index, { nameEn: e.target.value })}
                          className="w-full min-w-48 rounded-lg border border-slate-300 px-2 py-1.5"
                        />
                      </td>
                      <td className="px-3 py-2 space-y-1.5">
                        <input
                          type="text"
                          value={clinic.doctor || ''}
                          onChange={(e) => updateClinic(index, { doctor: e.target.value })}
                          placeholder="Doctor"
                          className="w-full rounded-lg border border-slate-300 px-2 py-1.5"
                        />
                        <input
                          type="text"
                          value={clinic.schedule || ''}
                          onChange={(e) => updateClinic(index, { schedule: e.target.value })}
                          placeholder="Schedule"
                          className="w-full rounded-lg border border-slate-300 px-2 py-1.5"
                        />
                      </td>
                      <td className="px-3 py-2">
                        <input
                          type="password"
                          inputMode="numeric"
                          pattern="[0-9]{4}"
                          maxLength={4}
                          value={clinic.pin || ''}
                          placeholder={clinic.pinHash ? 'Set new PIN' : '1234'}
                          onChange={(e) => updateClinic(index, { pin: e.target.value.replace(/\D/g, '').slice(0, 4) })}
                          className="w-24 rounded-lg border border-slate-300 px-2 py-1.5 text-center font-bold tracking-widest"
                        />
                      </td>
                      <td className="px-3 py-2">
                        <label className="inline-flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={clinic.active !== false}
                            onChange={(e) => updateClinic(index, { active: e.target.checked })}
                            className="accent-teal-700"
                          />
                          <span>{clinic.active !== false ? 'Enabled' : 'Disabled'}</span>
                        </label>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      <ConfirmModal
        open={Boolean(confirmState)}
        title={confirmState?.title}
        message={confirmState?.message}
        variant={confirmState?.variant}
        confirmLabel={confirmState?.confirmLabel}
        onConfirm={() => confirmState?.onConfirm?.()}
        onCancel={() => setConfirmState(null)}
      />
    </div>
  );
}

import { useEffect, useMemo, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth.js';
import { saveHospitalData, subscribeToHospitalData } from '../services/statsService.js';
import { getTodayStr, getCurrentMonthStr } from '../utils/dateCodes.js';
import { toNonNegativeInt, validateOpdEntry } from '../utils/validators.js';
import ModuleLockNotice from '../components/ModuleLockNotice.jsx';
import ConfirmModal from '../components/ConfirmModal.jsx';
import { hashClinicPin } from '../utils/pinHash.js';

const INITIAL_COUNTS = { a: 0, b: 0, c: 0, d: 0, e: 0, f: 0 };

export default function OpdPage() {
  const { isAdmin, allowedModules } = useAuth();
  const { isModuleLocked, getLockInfo } = useOutletContext() || {};

  const [data, setData] = useState(null);
  const [clinicId, setClinicId] = useState('c_opd');
  const [date, setDate] = useState(getTodayStr());
  const [doctor, setDoctor] = useState('');
  const [counts, setCounts] = useState(INITIAL_COUNTS);
  const [editId, setEditId] = useState('');

  const [filterClinic, setFilterClinic] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState(null);
  const [confirmState, setConfirmState] = useState(null);
  const [clinicPinInput, setClinicPinInput] = useState('');
  const [clinicPinError, setClinicPinError] = useState('');
  const [showClinicPinModal, setShowClinicPinModal] = useState(false);

  useEffect(() => {
    const unsub = subscribeToHospitalData((nextData) => {
      setData(nextData);
      if (nextData.clinics.length > 0 && !nextData.clinics.some((c) => c.id === clinicId)) {
        setClinicId(nextData.clinics[0].id);
      }
    });
    return unsub;
  }, [clinicId]);

  const showToast = (type, text) => {
    setToast({ type, text });
    setTimeout(() => setToast((p) => (p?.text === text ? null : p)), 3500);
  };

  const hasPerm = isAdmin || Boolean(allowedModules?.opd);
  const locked = isModuleLocked ? isModuleLocked('opd') : false;
  const lockInfo = getLockInfo ? getLockInfo('opd') : {};

  const activeClinics = useMemo(
    () => (data?.clinics || []).filter((c) => c.active !== false),
    [data]
  );

  const getClinicName = (id) =>
    data?.clinics?.find((c) => c.id === id)?.name || 'හඳුනා නොගත් සායනයකි';

  const selectedClinic = data?.clinics?.find((c) => c.id === clinicId);
  const selectedClinicPin = String(selectedClinic?.pinHash ? '' : selectedClinic?.pin || '');
  const selectedClinicProtected = Boolean(selectedClinic?.pinHash || selectedClinicPin);
  const clinicUnlockKey = `clinic_unlock_${clinicId}`;

  function isSelectedClinicUnlocked() {
    if (isAdmin || !selectedClinicProtected) return true;
    const expiresAt = Number(sessionStorage.getItem(clinicUnlockKey) || 0);
    return expiresAt > Date.now();
  }

  const clinicLocked = !isSelectedClinicUnlocked();

  async function unlockSelectedClinic() {
    if (!/^\d{4}$/.test(clinicPinInput)) {
      setClinicPinError('PIN අංකය ඉලක්කම් 4කින් යුක්ත විය යුතුය.');
      return;
    }
    const expectedHash = selectedClinic?.pinHash || '';
    const enteredHash = expectedHash ? await hashClinicPin(clinicPinInput) : '';
    const matches = expectedHash
      ? enteredHash === expectedHash
      : clinicPinInput === selectedClinicPin;
    if (matches) {
      sessionStorage.setItem(clinicUnlockKey, String(Date.now() + 15 * 60 * 1000));
      setClinicPinInput('');
      setClinicPinError('');
      setShowClinicPinModal(false);
      showToast('success', `${getClinicName(clinicId)} unlocked for 15 minutes.`);
    } else {
      setClinicPinError('වැරදි Clinic doctor PIN අංකයකි.');
    }
  }

  function ensureClinicUnlocked(action) {
    if (isAdmin || isSelectedClinicUnlocked()) {
      action();
      return;
    }
    setClinicPinInput('');
    setClinicPinError('');
    setShowClinicPinModal(true);
  }

  const xTotal = counts.a + counts.b + counts.c;
  const yTotal = counts.d + counts.e + counts.f;
  const grandTotal = xTotal + yTotal;

  const monthPrefix = (date || getCurrentMonthStr()).slice(0, 7);
  const sidebarSummary = useMemo(() => {
    const monthRecs = (data?.records || []).filter((r) => r.date && r.date.startsWith(monthPrefix));
    const totalPatients = monthRecs.reduce(
      (sum, r) =>
        sum +
        (Number(r.a) || 0) +
        (Number(r.b) || 0) +
        (Number(r.c) || 0) +
        (Number(r.d) || 0) +
        (Number(r.e) || 0) +
        (Number(r.f) || 0),
      0
    );
    return {
      activeClinics: activeClinics.length,
      monthRecords: monthRecs.length,
      monthPatients: totalPatients,
    };
  }, [data, monthPrefix, activeClinics.length]);

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...(data?.records || [])]
      .filter((r) => {
        if (filterClinic !== 'ALL' && r.clinicId !== filterClinic) return false;
        if (!q) return true;
        return (
          getClinicName(r.clinicId).toLowerCase().includes(q) ||
          (r.date || '').includes(q) ||
          (r.doctor || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))
      .slice(0, 50);
  }, [data, filterClinic, searchQuery]);

  if (!hasPerm) return <ModuleLockNotice moduleKey="opd" type="permission" />;
  if (locked && !isAdmin) {
    return (
      <ModuleLockNotice
        moduleKey="opd"
        type="locked"
        reason={lockInfo.reason}
        updatedBy={lockInfo.updatedBy}
      />
    );
  }

  if (!data) {
    return (
      <div className="ayurveda-card rounded-2xl p-10 text-center text-teal-900">
        <i className="fa-solid fa-spinner animate-spin text-2xl mb-2" />
        <p className="text-sm font-bold">Loading OPD &amp; Clinics…</p>
      </div>
    );
  }

  function resetForm() {
    setEditId('');
    setCounts(INITIAL_COUNTS);
    setDoctor('');
  }

  function updateCount(key, value) {
    setCounts((prev) => ({ ...prev, [key]: toNonNegativeInt(value) }));
  }

  async function persistRecord(payload, isOverwrite = false) {
    setSaving(true);
    try {
      const nextRecords = [...data.records];
      if (isOverwrite) {
        const idx = nextRecords.findIndex((r) => r.id === payload.id);
        if (idx !== -1) nextRecords[idx] = payload;
        else nextRecords.push(payload);
      } else {
        nextRecords.push(payload);
      }
      await saveHospitalData({ ...data, records: nextRecords }, 'records');
      resetForm();
      showToast('success', isOverwrite ? 'සායන වාර්තාව යාවත්කාලීන කරන ලදී!' : 'දත්ත සාර්ථකව සුරකින ලදී!');
    } catch (err) {
      showToast('error', err?.message || 'Save failed.');
    } finally {
      setSaving(false);
      setConfirmState(null);
    }
  }

  function handleSubmit(e) {
    e.preventDefault();
    if (!isAdmin && clinicLocked) {
      setClinicPinInput('');
      setClinicPinError('');
      setShowClinicPinModal(true);
      return;
    }
    const errMsg = validateOpdEntry({ clinicId, date });
    if (errMsg) {
      showToast('error', errMsg);
      return;
    }

    const payload = {
      id: editId || `rec_${Date.now()}`,
      clinicId,
      date,
      doctor: doctor.trim(),
      ...counts,
    };

    if (editId) {
      persistRecord(payload, true);
      return;
    }

    const existing = data.records.find((r) => r.clinicId === clinicId && r.date === date);
    if (existing) {
      setConfirmState({
        title: 'මෙම දිනයට දත්ත ඇත',
        message: `${date} දිනට "${getClinicName(clinicId)}" සඳහා දත්ත දැනටමත් ඇතුළත් කර ඇත. නව අගයන්ගෙන් යාවත්කාලීන කරන්නද?`,
        variant: 'warning',
        confirmLabel: 'යාවත්කාලීන කරන්න (Update)',
        onConfirm: () => persistRecord({ ...payload, id: existing.id }, true),
      });
    } else {
      persistRecord(payload, false);
    }
  }

  function handleEdit(rec) {
    const recClinic = data.clinics.find((c) => c.id === rec.clinicId);
    if (!isAdmin && (recClinic?.pinHash || recClinic?.pin)) {
      const expiresAt = Number(sessionStorage.getItem(`clinic_unlock_${rec.clinicId}`) || 0);
      if (expiresAt <= Date.now()) {
        setClinicId(rec.clinicId);
        setClinicPinInput('');
        setClinicPinError('');
        setShowClinicPinModal(true);
        return;
      }
    }
    setEditId(rec.id);
    setClinicId(rec.clinicId);
    setDate(rec.date);
    setDoctor(rec.doctor || '');
    setCounts({
      a: Number(rec.a) || 0,
      b: Number(rec.b) || 0,
      c: Number(rec.c) || 0,
      d: Number(rec.d) || 0,
      e: Number(rec.e) || 0,
      f: Number(rec.f) || 0,
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handleDelete(rec) {
    const recClinic = data.clinics.find((c) => c.id === rec.clinicId);
    if (!isAdmin && (recClinic?.pinHash || recClinic?.pin)) {
      const expiresAt = Number(sessionStorage.getItem(`clinic_unlock_${rec.clinicId}`) || 0);
      if (expiresAt <= Date.now()) {
        setClinicId(rec.clinicId);
        setClinicPinInput('');
        setClinicPinError('');
        setShowClinicPinModal(true);
        return;
      }
    }
    setConfirmState({
      title: 'වාර්තාව මකා දමන්නද?',
      message: `${rec.date} දින "${getClinicName(rec.clinicId)}" වාර්තාව මකා දැමීමට අවශ්‍ය බව විශ්වාසද?`,
      variant: 'danger',
      confirmLabel: 'මකන්න (Delete)',
      onConfirm: async () => {
        setSaving(true);
        try {
          const nextRecords = data.records.filter((r) => r.id !== rec.id);
          await saveHospitalData({ ...data, records: nextRecords }, 'records');
          showToast('success', 'වාර්තාව මකා දමන ලදී.');
        } catch (err) {
          showToast('error', err?.message || 'Delete failed.');
        } finally {
          setSaving(false);
          setConfirmState(null);
        }
      },
    });
  }

  return (
    <div className="space-y-6">
      {locked && isAdmin && (
        <div className="rounded-xl bg-amber-50 border border-amber-300 px-4 py-3 text-xs font-bold text-amber-950 flex items-center gap-2">
          <i className="fa-solid fa-lock text-amber-700" />
          <span>OPD &amp; Clinics is currently LOCKED for staff devices (Admin override active).</span>
        </div>
      )}

      {toast && (
        <div
          className={`rounded-xl px-4 py-3 text-xs font-bold border flex items-center gap-2 ${
            toast.type === 'success'
              ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
              : 'bg-rose-50 border-rose-300 text-rose-900'
          }`}
        >
          <i className={`fa-solid ${toast.type === 'success' ? 'fa-circle-check' : 'fa-circle-exclamation'}`} />
          <span>{toast.text}</span>
        </div>
      )}

      {clinicLocked && (
        <div className="rounded-xl bg-amber-50 border border-amber-300 px-4 py-3 text-xs font-bold text-amber-950 flex flex-wrap items-center justify-between gap-3">
          <span>
            <i className="fa-solid fa-lock mr-1.5" />
            {getClinicName(clinicId)} requires a doctor PIN for edits and submissions.
          </span>
          <button
            type="button"
            onClick={() => {
              setClinicPinInput('');
              setClinicPinError('');
              setShowClinicPinModal(true);
            }}
            className="bg-amber-700 hover:bg-amber-800 text-white px-3 py-1.5 rounded-lg"
          >
            Unlock Clinic
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Form Card */}
        <form onSubmit={handleSubmit} className="lg:col-span-2 ayurveda-card rounded-2xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
            <div>
              <h2 className="text-lg font-extrabold text-slate-900 flex items-center gap-2">
                <i className="fa-solid fa-notes-medical text-teal-700" />
                <span>බාහිර රෝගී අංශය සහ සායන (OPD &amp; Arthritis Clinic)</span>
              </h2>
              {editId && (
                <span className="inline-block mt-1 px-2.5 py-0.5 text-xs font-bold bg-amber-100 text-amber-900 rounded-full">
                  සංස්කරණ ප්‍රකාරය (Edit Mode)
                </span>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">සායනය / අංශය *</label>
              <select
                value={clinicId}
                onChange={(e) => setClinicId(e.target.value)}
                required
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm font-bold text-slate-800 bg-white"
              >
                {activeClinics.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">දිනය (Date) *</label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                required
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm font-bold text-slate-800 bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">භාර වෛද්‍යවරයා</label>
              <input
                type="text"
                value={doctor}
                onChange={(e) => setDoctor(e.target.value)}
                placeholder="වෛද්‍යවරයාගේ නම"
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm text-slate-800 bg-white"
              />
            </div>
          </div>

          {/* First Visits (X) & Repeat Visits (Y) */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-teal-50/70 border border-teal-200 rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-extrabold text-sm text-teal-950">පළමු පැමිණීම (First Visit - X)</span>
                <span className="text-xs font-extrabold bg-teal-800 text-white px-2.5 py-0.5 rounded-full">
                  X = {xTotal}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {[
                  ['a', 'පිරිමි (A)'],
                  ['b', 'ගැහැණු (B)'],
                  ['c', 'ළමා (C)'],
                ].map(([key, label]) => (
                  <div key={key}>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">{label}</label>
                    <input
                      type="number"
                      min="0"
                      value={counts[key]}
                      onChange={(e) => updateCount(key, e.target.value)}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-center font-extrabold text-slate-900 bg-white"
                    />
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-blue-50/70 border border-blue-200 rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-extrabold text-sm text-blue-950">නැවත පැමිණීම (Repeat Visit - Y)</span>
                <span className="text-xs font-extrabold bg-blue-800 text-white px-2.5 py-0.5 rounded-full">
                  Y = {yTotal}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {[
                  ['d', 'පිරිමි (D)'],
                  ['e', 'ගැහැණු (E)'],
                  ['f', 'ළමා (F)'],
                ].map(([key, label]) => (
                  <div key={key}>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">{label}</label>
                    <input
                      type="number"
                      min="0"
                      value={counts[key]}
                      onChange={(e) => updateCount(key, e.target.value)}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-center font-extrabold text-slate-900 bg-white"
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="bg-slate-900 text-white rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-4 text-xs font-semibold">
              <span>මුළු පිරිමි: <strong className="text-amber-300">{counts.a + counts.d}</strong></span>
              <span>මුළු ගැහැණු: <strong className="text-amber-300">{counts.b + counts.e}</strong></span>
              <span>මුළු ළමා: <strong className="text-amber-300">{counts.c + counts.f}</strong></span>
            </div>
            <div className="text-sm font-extrabold">
              මුළු රෝගීන් (X + Y): <span className="text-xl text-emerald-400 ml-1">{grandTotal}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-3">
            <button
              type="button"
              onClick={resetForm}
              className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold"
            >
              හිස් කරන්න (Clear)
            </button>
            <button
              type="submit"
              disabled={saving || clinicLocked}
              className="px-6 py-2.5 rounded-xl bg-teal-800 hover:bg-teal-900 disabled:bg-slate-400 text-white text-sm font-bold shadow-md flex items-center gap-2"
            >
              <i className={`fa-solid ${saving ? 'fa-spinner animate-spin' : 'fa-floppy-disk'}`} />
              <span>{editId ? 'වෙනස්කම් සුරකින්න (Update)' : 'දත්ත සුරකින්න (Save Record)'}</span>
            </button>
          </div>
        </form>

        {/* Summary Sidebar */}
        <aside className="ayurveda-card rounded-2xl p-6 space-y-4 h-fit">
          <h3 className="font-bold text-slate-900 border-b border-slate-200 pb-3 flex items-center gap-2">
            <i className="fa-solid fa-chart-simple text-teal-700" />
            <span>මාසික සාරාංශය ({monthPrefix})</span>
          </h3>
          <div className="space-y-3 text-sm">
            <div className="bg-teal-50 p-3.5 rounded-xl flex justify-between items-center">
              <span className="text-slate-700 font-semibold">සක්‍රීය සායන ගණන:</span>
              <span className="font-extrabold text-teal-900 text-lg">{sidebarSummary.activeClinics}</span>
            </div>
            <div className="bg-blue-50 p-3.5 rounded-xl flex justify-between items-center">
              <span className="text-slate-700 font-semibold">මෙම මාසයේ සටහන්:</span>
              <span className="font-extrabold text-blue-900 text-lg">{sidebarSummary.monthRecords}</span>
            </div>
            <div className="bg-amber-50 p-3.5 rounded-xl flex justify-between items-center">
              <span className="text-slate-700 font-semibold">මුළු රෝගීන්:</span>
              <span className="font-extrabold text-amber-900 text-lg">
                {sidebarSummary.monthPatients.toLocaleString()}
              </span>
            </div>
          </div>
        </aside>
      </div>

      {/* Recent Records Table */}
      <section className="ayurveda-card rounded-2xl overflow-hidden">
        <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-bold text-slate-800">මෑතකදී ඇතුළත් කළ සායන වාර්තා</h3>
          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="දිනය / වෛද්‍යවරයා සොයන්න..."
              className="rounded-xl border border-slate-300 px-3 py-1.5 text-xs bg-white"
            />
            <select
              value={filterClinic}
              onChange={(e) => setFilterClinic(e.target.value)}
              className="rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-bold bg-white"
            >
              <option value="ALL">සියලුම සායන</option>
              {data.clinics.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
              <tr>
                <th className="px-4 py-3">දිනය</th>
                <th className="px-4 py-3">සායනය</th>
                <th className="px-4 py-3 text-center">පළමු (X)</th>
                <th className="px-4 py-3 text-center">නැවත (Y)</th>
                <th className="px-4 py-3 text-center">මුළු එකතුව</th>
                <th className="px-4 py-3">වෛද්‍යවරයා</th>
                <th className="px-4 py-3 text-right">ක්‍රියා</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredRecords.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                    වාර්තා හමු නොවීය.
                  </td>
                </tr>
              ) : (
                filteredRecords.map((r) => {
                  const x = (Number(r.a) || 0) + (Number(r.b) || 0) + (Number(r.c) || 0);
                  const y = (Number(r.d) || 0) + (Number(r.e) || 0) + (Number(r.f) || 0);
                  return (
                    <tr key={r.id} className="hover:bg-teal-50/40 transition">
                      <td className="px-4 py-3 font-semibold text-slate-700 whitespace-nowrap">{r.date}</td>
                      <td className="px-4 py-3 font-bold text-teal-900">{getClinicName(r.clinicId)}</td>
                      <td className="px-4 py-3 text-center font-semibold text-teal-800">
                        {x} <span className="text-xs text-slate-400">({r.a}/{r.b}/{r.c})</span>
                      </td>
                      <td className="px-4 py-3 text-center font-semibold text-blue-800">
                        {y} <span className="text-xs text-slate-400">({r.d}/{r.e}/{r.f})</span>
                      </td>
                      <td className="px-4 py-3 text-center font-extrabold text-slate-900">{x + y}</td>
                      <td className="px-4 py-3 text-xs text-slate-600">{r.doctor || '-'}</td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleEdit(r)}
                          className="text-teal-700 hover:bg-teal-50 p-1.5 rounded-lg"
                          title="සංස්කරණය"
                        >
                          <i className="fa-solid fa-pen" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(r)}
                          className="text-rose-500 hover:bg-rose-50 p-1.5 rounded-lg ml-1"
                          title="මකන්න"
                        >
                          <i className="fa-solid fa-trash" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {showClinicPinModal && (
        <div className="fixed inset-0 z-[70] bg-slate-950/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="ayurveda-card rounded-2xl p-6 w-full max-w-sm space-y-4">
            <div>
              <h3 className="text-base font-extrabold text-slate-900">Clinic Doctor PIN</h3>
              <p className="text-xs text-slate-500 mt-1">{getClinicName(clinicId)}</p>
            </div>
            <input
              type="password"
              inputMode="numeric"
              pattern="[0-9]{4}"
              maxLength={4}
              autoFocus
              value={clinicPinInput}
              onChange={(e) => {
                setClinicPinInput(e.target.value.replace(/\D/g, '').slice(0, 4));
                setClinicPinError('');
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') unlockSelectedClinic();
              }}
              placeholder="••••"
              className="w-full rounded-xl border border-slate-300 px-3 py-3 text-center text-xl font-extrabold tracking-[0.4em]"
            />
            {clinicPinError && (
              <p className="text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
                {clinicPinError}
              </p>
            )}
            <div className="flex gap-2 justify-end">
              <button
                type="button"
                onClick={() => setShowClinicPinModal(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={unlockSelectedClinic}
                className="px-4 py-2 rounded-xl bg-teal-800 text-white text-xs font-bold"
              >
                Unlock 15 Minutes
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(confirmState)}
        title={confirmState?.title}
        message={confirmState?.message}
        variant={confirmState?.variant}
        confirmLabel={confirmState?.confirmLabel}
        loading={saving}
        onConfirm={() => confirmState?.onConfirm?.()}
        onCancel={() => setConfirmState(null)}
      />
    </div>
  );
}

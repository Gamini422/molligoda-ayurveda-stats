import { useEffect, useMemo, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth.js';
import { saveHospitalData, subscribeToHospitalData } from '../services/statsService.js';
import { getTodayStr } from '../utils/dateCodes.js';
import { toNonNegativeInt, validateWardEntry } from '../utils/validators.js';
import ModuleLockNotice from '../components/ModuleLockNotice.jsx';
import ConfirmModal from '../components/ConfirmModal.jsx';

export default function WardsPage() {
  const { isAdmin, allowedModules } = useAuth();
  const { isModuleLocked, getLockInfo } = useOutletContext() || {};

  const [data, setData] = useState(null);
  const [wardId, setWardId] = useState('w_male');
  const [date, setDate] = useState(getTodayStr());
  const [doctor, setDoctor] = useState('');
  const [prevCount, setPrevCount] = useState(0);
  const [admitted, setAdmitted] = useState(0);
  const [discharged, setDischarged] = useState(0);

  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState(null);
  const [confirmState, setConfirmState] = useState(null);

  useEffect(() => {
    const unsub = subscribeToHospitalData((nextData) => setData(nextData));
    return unsub;
  }, []);

  // Auto-carry forward previous remaining count (matching original HTML logic)
  useEffect(() => {
    if (!data) return;
    const wMeta = data.wardSettings?.[wardId];
    const existing = data.wardRecords.find((r) => r.wardId === wardId && r.date === date);
    if (existing) {
      setDoctor(existing.doctor || wMeta?.doctor || '');
      setPrevCount(Number(existing.prev) || 0);
      setAdmitted(Number(existing.admitted) || 0);
      setDischarged(Number(existing.discharged) || 0);
    } else {
      setDoctor(wMeta?.doctor || '');
      const prior = data.wardRecords
        .filter((r) => r.wardId === wardId && r.date < date)
        .sort((a, b) => String(b.date).localeCompare(String(a.date)));
      setPrevCount(prior.length > 0 ? Number(prior[0].remaining) || 0 : 0);
      setAdmitted(0);
      setDischarged(0);
    }
  }, [data, wardId, date]);

  const remaining = Math.max(0, prevCount + admitted - discharged);

  const showToast = (type, text) => {
    setToast({ type, text });
    setTimeout(() => setToast((p) => (p?.text === text ? null : p)), 3500);
  };

  const recentEntries = useMemo(
    () =>
      [...(data?.wardRecords || [])]
        .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))
        .slice(0, 30),
    [data]
  );

  const hasPerm = isAdmin || Boolean(allowedModules?.wards);
  const locked = isModuleLocked ? isModuleLocked('wards') : false;
  const lockInfo = getLockInfo ? getLockInfo('wards') : {};

  if (!hasPerm) return <ModuleLockNotice moduleKey="wards" type="permission" />;
  if (locked && !isAdmin) {
    return (
      <ModuleLockNotice
        moduleKey="wards"
        type="locked"
        reason={lockInfo.reason}
        updatedBy={lockInfo.updatedBy}
      />
    );
  }

  if (!data) {
    return (
      <div className="ayurveda-card rounded-2xl p-10 text-center text-emerald-900">
        <i className="fa-solid fa-spinner animate-spin text-2xl mb-2" />
        <p className="text-sm font-bold">Loading Inpatient Wards…</p>
      </div>
    );
  }

  const activeBeds = data.wardSettings?.[wardId]?.beds || 20;

  async function handleSave(e) {
    e.preventDefault();
    const errMsg = validateWardEntry({ wardId, date, prev: prevCount, admitted, discharged });
    if (errMsg) {
      showToast('error', errMsg);
      return;
    }

    setSaving(true);
    try {
      const nextWardRecords = data.wardRecords.filter(
        (r) => !(r.wardId === wardId && r.date === date)
      );
      nextWardRecords.push({
        id: `ward_${wardId}_${date}`,
        wardId,
        date,
        doctor: doctor.trim(),
        prev: prevCount,
        admitted,
        discharged,
        remaining,
      });
      await saveHospitalData({ ...data, wardRecords: nextWardRecords }, 'wardRecords');
      showToast('success', 'වාට්ටු දෛනික වාර්තාව සුරකින ලදී!');
    } catch (err) {
      showToast('error', err?.message || 'Save failed.');
    } finally {
      setSaving(false);
    }
  }

  function handleDelete(rec) {
    setConfirmState({
      title: 'වාට්ටු වාර්තාව මකන්නද?',
      message: `${rec.date} දින ${data.wardSettings?.[rec.wardId]?.name || rec.wardId} වාර්තාව මකා දැමීමට අවශ්‍යද?`,
      variant: 'danger',
      confirmLabel: 'මකන්න (Delete)',
      onConfirm: async () => {
        setSaving(true);
        try {
          const next = data.wardRecords.filter((r) => r.id !== rec.id);
          await saveHospitalData({ ...data, wardRecords: next }, 'wardRecords');
          showToast('success', 'වාට්ටු සටහන මකා දමන ලදී.');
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
          <span>Inpatient Wards is currently LOCKED for staff devices (Admin override active).</span>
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

      <form onSubmit={handleSave} className="ayurveda-card rounded-2xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
          <h2 className="text-lg font-extrabold text-emerald-950 flex items-center gap-2">
            <i className="fa-solid fa-bed-pulse text-emerald-700" />
            <span>නේවාසික වාට්ටු දෛනික සංඛ්‍යා ලේඛන (Free Male &amp; Female Wards)</span>
          </h2>
          <span className="text-xs font-bold bg-emerald-100 text-emerald-900 px-3 py-1 rounded-full">
            මුළු ඇඳන්: {activeBeds}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">වාට්ටුව *</label>
            <select
              value={wardId}
              onChange={(e) => setWardId(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm font-bold bg-white"
            >
              <option value="w_male">පිරිමි වාට්ටුව (Male Ward)</option>
              <option value="w_female">ගැහැණු වාට්ටුව (Female Ward)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">දිනය (Date) *</label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              required
              className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm font-bold bg-white"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">භාර වෛද්‍යවරයා</label>
            <input
              type="text"
              value={doctor}
              onChange={(e) => setDoctor(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm bg-white"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 bg-emerald-50/70 p-4 rounded-2xl border border-emerald-200">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">පෙර දින සිටි ගණන</label>
            <input
              type="number"
              min="0"
              value={prevCount}
              onChange={(e) => setPrevCount(toNonNegativeInt(e.target.value))}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-center font-extrabold text-slate-900 bg-white"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-teal-800 mb-1">අද ඇතුළත් වූ (+)</label>
            <input
              type="number"
              min="0"
              value={admitted}
              onChange={(e) => setAdmitted(toNonNegativeInt(e.target.value))}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-center font-extrabold text-teal-900 bg-white"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-rose-800 mb-1">අද පිටව ගිය (-)</label>
            <input
              type="number"
              min="0"
              value={discharged}
              onChange={(e) => setDischarged(toNonNegativeInt(e.target.value))}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-center font-extrabold text-rose-900 bg-white"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-emerald-950 mb-1">අද ඉතිරි ගණන</label>
            <input
              type="number"
              readOnly
              value={remaining}
              className="w-full rounded-xl border border-emerald-400 px-3 py-2 text-center font-extrabold text-emerald-950 bg-emerald-100"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="bg-emerald-800 hover:bg-emerald-900 disabled:bg-slate-400 text-white font-bold px-6 py-2.5 rounded-xl shadow-md transition flex items-center gap-2 text-sm"
          >
            <i className={`fa-solid ${saving ? 'fa-spinner animate-spin' : 'fa-floppy-disk'}`} />
            <span>වාට්ටු දත්ත සුරකින්න</span>
          </button>
        </div>
      </form>

      <section className="ayurveda-card rounded-2xl overflow-hidden">
        <div className="px-6 py-4 bg-slate-50 border-b border-slate-200">
          <h3 className="font-bold text-slate-800">මෑතකදී ඇතුළත් කළ වාට්ටු වාර්තා</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
              <tr>
                <th className="px-4 py-3">දිනය</th>
                <th className="px-4 py-3">වාට්ටුව</th>
                <th className="px-4 py-3 text-center">පෙර සිටි</th>
                <th className="px-4 py-3 text-center">ඇතුළත් වූ (+)</th>
                <th className="px-4 py-3 text-center">පිටව ගිය (-)</th>
                <th className="px-4 py-3 text-center">ඉතිරි ගණන</th>
                <th className="px-4 py-3 text-right">ක්‍රියා</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {recentEntries.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-6 text-center text-slate-400">
                    වාට්ටු වාර්තා හමු නොවීය.
                  </td>
                </tr>
              ) : (
                recentEntries.map((r) => (
                  <tr key={r.id} className="hover:bg-emerald-50/40">
                    <td className="px-4 py-3 font-semibold">{r.date}</td>
                    <td className="px-4 py-3 font-bold text-emerald-950">
                      {data.wardSettings?.[r.wardId]?.name || r.wardId}
                    </td>
                    <td className="px-4 py-3 text-center">{r.prev}</td>
                    <td className="px-4 py-3 text-center font-bold text-teal-800">+{r.admitted}</td>
                    <td className="px-4 py-3 text-center font-bold text-rose-800">-{r.discharged}</td>
                    <td className="px-4 py-3 text-center font-extrabold">{r.remaining}</td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleDelete(r)}
                        className="text-rose-500 hover:bg-rose-50 p-1.5 rounded-lg"
                      >
                        <i className="fa-solid fa-trash" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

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

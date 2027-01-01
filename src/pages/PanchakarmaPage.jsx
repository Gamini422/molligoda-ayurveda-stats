import { useEffect, useMemo, useRef, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth.js';
import { saveHospitalData, subscribeToHospitalData } from '../services/statsService.js';
import {
  DEPT_NAME_EN,
  DEPT_NAME_SI,
  HOSPITAL_NAME_EN,
  HOSPITAL_NAME_SI,
} from '../utils/constants.js';
import {
  generateNextPkAdmissionNo,
  generateNextPkRegNo,
  getTodayStr,
  normalizeRegNo,
} from '../utils/dateCodes.js';
import { exportTableToCSV } from '../utils/csvExport.js';
import { toNonNegativeNumber, validatePkOutpatientEntry } from '../utils/validators.js';
import ModuleLockNotice from '../components/ModuleLockNotice.jsx';
import ConfirmModal from '../components/ConfirmModal.jsx';
import PrintView from '../components/PrintView.jsx';

function getTreatmentFee(treatments, treatmentId, nationality = 'local', plan = 'daily') {
  if (plan === 'pkg_followup') return 0;
  const found = (treatments || []).find((t) => t.id === treatmentId);
  if (!found || found.enabled === false) return 0;
  if (nationality === 'foreign') {
    return plan === 'pkg3'
      ? Number(found.foreignPkg3Fee ?? Math.round((Number(found.foreignFee) || 0) * 2.5))
      : Number(found.foreignFee) || 0;
  }
  return plan === 'pkg3'
    ? Number(found.localPkg3Fee ?? Math.round((Number(found.localFee) || 0) * 2.5))
    : Number(found.localFee) || 0;
}

function formatTreatmentLabel(item) {
  if (item.plan === 'pkg_followup') return `${item.treatmentName} [පැකේජ ඊළඟ දිනය - ගෙවා ඇත]`;
  return `${item.treatmentName}${item.plan === 'pkg3' ? ' [දින 3 පැකේජය]' : ' [දින 1]'}`;
}

function getPkRoomCharge(pkSettings, roomNo, nationality = 'local') {
  const room = pkSettings?.rooms?.find((item) => Number(item.id?.replace('room_', '')) === Number(roomNo));
  if (room) {
    return nationality === 'foreign'
      ? Number(room.foreignDaily) || 0
      : Number(room.localDaily) || 0;
  }
  return nationality === 'foreign'
    ? Number(pkSettings?.roomChargeForeign) || 6000
    : Number(pkSettings?.roomChargeLocal) || 2500;
}

function findPriorPackageBillNo(records, { regNo, patientName }) {
  const normalizedName = String(patientName || '').trim().toLowerCase();
  const normalizedRegNo = normalizeRegNo(regNo);
  return (records || [])
    .filter((r) => {
      if (r.type !== 'outpatient' || !r.billNo) return false;
      const hasPackage = Array.isArray(r.treatments)
        ? r.treatments.some((t) => t.plan === 'pkg3' || t.plan === 'pkg_followup')
        : String(r.treatmentName || '').includes('3');
      if (!hasPackage) return false;
      return (
        (normalizedRegNo && normalizeRegNo(r.regNo) === normalizedRegNo) ||
        (normalizedName && String(r.patientName || '').trim().toLowerCase() === normalizedName)
      );
    })
    .sort((a, b) => String(b.date).localeCompare(String(a.date)))[0]?.billNo || '';
}

function findPriorRoomPackageBillNo(records, { admissionNo, patientName }) {
  const normalizedAdmissionNo = String(admissionNo || '').trim().toUpperCase();
  const normalizedName = String(patientName || '').trim().toLowerCase();
  return (records || [])
    .filter((r) => {
      if (r.type !== 'inpatient_room' || !r.billNo) return false;
      const hasPackage = Array.isArray(r.treatments)
        ? r.treatments.some((t) => t.plan === 'pkg3' || t.plan === 'pkg_followup')
        : false;
      if (!hasPackage) return false;
      return (
        (normalizedAdmissionNo && String(r.admissionNo || '').trim().toUpperCase() === normalizedAdmissionNo) ||
        (normalizedName && String(r.patientName || '').trim().toLowerCase() === normalizedName)
      );
    })
    .sort((a, b) => String(b.date).localeCompare(String(a.date)))[0]?.billNo || '';
}

export default function PanchakarmaPage() {
  const { isAdmin, allowedModules } = useAuth();
  const { isModuleLocked, getLockInfo } = useOutletContext() || {};

  const [data, setData] = useState(null);
  const [mode, setMode] = useState('outpatient'); // outpatient | inpatient
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState(null);
  const [confirmState, setConfirmState] = useState(null);

  // Outpatient form state
  const [opdEditId, setOpdEditId] = useState('');
  const [opdDate, setOpdDate] = useState(getTodayStr());
  const [opdRegNo, setOpdRegNo] = useState('');
  const [opdBillNo, setOpdBillNo] = useState('');
  const [opdName, setOpdName] = useState('');
  const [opdAge, setOpdAge] = useState('');
  const [opdGender, setOpdGender] = useState('පුරුෂ (Male)');
  const [opdNat, setOpdNat] = useState('local');
  const [opdDoctor, setOpdDoctor] = useState('');
  const [opdNote, setOpdNote] = useState('');
  const [opdRows, setOpdRows] = useState([]);
  const [opdSearch, setOpdSearch] = useState('');
  const [opdListFilter, setOpdListFilter] = useState('SELECTED_DATE');
  const [showRegDropdown, setShowRegDropdown] = useState(false);
  const [historyRegNo, setHistoryRegNo] = useState(null);

  // Inpatient paying rooms state (01 - 06)
  const [roomDate, setRoomDate] = useState(getTodayStr());
  const [selectedRoomNo, setSelectedRoomNo] = useState(1);
  const [roomStatus, setRoomStatus] = useState('vacant');
  const [roomAdmNo, setRoomAdmNo] = useState('');
  const [roomBillNo, setRoomBillNo] = useState('');
  const [roomPatientName, setRoomPatientName] = useState('');
  const [roomAge, setRoomAge] = useState('');
  const [roomGender, setRoomGender] = useState('පුරුෂ (Male)');
  const [roomNat, setRoomNat] = useState('local');
  const [roomCharge, setRoomCharge] = useState(2500);
  const [roomNote, setRoomNote] = useState('');
  const [roomRows, setRoomRows] = useState([]);
  const [roomCarriedForward, setRoomCarriedForward] = useState(false);
  const roomDraftDirtyRef = useRef(false);
  const [staySearch, setStaySearch] = useState('');
  const [stayRoomFilter, setStayRoomFilter] = useState('ALL');

  // Print preview state
  const [printState, setPrintState] = useState(null); // { type: 'bill' | 'history', payload, lang }

  useEffect(() => {
    const unsub = subscribeToHospitalData((nextData) => {
      setData(nextData);
      setOpdDoctor((prev) => prev || nextData.pkSettings.doctor || '');
      setOpdRows((prev) => {
        if (prev.length > 0) return prev;
        const firstId = (nextData.pkSettings.treatments || []).find((t) => t.enabled !== false)?.id || '';
        return [{ treatmentId: firstId, plan: 'daily', fee: getTreatmentFee(nextData.pkSettings.treatments, firstId, 'local', 'daily') }];
      });
    });
    return unsub;
  }, []);

  // Auto-generate next Reg No. when creating a new outpatient visit
  useEffect(() => {
    if (!data || opdEditId || opdRegNo) return;
    setOpdRegNo(generateNextPkRegNo(data.pkRecords, opdDate));
  }, [data, opdDate, opdEditId, opdRegNo]);

  const showToast = (type, text) => {
    setToast({ type, text });
    setTimeout(() => setToast((p) => (p?.text === text ? null : p)), 4000);
  };

  // Load selected room data & carry forward ongoing admission (room lock until discharged!)
  const getActiveOngoingAdmission = (rNo, targetDate) => {
    if (!data) return null;
    const prior = data.pkRecords
      .filter((r) => r.type === 'inpatient_room' && Number(r.roomNo) === Number(rNo) && r.date < targetDate)
      .sort((a, b) => String(b.date).localeCompare(String(a.date)));
    if (prior.length === 0) return null;
    const latest = prior[0];
    return latest.status === 'occupied' || latest.status === 'admitted' ? latest : null;
  };

  useEffect(() => {
    if (!data) return;
    if (roomDraftDirtyRef.current) return;

    const treatments = data.pkSettings.treatments || [];
    const found = data.pkRecords.find(
      (r) => r.type === 'inpatient_room' && r.date === roomDate && Number(r.roomNo) === Number(selectedRoomNo)
    );
    const ongoing = !found ? getActiveOngoingAdmission(selectedRoomNo, roomDate) : null;
    const src = found || ongoing;

    const srcAdmissionNo = src?.admissionNo || '';
    const adm =
      srcAdmissionNo && !/^ADM-R/i.test(srcAdmissionNo)
        ? srcAdmissionNo
        : srcAdmissionNo
          ? generateNextPkAdmissionNo(data.pkRecords, roomDate)
          : (!found && !ongoing ? generateNextPkAdmissionNo(data.pkRecords, roomDate) : '');
    const priorSameAdm = adm
      ? data.pkRecords.some(
          (r) =>
            r.type === 'inpatient_room' &&
            Number(r.roomNo) === Number(selectedRoomNo) &&
            r.date < roomDate &&
            String(r.admissionNo || '').toUpperCase() === adm.toUpperCase() &&
            (r.status === 'occupied' || r.status === 'admitted')
        )
      : false;

    const carried = Boolean(ongoing || priorSameAdm);
    setRoomCarriedForward(carried);
    setRoomStatus(found ? found.status : ongoing ? 'occupied' : 'vacant');
    setRoomAdmNo(adm);
    setRoomPatientName(src?.patientName || '');
    setRoomAge(src?.patientAge !== undefined ? String(src.patientAge) : '');
    setRoomGender(src?.patientGender || 'පුරුෂ (Male)');
    const nextNat = src?.nationality || 'local';
    setRoomNat(nextNat);
    const defaultRc = getPkRoomCharge(data.pkSettings, selectedRoomNo, nextNat);
    setRoomCharge(src?.roomCharge !== undefined ? Number(src.roomCharge) : defaultRc);
    setRoomBillNo(src?.billNo || '');
    setRoomNote(found?.note || '');

    if (found && Array.isArray(found.treatments) && found.treatments.length > 0) {
      setRoomRows(
        found.treatments.map((t, index) => ({
          id: `${found.id || 'room'}-${index}-${t.treatmentId}-${t.plan || 'daily'}`,
          treatmentId: t.treatmentId,
          plan: t.plan || 'daily',
          fee: Number(t.fee) || 0,
        }))
      );
    } else {
      const firstId = treatments.find((t) => t.enabled !== false)?.id || '';
      setRoomRows([{
        id: `${roomDate}-${selectedRoomNo}-${firstId}-daily`,
        treatmentId: firstId,
        plan: 'daily',
        fee: getTreatmentFee(treatments, firstId, nextNat, 'daily'),
      }]);
    }
  }, [data, roomDate, selectedRoomNo]);

  const uniquePatients = useMemo(() => {
    const map = {};
    (data?.pkRecords || [])
      .filter((r) => r.type === 'outpatient' && r.regNo)
      .sort((a, b) => String(a.date).localeCompare(String(b.date)))
      .forEach((r) => {
        const norm = normalizeRegNo(r.regNo);
        if (!map[norm]) {
          map[norm] = {
            regNo: norm,
            patientName: r.patientName || '',
            patientAge: r.patientAge ?? '',
            patientGender: r.patientGender || 'පුරුෂ (Male)',
            nationality: r.nationality || 'local',
            visitCount: 0,
          };
        }
        map[norm].visitCount += 1;
        if (r.patientName) map[norm].patientName = r.patientName;
      });
    return Object.values(map).sort((a, b) => a.regNo.localeCompare(b.regNo));
  }, [data]);

  const getVisitNumber = (rec) => {
    const norm = normalizeRegNo(rec.regNo);
    const same = (data?.pkRecords || [])
      .filter((r) => r.type === 'outpatient' && normalizeRegNo(r.regNo) === norm)
      .sort((a, b) => String(a.date).localeCompare(String(b.date)) || String(a.id).localeCompare(String(b.id)));
    const idx = same.findIndex((r) => r.id === rec.id);
    return idx >= 0 ? idx + 1 : 1;
  };

  const opdDayEntries = useMemo(
    () => (data?.pkRecords || []).filter((r) => r.type === 'outpatient' && r.date === opdDate),
    [data, opdDate]
  );

  const opdFilteredList = useMemo(() => {
    const q = opdSearch.trim().toLowerCase();
    if (q) {
      return (data?.pkRecords || [])
        .filter(
          (r) =>
            r.type === 'outpatient' &&
            (normalizeRegNo(r.regNo).toLowerCase().includes(q) ||
            (r.patientName || '').toLowerCase().includes(q) ||
            String(r.billNo || '').toLowerCase().includes(q))
        )
        .sort((a, b) => String(b.date).localeCompare(String(a.date)));
    }
    if (opdListFilter === 'SELECTED_DATE') return opdDayEntries;
    return (data?.pkRecords || [])
      .filter((r) => r.type === 'outpatient')
      .sort((a, b) => String(b.date).localeCompare(String(a.date)))
      .slice(0, 60);
  }, [data, opdSearch, opdListFilter, opdDayEntries]);

  const stayGroups = useMemo(() => {
    const roomRecs = (data?.pkRecords || [])
      .filter((r) => r.type === 'inpatient_room' && r.status !== 'vacant')
      .sort((a, b) => String(a.date).localeCompare(String(b.date)));

    const groups = {};
    roomRecs.forEach((r) => {
      const admKey = String(r.admissionNo || '').trim().toUpperCase();
      const nameKey = String(r.patientName || '').trim().toLowerCase();
      const key = admKey ? `ADM_${admKey}` : `ROOM_${r.roomNo}_${nameKey}`;
      if (!groups[key]) {
        groups[key] = {
          groupKey: key,
          admissionNo: admKey || '-',
          roomNo: r.roomNo,
          patientName: r.patientName || `නේවාසික රෝගී (කාමර 0${r.roomNo})`,
          billNo: r.billNo || '-',
          patientAge: r.patientAge,
          patientGender: r.patientGender || 'පුරුෂ (Male)',
          nationality: r.nationality || 'local',
          days: [],
          totalRoomCharge: 0,
          totalTreatmentFee: 0,
          grandTotal: 0,
        };
      }
      const rc = Number(r.roomCharge) || 0;
      const tf = Number(r.treatmentFee) || 0;
      const tot = Number(r.fee) || rc + tf;
      groups[key].days.push(r);
      groups[key].totalRoomCharge += rc;
      groups[key].totalTreatmentFee += tf;
      groups[key].grandTotal += tot;
      groups[key].roomNo = r.roomNo;
      if (r.patientName) groups[key].patientName = r.patientName;
    });

    const q = staySearch.trim().toLowerCase();
    return Object.values(groups)
      .filter((g) => {
        if (stayRoomFilter !== 'ALL' && String(g.roomNo) !== stayRoomFilter) return false;
        if (!q) return true;
        return g.admissionNo.toLowerCase().includes(q) ||
          g.patientName.toLowerCase().includes(q) ||
          String(g.billNo || '').toLowerCase().includes(q);
      })
      .sort((a, b) => {
        const lastA = a.days[a.days.length - 1]?.date || '';
        const lastB = b.days[b.days.length - 1]?.date || '';
        return lastB.localeCompare(lastA);
      });
  }, [data, staySearch, stayRoomFilter]);

  const hasPerm = isAdmin || Boolean(allowedModules?.panchakarma);
  const locked = isModuleLocked ? isModuleLocked('panchakarma') : false;
  const lockInfo = getLockInfo ? getLockInfo('panchakarma') : {};

  if (!hasPerm) return <ModuleLockNotice moduleKey="panchakarma" type="permission" />;
  if (locked && !isAdmin) {
    return (
      <ModuleLockNotice
        moduleKey="panchakarma"
        type="locked"
        reason={lockInfo.reason}
        updatedBy={lockInfo.updatedBy}
      />
    );
  }

  if (!data) {
    return (
      <div className="ayurveda-card rounded-2xl p-10 text-center text-amber-900">
        <i className="fa-solid fa-spinner animate-spin text-2xl mb-2" />
        <p className="text-sm font-bold">Loading Panchakarma Unit…</p>
      </div>
    );
  }

  const treatments = data.pkSettings.treatments || [];
  const roomNames = data.pkSettings.roomNames || ['කාමර 01', 'කාමර 02', 'කාමර 03', 'කාමර 04', 'කාමර 05', 'කාමර 06'];
  const opdTotalFee = opdRows.reduce((s, r) => s + (Number(r.fee) || 0), 0);
  const roomTreatmentSum = roomRows.reduce((s, r) => s + (Number(r.fee) || 0), 0);
  const roomDailyTotal = roomStatus === 'vacant' ? 0 : (Number(roomCharge) || 0) + roomTreatmentSum;

  const existingPatientMatch = opdRegNo
    ? uniquePatients.find((p) => p.regNo === normalizeRegNo(opdRegNo))
    : null;
  const priorPackageBillNo = findPriorPackageBillNo(data.pkRecords, {
    regNo: opdRegNo,
    patientName: opdName,
  });
  const hasPackageTreatment = opdRows.some((r) => r.plan === 'pkg3' || r.plan === 'pkg_followup');
  const packageBillReused = hasPackageTreatment && priorPackageBillNo && (
    !opdBillNo || opdBillNo.trim() === priorPackageBillNo
  );
  const roomHasPackageTreatment = roomRows.some((r) => r.plan === 'pkg3' || r.plan === 'pkg_followup');
  const priorRoomPackageBillNo = findPriorRoomPackageBillNo(data.pkRecords, {
    admissionNo: roomAdmNo,
    patientName: roomPatientName,
  });
  const roomPackageBillReused = roomHasPackageTreatment && priorRoomPackageBillNo &&
    (!roomBillNo || roomBillNo.trim() === priorRoomPackageBillNo);

  function resetOpdForm(targetDate = opdDate) {
    const firstId = treatments.find((t) => t.enabled !== false)?.id || '';
    setOpdEditId('');
    setOpdRegNo(generateNextPkRegNo(data.pkRecords, targetDate));
    setOpdBillNo('');
    setOpdName('');
    setOpdAge('');
    setOpdGender('පුරුෂ (Male)');
    setOpdNat('local');
    setOpdNote('');
    setOpdRows([{ treatmentId: firstId, plan: 'daily', fee: getTreatmentFee(treatments, firstId, 'local', 'daily') }]);
  }

  function startReturnVisit(patient) {
    setMode('outpatient');
    setOpdEditId('');
    setOpdRegNo(patient.regNo);
    setOpdBillNo('');
    setOpdName(patient.patientName || '');
    setOpdAge(patient.patientAge !== undefined ? String(patient.patientAge) : '');
    setOpdGender(patient.patientGender || 'පුරුෂ (Male)');
    const nextNat = patient.nationality || 'local';
    setOpdNat(nextNat);
    setOpdRows((prev) =>
      prev.map((row) => ({
        ...row,
        fee: getTreatmentFee(treatments, row.treatmentId, nextNat, row.plan),
      }))
    );
    setShowRegDropdown(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handleOpdNatChange(nextNat) {
    setOpdNat(nextNat);
    setOpdRows((prev) =>
      prev.map((row) => ({
        ...row,
        fee: getTreatmentFee(treatments, row.treatmentId, nextNat, row.plan),
      }))
    );
  }

  function updateOpdRow(index, patch) {
    setOpdRows((prev) =>
      prev.map((row, idx) => {
        if (idx !== index) return row;
        const next = { ...row, ...patch };
        if (patch.treatmentId !== undefined || patch.plan !== undefined) {
          next.fee = getTreatmentFee(treatments, next.treatmentId, opdNat, next.plan);
        }
        return next;
      })
    );
  }

  async function handleSaveOpd(e) {
    e.preventDefault();
    const errMsg = validatePkOutpatientEntry({ date: opdDate, patientName: opdName, treatments: opdRows });
    if (errMsg) {
      showToast('error', errMsg);
      return;
    }
    const effectiveBillNo = opdBillNo.trim() || (hasPackageTreatment ? priorPackageBillNo : '');
    if (!effectiveBillNo) {
      showToast('error', 'බිල් අංකය ඇතුළත් කරන්න (Bill No. required).');
      return;
    }

    const normReg = normalizeRegNo(opdRegNo || generateNextPkRegNo(data.pkRecords, opdDate));
    const list = opdRows.map((row) => {
      const tObj = treatments.find((t) => t.id === row.treatmentId);
      return {
        treatmentId: row.treatmentId,
        treatmentName: tObj ? tObj.name : 'ප්‍රතිකාරය',
        plan: row.plan || 'daily',
        fee: toNonNegativeNumber(row.fee),
      };
    });
    const totalFee = list.reduce((s, r) => s + r.fee, 0);
    const payload = {
      id: opdEditId || `pk_opd_${Date.now()}`,
      type: 'outpatient',
      date: opdDate,
      regNo: normReg,
      billNo: effectiveBillNo,
      doctor: opdDoctor.trim() || data.pkSettings.doctor,
      patientName: opdName.trim(),
      patientAge: opdAge === '' ? '' : parseInt(opdAge, 10),
      patientGender: opdGender,
      nationality: opdNat,
      treatments: list,
      treatmentName: list.map(formatTreatmentLabel).join(' + '),
      fee: totalFee,
      note: opdNote.trim(),
    };

    setSaving(true);
    try {
      const next = [...data.pkRecords];
      if (opdEditId) {
        const idx = next.findIndex((r) => r.id === opdEditId);
        if (idx !== -1) next[idx] = payload;
      } else {
        next.push(payload);
      }
      await saveHospitalData({ ...data, pkRecords: next }, 'pkRecords');
      showToast('success', `${normReg} - ${payload.patientName} සටහන සුරකින ලදී!`);
      resetOpdForm(opdDate);
    } catch (err) {
      showToast('error', err?.message || 'Save failed.');
    } finally {
      setSaving(false);
    }
  }

  function handleEditOpd(rec) {
    setMode('outpatient');
    setOpdEditId(rec.id);
    setOpdDate(rec.date);
    setOpdRegNo(rec.regNo || '');
    setOpdBillNo(rec.billNo || '');
    setOpdName(rec.patientName || '');
    setOpdAge(rec.patientAge !== undefined ? String(rec.patientAge) : '');
    setOpdGender(rec.patientGender || 'පුරුෂ (Male)');
    setOpdNat(rec.nationality || 'local');
    setOpdDoctor(rec.doctor || '');
    setOpdNote(rec.note || '');
    setOpdRows(
      Array.isArray(rec.treatments) && rec.treatments.length > 0
        ? rec.treatments.map((t) => ({
            treatmentId: t.treatmentId,
            plan: t.plan || 'daily',
            fee: Number(t.fee) || 0,
          }))
        : [{ treatmentId: treatments.find((t) => t.enabled !== false)?.id || '', plan: 'daily', fee: Number(rec.fee) || 0 }]
    );
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handleDeleteOpd(rec) {
    setConfirmState({
      title: 'රෝගී සටහන මකන්නද?',
      message: `${rec.regNo} (${rec.patientName}) - ${rec.date} බාහිර ප්‍රතිකාර සටහන මකන්නද?`,
      variant: 'danger',
      confirmLabel: 'මකන්න',
      onConfirm: async () => {
        setSaving(true);
        try {
          const next = data.pkRecords.filter((r) => r.id !== rec.id);
          await saveHospitalData({ ...data, pkRecords: next }, 'pkRecords');
          showToast('success', 'රෝගී සටහන මකා දමන ලදී.');
        } catch (err) {
          showToast('error', err?.message || 'Delete failed.');
        } finally {
          setSaving(false);
          setConfirmState(null);
        }
      },
    });
  }

  function handleRoomNatChange(nextNat) {
    roomDraftDirtyRef.current = true;
    setRoomNat(nextNat);
    const defaultRc = getPkRoomCharge(data.pkSettings, selectedRoomNo, nextNat);
    setRoomCharge(defaultRc);
    setRoomRows((prev) =>
      prev.map((row) => ({
        ...row,
        fee: getTreatmentFee(treatments, row.treatmentId, nextNat, row.plan),
      }))
    );
  }

  function updateRoomRow(index, patch) {
    roomDraftDirtyRef.current = true;
    setRoomRows((prev) =>
      prev.map((row, idx) => {
        if (idx !== index) return row;
        const next = { ...row, ...patch };
        if (patch.treatmentId !== undefined || patch.plan !== undefined) {
          next.fee = getTreatmentFee(treatments, next.treatmentId, roomNat, next.plan);
        }
        return next;
      })
    );
  }

  async function handleSaveRoom(e) {
    e.preventDefault();
    const ongoing = getActiveOngoingAdmission(selectedRoomNo, roomDate);
    if (ongoing && roomStatus === 'vacant') {
      showToast('error', `මෙම කාමරයේ ${ongoing.patientName} (${ongoing.admissionNo}) නේවාසිකව සිටී. පළමුව Discharged කරන්න.`);
      return;
    }

    const enteredAdm = roomAdmNo.trim().toUpperCase();
    if (ongoing && enteredAdm && enteredAdm !== String(ongoing.admissionNo || '').toUpperCase()) {
      showToast('error', `කාමරයේ ${ongoing.admissionNo} රෝගියා තවමත් සිටින බැවින් නව Admission No. ඇතුළත් කළ නොහැක.`);
      return;
    }

    setSaving(true);
    try {
      const next = data.pkRecords.filter(
        (r) => !(r.type === 'inpatient_room' && r.date === roomDate && Number(r.roomNo) === Number(selectedRoomNo))
      );

      if (roomStatus !== 'vacant') {
        const list = roomRows.map((row) => {
          const tObj = treatments.find((t) => t.id === row.treatmentId);
          return {
            treatmentId: row.treatmentId,
            treatmentName: tObj ? tObj.name : 'ප්‍රතිකාරය',
            plan: row.plan || 'daily',
            fee: toNonNegativeNumber(row.fee),
          };
        });
        const tSum = list.reduce((s, r) => s + r.fee, 0);
        const rc = toNonNegativeNumber(roomCharge);
        const effectiveRoomBillNo = roomBillNo.trim() || (roomHasPackageTreatment ? priorRoomPackageBillNo : '');
        if (!effectiveRoomBillNo) {
          throw new Error('බිල් අංකය ඇතුළත් කරන්න (Bill No. required).');
        }
        const finalAdm =
          enteredAdm && !/^ADM-R/i.test(enteredAdm)
            ? enteredAdm
            : generateNextPkAdmissionNo(next, roomDate);
        next.push({
          id: `pk_room_${roomDate}_${selectedRoomNo}`,
          type: 'inpatient_room',
          date: roomDate,
          doctor: data.pkSettings.doctor,
          roomNo: Number(selectedRoomNo),
          status: roomStatus,
          admissionNo: finalAdm,
          billNo: effectiveRoomBillNo,
          patientName: roomPatientName.trim() || `නේවාසික රෝගී (${roomNames[selectedRoomNo - 1]})`,
          patientAge: roomAge === '' ? '' : parseInt(roomAge, 10),
          patientGender: roomGender,
          nationality: roomNat,
          roomCharge: rc,
          treatments: list,
          treatmentName: list.map(formatTreatmentLabel).join(' + '),
          treatmentFee: tSum,
          fee: rc + tSum,
          note: roomNote.trim(),
        });
      }

      await saveHospitalData({ ...data, pkRecords: next }, 'pkRecords');
      roomDraftDirtyRef.current = false;
      showToast(
        'success',
        roomStatus === 'discharged'
          ? `රෝගියා Discharged ලෙස සටහන් විය. දැන් කාමර 0${selectedRoomNo} විවෘතයි!`
          : `කාමර 0${selectedRoomNo} (${roomDate}) දත්ත සුරකින ලදී!`
      );
    } catch (err) {
      showToast('error', err?.message || 'Room save failed.');
    } finally {
      setSaving(false);
    }
  }

  // History modal data
  const historyVisits = historyRegNo
    ? data.pkRecords
        .filter((r) => r.type === 'outpatient' && normalizeRegNo(r.regNo) === historyRegNo)
        .sort((a, b) => String(a.date).localeCompare(String(b.date)))
    : [];

  // Summary strip values for outpatient date
  const dayIncome = opdDayEntries.reduce((s, r) => s + (Number(r.fee) || 0), 0);
  const maleCnt = opdDayEntries.filter((r) => (r.patientGender || '').includes('පුරුෂ')).length;
  const femaleCnt = opdDayEntries.filter((r) => (r.patientGender || '').includes('ස්ත්‍රී')).length;
  const localCnt = opdDayEntries.filter((r) => (r.nationality || 'local') === 'local').length;
  const foreignCnt = opdDayEntries.filter((r) => r.nationality === 'foreign').length;

  const filteredDropdownPatients = uniquePatients.filter((p) => {
    const q = opdRegNo.trim().toLowerCase();
    if (!q) return true;
    return p.regNo.toLowerCase().includes(q) || p.patientName.toLowerCase().includes(q);
  });

  return (
    <div className="space-y-6">
      {locked && isAdmin && (
        <div className="rounded-xl bg-amber-50 border border-amber-300 px-4 py-3 text-xs font-bold text-amber-950 flex items-center gap-2">
          <i className="fa-solid fa-lock text-amber-700" />
          <span>Panchakarma Unit is currently LOCKED for staff devices (Admin override active).</span>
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

      {/* Mode Switcher */}
      <div className="flex flex-wrap gap-2.5">
        <button
          type="button"
          onClick={() => setMode('outpatient')}
          className={`px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition flex items-center gap-2 ${
            mode === 'outpatient'
              ? 'bg-amber-700 text-white shadow-sm'
              : 'bg-white text-slate-700 border border-slate-200 hover:bg-amber-50'
          }`}
        >
          <i className="fa-solid fa-person-walking" />
          <span>බාහිර පංචකර්ම ප්‍රතිකාර (Outpatient)</span>
        </button>
        <button
          type="button"
          onClick={() => setMode('inpatient')}
          className={`px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition flex items-center gap-2 ${
            mode === 'inpatient'
              ? 'bg-amber-700 text-white shadow-sm'
              : 'bg-white text-slate-700 border border-slate-200 hover:bg-amber-50'
          }`}
        >
          <i className="fa-solid fa-door-closed" />
          <span>නේවාසික ගෙවන කාමර (Rooms 01–06)</span>
        </button>
      </div>

      {/* OUTPATIENT MODE */}
      {mode === 'outpatient' && (
        <div className="space-y-6">
          <form onSubmit={handleSaveOpd} className="ayurveda-card rounded-2xl p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
              <div>
                <h2 className="text-lg font-extrabold text-amber-950">
                  බාහිර පංචකර්ම රෝගී ලියාපදිංචිය සහ ප්‍රතිකාර
                </h2>
                {opdEditId && (
                  <span className="inline-block mt-1 px-2.5 py-0.5 text-xs font-bold bg-amber-100 text-amber-900 rounded-full">
                    සංස්කරණ ප්‍රකාරය (Edit Mode)
                  </span>
                )}
              </div>
              <div className="text-right">
                <span className="text-xs text-slate-500 block">මුළු ගාස්තුව:</span>
                <span className="text-lg font-extrabold text-emerald-900">
                  රු. {opdTotalFee.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                </span>
              </div>
            </div>

            {existingPatientMatch && !opdEditId && (
              <div className="rounded-xl p-3 bg-blue-50 border border-blue-200 text-blue-950 text-xs flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold">
                  {existingPatientMatch.regNo} ({existingPatientMatch.patientName}) — මෙය{' '}
                  {existingPatientMatch.visitCount + 1} වන නැවත පැමිණීමයි.
                </span>
                <button
                  type="button"
                  onClick={() => setHistoryRegNo(existingPatientMatch.regNo)}
                  className="underline font-extrabold text-blue-800"
                >
                  පෙර ප්‍රතිකාර ඉතිහාසය බලන්න
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-5 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">දිනය (Date) *</label>
                <input
                  type="date"
                  value={opdDate}
                  onChange={(e) => {
                    const nextDate = e.target.value;
                    setOpdDate(nextDate);
                    if (!opdEditId && !existingPatientMatch) {
                      setOpdRegNo(generateNextPkRegNo(data.pkRecords, nextDate));
                    }
                  }}
                  required
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-bold bg-white"
                />
              </div>

              <div className="relative">
                <label className="block text-xs font-bold text-amber-900 mb-1">
                  ලියාපදිංචි අංකය (Reg No.) *
                </label>
                <div className="flex gap-1">
                  <div className="relative flex-1">
                    <input
                      type="text"
                      value={opdRegNo}
                      onFocus={() => setShowRegDropdown(true)}
                      onChange={(e) => {
                        setOpdRegNo(e.target.value.toUpperCase());
                        setShowRegDropdown(true);
                      }}
                      placeholder="A-001"
                      required
                      className="w-full rounded-xl border border-amber-300 px-3 py-2 text-sm font-extrabold uppercase bg-amber-50/40"
                    />
                    {showRegDropdown && filteredDropdownPatients.length > 0 && (
                      <div className="absolute left-0 right-0 top-full mt-1 bg-white border border-slate-300 rounded-xl shadow-xl z-40 max-h-48 overflow-y-auto divide-y divide-slate-100">
                        {filteredDropdownPatients.slice(0, 20).map((p) => (
                          <button
                            key={p.regNo}
                            type="button"
                            onMouseDown={() => startReturnVisit(p)}
                            className="w-full text-left px-3 py-2 hover:bg-amber-50 flex items-center justify-between gap-2 text-xs"
                          >
                            <span className="truncate">
                              <strong className="text-amber-900">{p.regNo}</strong> {p.patientName}
                            </span>
                            <span className="text-[10px] font-bold bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded shrink-0">
                              {p.visitCount}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      resetOpdForm(opdDate);
                      setShowRegDropdown(false);
                    }}
                    className="bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold px-2.5 py-2 rounded-xl shrink-0"
                    title="Auto next Reg No. (month letters exclude 'I')"
                  >
                    Auto
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-amber-900 mb-1">
                  බිල් අංකය / Bill No *
                </label>
                <input
                  type="text"
                  value={opdBillNo}
                  onChange={(e) => setOpdBillNo(e.target.value)}
                  placeholder="Bill No."
                  required={!hasPackageTreatment || !priorPackageBillNo}
                  className="w-full rounded-xl border border-amber-300 px-3 py-2 text-sm font-extrabold bg-amber-50/40"
                />
                {packageBillReused && (
                  <span className="inline-block mt-1 px-2 py-0.5 rounded-full bg-teal-100 text-teal-900 text-[10px] font-bold">
                    Package Bill Reused
                  </span>
                )}
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-slate-700 mb-1">රෝගියාගේ නම *</label>
                <input
                  type="text"
                  value={opdName}
                  onChange={(e) => setOpdName(e.target.value)}
                  required
                  placeholder="රෝගියාගේ සම්පූර්ණ නම"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">වයස (Age)</label>
                <input
                  type="number"
                  min="0"
                  max="125"
                  value={opdAge}
                  onChange={(e) => setOpdAge(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-bold bg-white"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">ස්ත්‍රී / පුරුෂ</label>
                <select
                  value={opdGender}
                  onChange={(e) => setOpdGender(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold bg-white"
                >
                  <option value="පුරුෂ (Male)">පුරුෂ (Male)</option>
                  <option value="ස්ත්‍රී (Female)">ස්ත්‍රී (Female)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">දේශීය / විදේශීය</label>
                <select
                  value={opdNat}
                  onChange={(e) => handleOpdNatChange(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-bold bg-white"
                >
                  <option value="local">දේශීය (Local)</option>
                  <option value="foreign">විදේශීය (Foreign)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">භාර වෛද්‍යවරයා</label>
                <input
                  type="text"
                  value={opdDoctor}
                  onChange={(e) => setOpdDoctor(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                />
              </div>
            </div>

            {/* Multiple Treatments */}
            <div className="bg-amber-50/70 border border-amber-200 rounded-2xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-bold text-amber-950">
                  ලබා දෙන පංචකර්ම ප්‍රතිකාර (දින 1 / දින 3 පැකේජය / පැකේජ ඊළඟ දිනය)
                </label>
                <button
                  type="button"
                  onClick={() => {
                    const firstId = treatments.find((t) => t.enabled !== false)?.id || '';
                    setOpdRows((prev) => [
                      ...prev,
                      { treatmentId: firstId, plan: 'daily', fee: getTreatmentFee(treatments, firstId, opdNat, 'daily') },
                    ]);
                  }}
                  className="bg-amber-700 hover:bg-amber-800 text-white text-xs font-bold px-3 py-1.5 rounded-lg"
                >
                  <i className="fa-solid fa-plus mr-1" /> ප්‍රතිකාරයක් එක් කරන්න
                </button>
              </div>

              <div className="space-y-2">
                {opdRows.map((row, idx) => (
                  <div
                    key={idx}
                    className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center bg-white p-2.5 rounded-xl border border-amber-200"
                  >
                    <select
                      value={row.treatmentId}
                      onChange={(e) => updateOpdRow(idx, { treatmentId: e.target.value })}
                      className="sm:col-span-5 rounded-lg border border-slate-300 px-2.5 py-2 text-xs font-semibold bg-white"
                    >
                      {treatments.filter((t) => t.enabled !== false).map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name} (රු. {getTreatmentFee(treatments, t.id, opdNat, row.plan).toLocaleString()})
                        </option>
                      ))}
                    </select>
                    <select
                      value={row.plan}
                      onChange={(e) => updateOpdRow(idx, { plan: e.target.value })}
                      className="sm:col-span-3 rounded-lg border border-amber-300 px-2 py-2 text-xs font-bold text-amber-950 bg-amber-50/50"
                    >
                      <option value="daily">දින 1 (Daily)</option>
                      <option value="pkg3">දින 3 පැකේජය (3-Day Pkg)</option>
                      <option value="pkg_followup">පැකේජ ඊළඟ දිනය (රු. 0)</option>
                    </select>
                    <input
                      type="number"
                      min="0"
                      step="50"
                      value={row.fee}
                      onChange={(e) => updateOpdRow(idx, { fee: toNonNegativeNumber(e.target.value) })}
                      className="sm:col-span-3 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-extrabold text-right text-emerald-900 bg-white"
                    />
                    <div className="sm:col-span-1 text-right">
                      <button
                        type="button"
                        disabled={opdRows.length <= 1}
                        onClick={() => setOpdRows((prev) => prev.filter((_, i) => i !== idx))}
                        className="text-rose-500 disabled:text-slate-300 hover:bg-rose-50 p-1.5 rounded-lg text-xs"
                      >
                        <i className="fa-solid fa-trash-can" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
              <input
                type="text"
                value={opdNote}
                onChange={(e) => setOpdNote(e.target.value)}
                placeholder="විශේෂ සටහන් (විකල්ප)"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => resetOpdForm(opdDate)}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold"
                >
                  හිස් කරන්න
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2.5 rounded-xl bg-amber-700 hover:bg-amber-800 disabled:bg-slate-400 text-white text-sm font-bold shadow-md flex items-center gap-2"
                >
                  <i className={`fa-solid ${saving ? 'fa-spinner animate-spin' : 'fa-floppy-disk'}`} />
                  <span>{opdEditId ? 'වෙනස්කම් සුරකින්න' : 'රෝගියා එක් කරන්න'}</span>
                </button>
              </div>
            </div>
          </form>

          {/* Daily Summary Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="ayurveda-card rounded-xl p-3.5">
              <span className="text-[11px] text-slate-500 block">{opdDate} පැමිණීම්:</span>
              <span className="text-lg font-extrabold text-slate-900">{opdDayEntries.length}</span>
            </div>
            <div className="ayurveda-card rounded-xl p-3.5">
              <span className="text-[11px] text-slate-500 block">එදින බාහිර ආදායම:</span>
              <span className="text-lg font-extrabold text-emerald-800">රු. {dayIncome.toLocaleString()}</span>
            </div>
            <div className="ayurveda-card rounded-xl p-3.5">
              <span className="text-[11px] text-slate-500 block">පුරුෂ / ස්ත්‍රී:</span>
              <span className="text-lg font-extrabold text-teal-900">{maleCnt} / {femaleCnt}</span>
            </div>
            <div className="ayurveda-card rounded-xl p-3.5">
              <span className="text-[11px] text-slate-500 block">දේශීය / විදේශීය:</span>
              <span className="text-lg font-extrabold text-amber-800">{localCnt} / {foreignCnt}</span>
            </div>
          </div>

          {/* Outpatient Table */}
          <section className="ayurveda-card rounded-2xl overflow-hidden">
            <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <h3 className="font-bold text-slate-800">බාහිර පංචකර්ම රෝගී ලේඛනය</h3>
              <div className="flex flex-wrap gap-2">
                <input
                  type="text"
                  value={opdSearch}
                  onChange={(e) => setOpdSearch(e.target.value)}
                  placeholder="Bill No., Reg No. හෝ නම සොයන්න..."
                  className="rounded-xl border border-slate-300 px-3 py-1.5 text-xs bg-white"
                />
                <select
                  value={opdListFilter}
                  onChange={(e) => setOpdListFilter(e.target.value)}
                  className="rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-bold bg-white"
                >
                  <option value="SELECTED_DATE">තෝරාගත් දිනයේ රෝගීන්</option>
                  <option value="ALL_RECENT">මෑතකදී පැමිණි සියලුම රෝගීන්</option>
                </select>
                <button
                  type="button"
                  onClick={() => setPrintState({ type: 'opd_list', payload: opdFilteredList, lang: 'si' })}
                  className="rounded-xl bg-slate-800 hover:bg-slate-900 text-white px-3 py-1.5 text-xs font-bold"
                >
                  <i className="fa-solid fa-print mr-1" /> Print OPD List
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs sm:text-sm text-left">
                <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-3">Reg No.</th>
                    <th className="px-4 py-3">බිල් අංකය / Bill No</th>
                    <th className="px-4 py-3">පැමිණීම</th>
                    <th className="px-4 py-3">දිනය</th>
                    <th className="px-4 py-3">රෝගියාගේ නම</th>
                    <th className="px-4 py-3 text-center">වර්ගය</th>
                    <th className="px-4 py-3">ප්‍රතිකාර</th>
                    <th className="px-4 py-3 text-right">ගාස්තුව</th>
                    <th className="px-4 py-3 text-right">ක්‍රියා</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {opdFilteredList.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="px-4 py-8 text-center text-slate-400">
                        රෝගී සටහන් හමු නොවීය.
                      </td>
                    </tr>
                  ) : (
                    opdFilteredList.map((r) => {
                      const normReg = normalizeRegNo(r.regNo || '-');
                      const vNum = getVisitNumber(r);
                      return (
                        <tr key={r.id} className="hover:bg-amber-50/40">
                          <td className="px-4 py-3 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => setHistoryRegNo(normReg)}
                              className="font-extrabold text-amber-900 hover:underline"
                            >
                              {normReg}
                            </button>
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap font-extrabold text-amber-900">
                            {r.billNo || '-'}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <span
                              className={`px-2 py-0.5 text-[11px] font-bold rounded-full ${
                                vNum === 1 ? 'bg-teal-100 text-teal-900' : 'bg-blue-100 text-blue-900'
                              }`}
                            >
                              {vNum === 1 ? '1 වන' : `නැවත (${vNum})`}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-xs font-semibold text-slate-600 whitespace-nowrap">
                            {r.date}
                          </td>
                          <td className="px-4 py-3 font-bold text-slate-900">{r.patientName}</td>
                          <td className="px-4 py-3 text-center">
                            <span
                              className={`px-2 py-0.5 text-[11px] font-bold rounded-full ${
                                r.nationality === 'foreign'
                                  ? 'bg-amber-100 text-amber-900'
                                  : 'bg-emerald-100 text-emerald-900'
                              }`}
                            >
                              {r.nationality === 'foreign' ? 'විදේශීය' : 'දේශීය'}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-xs">{r.treatmentName}</td>
                          <td className="px-4 py-3 text-right font-extrabold text-emerald-900 whitespace-nowrap">
                            රු. {(Number(r.fee) || 0).toLocaleString()}
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() =>
                                setPrintState({
                                  type: 'opd_receipt',
                                  payload: r,
                                  lang: r.nationality === 'foreign' ? 'en' : 'si',
                                })
                              }
                              className="text-slate-700 hover:bg-slate-100 p-1.5 rounded-lg"
                              title="Print Receipt / Slip"
                            >
                              <i className="fa-solid fa-print" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleEditOpd(r)}
                              className="text-teal-700 hover:bg-teal-50 p-1.5 rounded-lg"
                            >
                              <i className="fa-solid fa-pen" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteOpd(r)}
                              className="text-rose-500 hover:bg-rose-50 p-1.5 rounded-lg ml-1"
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
        </div>
      )}

      {/* INPATIENT PAYING ROOMS (01 - 06) */}
      {mode === 'inpatient' && (
        <div className="space-y-6">
          <form onSubmit={handleSaveRoom} className="ayurveda-card rounded-2xl p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
              <div>
                <h2 className="text-lg font-extrabold text-amber-950">
                  නේවාසික ගෙවන කාමර (Rooms 01–06) දෛනික කළමනාකරණය
                </h2>
                <p className="text-xs text-slate-500">
                  රෝගියා Discharged කරන තුරු කාමරය ඔහුට Lock වී පවතී (Multi-day billing).
                </p>
              </div>
              <div className="text-right">
                <span className="text-xs text-slate-500 block">දෛනික මුළු ගාස්තුව:</span>
                <span className="text-lg font-extrabold text-emerald-900">
                  රු. {roomDailyTotal.toLocaleString()}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">දිනය (Date) *</label>
                <input
                  type="date"
                  value={roomDate}
                  onChange={(e) => {
                    roomDraftDirtyRef.current = false;
                    setRoomDate(e.target.value);
                  }}
                  required
                  className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm font-bold bg-white"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-amber-900 mb-1">කාමරය (01–06)</label>
                <select
                  value={selectedRoomNo}
                  onChange={(e) => {
                    roomDraftDirtyRef.current = false;
                    setSelectedRoomNo(Number(e.target.value));
                  }}
                  className="w-full rounded-xl border border-amber-300 px-3 py-2.5 text-sm font-extrabold text-amber-950 bg-amber-50/40"
                >
                  {[1, 2, 3, 4, 5, 6].map((no) => (
                    <option
                      key={no}
                      value={no}
                      disabled={data.pkSettings?.rooms?.find((room) => Number(room.id?.replace('room_', '')) === no)?.enabled === false}
                    >
                      {roomNames[no - 1] || `කාමර 0${no}`} (Room 0{no})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Room Status Pills */}
            <div className="flex flex-wrap items-center gap-2">
              {[1, 2, 3, 4, 5, 6].map((no) => {
                const found = data.pkRecords.find(
                  (r) => r.type === 'inpatient_room' && r.date === roomDate && Number(r.roomNo) === no && r.status !== 'vacant'
                );
                const activePrior = !found ? getActiveOngoingAdmission(no, roomDate) : null;
                const occ = Boolean(found || activePrior);
                const active = selectedRoomNo === no;
                return (
                  <button
                    key={no}
                    type="button"
                    onClick={() => {
                      roomDraftDirtyRef.current = false;
                      setSelectedRoomNo(no);
                    }}
                    className={`px-3 py-1 rounded-full border text-xs font-bold transition ${
                      active
                        ? 'bg-amber-800 text-white border-amber-900'
                        : occ
                          ? 'bg-amber-50 text-amber-950 border-amber-300'
                          : 'bg-slate-50 text-slate-600 border-slate-200'
                    }`}
                  >
                    {roomNames[no - 1] || `කාමර 0${no}`} • {found ? found.patientName : activePrior ? `${activePrior.patientName} (Lock)` : 'හිස්'}
                  </button>
                );
              })}
            </div>

            {roomCarriedForward && (
              <div className="rounded-xl p-3 bg-teal-900 text-white text-xs flex flex-wrap items-center justify-between gap-2">
                <span className="flex items-center gap-2">
                  <i className="fa-solid fa-lock text-amber-300" />
                  <span>
                    <strong>{roomAdmNo} ({roomPatientName})</strong> නේවාසිකව සිටී. Discharged කරන තුරු වෙනත් රෝගියෙකු ඇතුළත් කළ නොහැක.
                  </span>
                </span>
              </div>
            )}

            <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-3">
              <span className="font-bold text-slate-900">
                {roomNames[selectedRoomNo - 1] || `කාමර 0${selectedRoomNo}`}
              </span>
              <select
                value={roomStatus}
                onChange={(e) => {
                  roomDraftDirtyRef.current = true;
                  setRoomStatus(e.target.value);
                }}
                className="rounded-xl border border-slate-300 px-3 py-1.5 text-xs sm:text-sm font-bold bg-white"
              >
                {!roomCarriedForward && <option value="vacant">හිස් (Vacant)</option>}
                <option value="occupied">නේවාසිකයි (Occupied)</option>
                {!roomCarriedForward && <option value="admitted">අද ඇතුළත් වූ (Admitted)</option>}
                <option value="discharged">අද පිටව ගිය (Discharged - කාමරය නිදහස් කරන්න)</option>
              </select>
            </div>

            <div className={roomStatus === 'vacant' ? 'opacity-50 pointer-events-none space-y-4' : 'space-y-4'}>
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-3">
                  <label className="block text-xs font-bold text-teal-900 mb-1">Admission No.</label>
                  <input
                    type="text"
                    readOnly={roomCarriedForward}
                    value={roomAdmNo}
                    onChange={(e) => {
                      roomDraftDirtyRef.current = true;
                      setRoomAdmNo(e.target.value.toUpperCase());
                    }}
                    placeholder={generateNextPkAdmissionNo(data.pkRecords, roomDate)}
                    className={`w-full rounded-xl border border-teal-300 px-3 py-2 text-sm font-bold uppercase ${
                      roomCarriedForward ? 'bg-slate-100 text-slate-600' : 'bg-teal-50/40'
                    }`}
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="block text-xs font-bold text-amber-900 mb-1">බිල් අංකය / Bill No *</label>
                  <input
                    type="text"
                    value={roomBillNo}
                    onChange={(e) => {
                      roomDraftDirtyRef.current = true;
                      setRoomBillNo(e.target.value);
                    }}
                    required={roomStatus !== 'vacant' && (!roomHasPackageTreatment || !priorRoomPackageBillNo)}
                    placeholder="Bill No."
                    className="w-full rounded-xl border border-amber-300 px-3 py-2 text-sm font-extrabold bg-amber-50/40"
                  />
                  {roomPackageBillReused && (
                    <span className="inline-block mt-1 px-2 py-0.5 rounded-full bg-teal-100 text-teal-900 text-[10px] font-bold">
                      Package Bill Reused
                    </span>
                  )}
                </div>
                <div className="sm:col-span-4">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">රෝගියාගේ නම</label>
                  <input
                    type="text"
                    readOnly={roomCarriedForward}
                    value={roomPatientName}
                    onChange={(e) => {
                      roomDraftDirtyRef.current = true;
                      setRoomPatientName(e.target.value);
                    }}
                    className={`w-full rounded-xl border border-slate-300 px-3 py-2 text-sm ${
                      roomCarriedForward ? 'bg-slate-100 text-slate-600' : 'bg-white'
                    }`}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">වයස</label>
                  <input
                    type="number"
                    readOnly={roomCarriedForward}
                    value={roomAge}
                    onChange={(e) => {
                      roomDraftDirtyRef.current = true;
                      setRoomAge(e.target.value);
                    }}
                    className={`w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-bold text-center ${
                      roomCarriedForward ? 'bg-slate-100 text-slate-600' : 'bg-white'
                    }`}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">ස්ත්‍රී / පුරුෂ</label>
                  <select
                    disabled={roomCarriedForward}
                    value={roomGender}
                    onChange={(e) => {
                      roomDraftDirtyRef.current = true;
                      setRoomGender(e.target.value);
                    }}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold bg-white disabled:bg-slate-100"
                  >
                    <option value="පුරුෂ (Male)">පුරුෂ (Male)</option>
                    <option value="ස්ත්‍රී (Female)">ස්ත්‍රී (Female)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">දේශීය / විදේශීය</label>
                  <select
                    disabled={roomCarriedForward}
                    value={roomNat}
                    onChange={(e) => handleRoomNatChange(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-bold bg-white disabled:bg-slate-100"
                  >
                    <option value="local">දේශීය (Local)</option>
                    <option value="foreign">විදේශීය (Foreign)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">දෛනික කාමර ගාස්තුව (රු.)</label>
                  <input
                    type="number"
                    min="0"
                    step="50"
                    value={roomCharge}
                    onChange={(e) => {
                      roomDraftDirtyRef.current = true;
                      setRoomCharge(toNonNegativeNumber(e.target.value));
                    }}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-bold bg-white"
                  />
                </div>
              </div>

              <div className="bg-amber-50/50 p-3.5 rounded-xl border border-amber-200 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-amber-950">සිදු කළ ප්‍රතිකාර</span>
                  <button
                    type="button"
                    onClick={() => {
                      roomDraftDirtyRef.current = true;
                      const firstId = treatments.find((t) => t.enabled !== false)?.id || '';
                      setRoomRows((prev) => [
                        ...prev,
                        {
                          id: `${roomDate}-${selectedRoomNo}-${firstId}-${Date.now()}-${prev.length}`,
                          treatmentId: firstId,
                          plan: 'daily',
                          fee: getTreatmentFee(treatments, firstId, roomNat, 'daily'),
                        },
                      ]);
                    }}
                    className="bg-amber-700 hover:bg-amber-800 text-white text-xs font-bold px-3 py-1 rounded-lg"
                  >
                    + ප්‍රතිකාරයක්
                  </button>
                </div>
                {roomRows.map((row, idx) => (
                  <div key={row.id || `${row.treatmentId}-${idx}`} className="grid grid-cols-12 gap-2 items-center bg-white p-2 rounded-lg border border-slate-200">
                    <select
                      value={row.treatmentId}
                      onChange={(e) => updateRoomRow(idx, { treatmentId: e.target.value })}
                      className="col-span-5 rounded border border-slate-300 px-2 py-1.5 text-xs font-semibold bg-white"
                    >
                      {treatments.filter((t) => t.enabled !== false).map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                    </select>
                    <select
                      value={row.plan}
                      onChange={(e) => updateRoomRow(idx, { plan: e.target.value })}
                      className="col-span-3 rounded border border-amber-300 px-1.5 py-1.5 text-xs font-bold bg-amber-50/50"
                    >
                      <option value="daily">දින 1</option>
                      <option value="pkg3">දින 3 Pkg</option>
                    </select>
                    <input
                      type="number"
                      min="0"
                      step="50"
                      value={row.fee}
                      onChange={(e) => updateRoomRow(idx, { fee: toNonNegativeNumber(e.target.value) })}
                      className="col-span-3 rounded border border-slate-300 px-2 py-1.5 text-xs font-bold text-right text-emerald-900 bg-white"
                    />
                    <button
                      type="button"
                      disabled={roomRows.length <= 1}
                      onClick={() => {
                        roomDraftDirtyRef.current = true;
                        setRoomRows((prev) => prev.filter((_, i) => i !== idx));
                      }}
                      className="col-span-1 text-rose-500 disabled:text-slate-300 text-xs"
                    >
                      <i className="fa-solid fa-xmark" />
                    </button>
                  </div>
                ))}
              </div>

              <input
                type="text"
                value={roomNote}
                onChange={(e) => {
                  roomDraftDirtyRef.current = true;
                  setRoomNote(e.target.value);
                }}
                placeholder="වෙනත් සටහන් (විකල්ප)"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
              />
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="bg-amber-700 hover:bg-amber-800 disabled:bg-slate-400 text-white font-bold px-6 py-2.5 rounded-xl shadow-md transition flex items-center gap-2 text-sm"
              >
                <i className={`fa-solid ${saving ? 'fa-spinner animate-spin' : 'fa-floppy-disk'}`} />
                <span>{roomNames[selectedRoomNo - 1] || `කාමර 0${selectedRoomNo}`} දත්ත සුරකින්න</span>
              </button>
            </div>
          </form>

          {/* Multi-Day Stay Billing Cards */}
          <section className="ayurveda-card rounded-2xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
              <h3 className="font-bold text-slate-900">
                නේවාසික රෝගීන්ගේ සම්පූර්ණ බිල්පත් (Admission No. අනුව)
              </h3>
              <div className="flex flex-wrap gap-2">
                <input
                  type="text"
                  value={staySearch}
                  onChange={(e) => setStaySearch(e.target.value)}
                  placeholder="Bill No., Admission No. / නම..."
                  className="rounded-xl border border-slate-300 px-3 py-1.5 text-xs bg-white"
                />
                <select
                  value={stayRoomFilter}
                  onChange={(e) => setStayRoomFilter(e.target.value)}
                  className="rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-bold bg-white"
                >
                  <option value="ALL">සියලුම කාමර</option>
                  {[1, 2, 3, 4, 5, 6].map((n) => (
                    <option key={n} value={String(n)}>
                      කාමර 0{n}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {stayGroups.length === 0 ? (
                <p className="col-span-full text-center text-sm text-slate-400 py-6">
                  නේවාසික රෝගී බිල්පත් හමු නොවීය.
                </p>
              ) : (
                stayGroups.map((g) => (
                  <div
                    key={g.groupKey}
                    className="rounded-2xl border border-slate-200 bg-white p-4 flex flex-col justify-between space-y-3"
                  >
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap gap-1.5">
                        <span className="text-[11px] font-extrabold bg-teal-900 text-white px-2 py-0.5 rounded">
                          {g.admissionNo}
                        </span>
                        <span className="text-[11px] font-extrabold bg-amber-100 text-amber-900 px-2 py-0.5 rounded">
                          Bill: {g.billNo}
                        </span>
                        <span className="text-[11px] font-bold bg-amber-100 text-amber-900 px-2 py-0.5 rounded">
                          {roomNames[g.roomNo - 1] || `කාමර 0${g.roomNo}`} • {g.nationality === 'foreign' ? 'විදේශීය' : 'දේශීය'}
                        </span>
                      </div>
                      <h4 className="font-bold text-slate-900 text-sm">{g.patientName}</h4>
                      <p className="text-[11px] text-slate-500">
                        {g.days[0]?.date} – {g.days[g.days.length - 1]?.date} (දින {g.days.length})
                      </p>
                      <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50 p-2 rounded-xl">
                        <div>
                          <span className="text-[10px] text-slate-500 block">කාමර ගාස්තුව</span>
                          <strong>රු. {g.totalRoomCharge.toLocaleString()}</strong>
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-500 block">ප්‍රතිකාර ගාස්තුව</span>
                          <strong>රු. {g.totalTreatmentFee.toLocaleString()}</strong>
                        </div>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-slate-200 flex items-center justify-between">
                      <span className="text-base font-extrabold text-emerald-900">
                        රු. {g.grandTotal.toLocaleString()}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setPrintState({
                            type: 'bill',
                            payload: g,
                            lang: g.nationality === 'foreign' ? 'en' : 'si',
                          })
                        }
                        className="bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold px-3 py-1.5 rounded-xl flex items-center gap-1.5"
                      >
                        <i className="fa-solid fa-print" />
                        <span>Print Bill</span>
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      )}

      {/* Patient History Modal */}
      {historyRegNo && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 no-print">
          <div className="bg-white rounded-2xl shadow-xl max-w-2xl w-full overflow-hidden">
            <div className="px-6 py-4 bg-amber-900 text-white flex items-center justify-between">
              <div>
                <h3 className="font-bold text-base">
                  {historyRegNo} — {historyVisits[0]?.patientName || 'Patient'}
                </h3>
                <p className="text-xs text-amber-200">
                  පැමිණීම් {historyVisits.length} • මුළු ගෙවීම්: රු.{' '}
                  {historyVisits.reduce((s, v) => s + (Number(v.fee) || 0), 0).toLocaleString()}
                </p>
              </div>
              <button type="button" onClick={() => setHistoryRegNo(null)} className="text-amber-200 hover:text-white">
                <i className="fa-solid fa-xmark text-lg" />
              </button>
            </div>
            <div className="p-6 space-y-3 max-h-[65vh] overflow-y-auto">
              {historyVisits.map((v, idx) => (
                <div key={v.id} className="p-3 rounded-xl border border-slate-200 bg-slate-50 flex justify-between gap-2 text-xs">
                  <div>
                    <strong className="text-amber-900">#{idx + 1}</strong> • {v.date}
                    <p className="font-semibold text-slate-800 mt-1">{v.treatmentName}</p>
                  </div>
                  <strong className="text-emerald-900 whitespace-nowrap">
                    රු. {(Number(v.fee) || 0).toLocaleString()}
                  </strong>
                </div>
              ))}
            </div>
            <div className="px-6 py-3 bg-slate-50 border-t border-slate-200 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() =>
                  exportTableToCSV({
                    title: `Patient History ${historyRegNo}`,
                    headers: ['#', 'Date', 'Treatments', 'Notes', 'Fee (Rs.)'],
                    rows: historyVisits.map((v, i) => [i + 1, v.date, v.treatmentName, v.note || '', Number(v.fee) || 0]),
                    filename: `Patient_History_${historyRegNo}.csv`,
                  })
                }
                className="bg-emerald-700 text-white text-xs font-bold px-3.5 py-2 rounded-xl"
              >
                CSV
              </button>
              <button
                type="button"
                onClick={() => {
                  const first = historyVisits[0];
                  setHistoryRegNo(null);
                  setPrintState({
                    type: 'history',
                    payload: { regNo: historyRegNo, visits: historyVisits },
                    lang: first?.nationality === 'foreign' ? 'en' : 'si',
                  });
                }}
                className="bg-slate-800 text-white text-xs font-bold px-3.5 py-2 rounded-xl"
              >
                Print History
              </button>
              <button
                type="button"
                onClick={() => setHistoryRegNo(null)}
                className="bg-slate-200 text-slate-800 text-xs font-bold px-3.5 py-2 rounded-xl"
              >
                වසන්න
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bilingual Print Preview (Inpatient Bill & Outpatient History) */}
      <PrintView
        open={Boolean(printState)}
        showLangToggle
        lang={printState?.lang || 'si'}
        onLangChange={(nextLang) => setPrintState((p) => (p ? { ...p, lang: nextLang } : p))}
        filename={
          printState?.type === 'bill'
            ? `Panchakarma_Bill_${printState.payload.admissionNo}_${printState.lang.toUpperCase()}`
            : printState?.type === 'opd_receipt'
              ? `Panchakarma_OPD_Receipt_${printState.payload.billNo || printState.payload.regNo}_${printState.lang.toUpperCase()}`
            : printState?.type === 'opd_list'
              ? `Panchakarma_OPD_List_${printState.lang.toUpperCase()}`
            : `Patient_History_${printState?.payload?.regNo || ''}_${printState?.lang?.toUpperCase() || 'SI'}`
        }
        onClose={() => setPrintState(null)}
      >
        {({ letterhead, lang }) => {
          const isEn = lang === 'en';
          const currency = isEn ? 'Rs.' : 'රු.';
          const printedAt = new Date().toLocaleString(isEn ? 'en-US' : 'si-LK');

          if (printState?.type === 'opd_list') {
            const rows = printState.payload || [];
            const total = rows.reduce((sum, r) => sum + (Number(r.fee) || 0), 0);
            return (
              <div className="space-y-5">
                {!letterhead && (
                  <div className="text-center border-b-2 border-black pb-4">
                    <p className="text-xs font-bold">{isEn ? DEPT_NAME_EN : DEPT_NAME_SI}</p>
                    <p className="text-lg font-bold">{isEn ? HOSPITAL_NAME_EN : HOSPITAL_NAME_SI}</p>
                    <h2 className="text-xl font-extrabold">
                      {isEn ? 'Panchakarma OPD Summary List' : 'පංචකර්ම බාහිර රෝගී ලේඛනය'}
                    </h2>
                  </div>
                )}
                <div className="flex justify-between text-xs font-semibold">
                  <span>{isEn ? 'Print Date / Time' : 'මුද්‍රණ දිනය / වේලාව'}: {printedAt}</span>
                  <span>{isEn ? 'Patient Count' : 'රෝගී ගණන'}: {rows.length}</span>
                </div>
                <table className="w-full gov-table text-sm border-collapse">
                  <thead>
                    <tr>
                      <th>#</th><th>{isEn ? 'Bill No' : 'බිල් අංකය'}</th><th>{isEn ? 'Reg No' : 'ලියාපදිංචි අංකය'}</th>
                      <th>{isEn ? 'Date' : 'දිනය'}</th><th>{isEn ? 'Patient' : 'රෝගියා'}</th>
                      <th>{isEn ? 'Treatments / Package Day' : 'ප්‍රතිකාර / පැකේජ දිනය'}</th><th>{isEn ? 'Fee' : 'ගාස්තුව'}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.length === 0 ? (
                      <tr><td colSpan={7}>{isEn ? 'No records' : 'දත්ත නොමැත'}</td></tr>
                    ) : rows.map((r, i) => (
                      <tr key={r.id}>
                        <td>{i + 1}</td><td>{r.billNo || '-'}</td><td>{r.regNo || '-'}</td><td>{r.date}</td>
                        <td className="text-left">{r.patientName || '-'}</td>
                        <td className="text-left">{r.treatmentName || '-'}</td>
                        <td>{currency} {(Number(r.fee) || 0).toLocaleString()}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="font-bold bg-slate-100">
                    <tr><td colSpan={6} className="text-right">{isEn ? 'Total Revenue' : 'මුළු ආදායම'}</td><td>{currency} {total.toLocaleString()}</td></tr>
                  </tfoot>
                </table>
              </div>
            );
          }

          if (printState?.type === 'opd_receipt') {
            const r = printState.payload;
            return (
              <div className="space-y-5">
                {!letterhead && (
                  <div className="text-center border-b-2 border-black pb-4">
                    <p className="text-xs font-bold">{isEn ? DEPT_NAME_EN : DEPT_NAME_SI}</p>
                    <p className="text-lg font-bold">{isEn ? HOSPITAL_NAME_EN : HOSPITAL_NAME_SI}</p>
                    <h2 className="text-xl font-extrabold">{isEn ? 'Panchakarma OPD Receipt / Slip' : 'පංචකර්ම බාහිර රෝගී කුවිතාන්සිය / ස්ලිප්පය'}</h2>
                  </div>
                )}
                <div className="grid grid-cols-2 gap-4 text-sm font-semibold border border-slate-300 p-3 rounded-lg">
                  <div>
                    <p>{isEn ? 'Bill No' : 'බිල් අංකය'}: <strong>{r.billNo || '-'}</strong></p>
                    <p>{isEn ? 'Reg No' : 'ලියාපදිංචි අංකය'}: <strong>{r.regNo || '-'}</strong></p>
                    <p>{isEn ? 'Patient' : 'රෝගියා'}: <strong>{r.patientName || '-'}</strong></p>
                    <p>{isEn ? 'Age / Gender' : 'වයස / ස්ත්‍රී පුරුෂ'}: <strong>{r.patientAge || '-'} / {r.patientGender || '-'}</strong></p>
                  </div>
                  <div className="text-right">
                    <p>{isEn ? 'Date' : 'දිනය'}: <strong>{r.date}</strong></p>
                    <p>{isEn ? 'Doctor' : 'වෛද්‍යවරයා'}: <strong>{r.doctor || '-'}</strong></p>
                    <p>{isEn ? 'Print Date / Time' : 'මුද්‍රණ දිනය / වේලාව'}: {printedAt}</p>
                  </div>
                </div>
                <table className="w-full gov-table text-sm border-collapse">
                  <thead><tr><th>#</th><th>{isEn ? 'Treatment' : 'ප්‍රතිකාරය'}</th><th>{isEn ? 'Package Day' : 'පැකේජ දිනය'}</th><th>{isEn ? 'Fee' : 'ගාස්තුව'}</th></tr></thead>
                  <tbody>
                    {(r.treatments || []).map((t, i) => (
                      <tr key={`${t.treatmentId}-${i}`}>
                        <td>{i + 1}</td><td className="text-left">{t.treatmentName || '-'}</td>
                        <td>{t.plan === 'pkg3' ? (isEn ? 'Day 1/3 package' : 'දින 1/3 පැකේජය') : t.plan === 'pkg_followup' ? (isEn ? 'Package follow-up' : 'පැකේජ ඊළඟ දිනය') : (isEn ? 'Daily' : 'දින 1')}</td>
                        <td>{currency} {(Number(t.fee) || 0).toLocaleString()}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="font-bold bg-slate-100"><tr><td colSpan={3} className="text-right">{isEn ? 'Total Fee' : 'මුළු ගාස්තුව'}</td><td>{currency} {(Number(r.fee) || 0).toLocaleString()}</td></tr></tfoot>
                </table>
              </div>
            );
          }

          if (printState?.type === 'bill') {
            const g = printState.payload;
            const disDay = [...g.days].reverse().find((d) => d.status === 'discharged');
            return (
              <div className="space-y-6">
                {!letterhead && (
                  <div className="text-center border-b-2 border-black pb-4">
                    <p className="text-xs font-bold">{isEn ? DEPT_NAME_EN : DEPT_NAME_SI}</p>
                    <p className="text-lg font-bold">{isEn ? HOSPITAL_NAME_EN : HOSPITAL_NAME_SI}</p>
                    <h2 className="text-xl font-extrabold">
                      {isEn
                        ? 'Panchakarma Inpatient Paying Unit - Patient Invoice / Bill'
                        : 'පංචකර්ම නේවාසික ගෙවන ඒකකය - රෝගී බිල්පත'}
                    </h2>
                  </div>
                )}
                <div className="grid grid-cols-2 gap-4 text-sm font-semibold border border-slate-300 p-3.5 rounded-lg">
                  <div className="space-y-1">
                    <p>{isEn ? 'Admission No' : 'ඇතුළත් වීමේ අංකය'}: <strong>{g.admissionNo}</strong></p>
                    <p>{isEn ? 'Bill No' : 'බිල් අංකය'}: <strong>{g.billNo || '-'}</strong></p>
                    <p>{isEn ? 'Patient Name' : 'රෝගියාගේ නම'}: <strong>{g.patientName}</strong></p>
                    <p>{isEn ? 'Room' : 'කාමරය'}: <strong>{isEn ? `Room 0${g.roomNo}` : roomNames[g.roomNo - 1]}</strong></p>
                  </div>
                  <div className="text-right space-y-1">
                    <p>{isEn ? 'Admission Date' : 'ඇතුළත් වූ දිනය'}: <strong>{g.days[0]?.date}</strong></p>
                    <p>{isEn ? 'Discharge Date' : 'පිටව ගිය දිනය'}: <strong>{disDay ? disDay.date : isEn ? 'Ongoing' : 'තවමත් නේවාසිකයි'}</strong></p>
                    <p>{isEn ? 'Stay' : 'නේවාසික දින'}: <strong>{g.days.length}</strong></p>
                  </div>
                </div>
                <table className="w-full gov-table text-sm border-collapse">
                  <thead>
                    <tr>
                      <th>{isEn ? 'Date' : 'දිනය'}</th>
                      <th>{isEn ? 'Treatments' : 'ප්‍රතිකාර'}</th>
                      <th>{isEn ? 'Room Charge' : 'කාමර ගාස්තුව'}</th>
                      <th>{isEn ? 'Treatment Fee' : 'ප්‍රතිකාර ගාස්තුව'}</th>
                      <th>{isEn ? 'Total' : 'එකතුව'}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {g.days.map((d) => (
                      <tr key={d.id}>
                        <td>{d.date}</td>
                        <td className="text-left">{d.treatmentName || '-'}</td>
                        <td>{currency} {(Number(d.roomCharge) || 0).toLocaleString()}</td>
                        <td>{currency} {(Number(d.treatmentFee) || 0).toLocaleString()}</td>
                        <td className="font-bold">{currency} {(Number(d.fee) || 0).toLocaleString()}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="font-bold bg-slate-100">
                    <tr>
                      <td colSpan={2} className="text-right">{isEn ? 'Grand Total Payable' : 'මුළු එකතුව'}</td>
                      <td>{currency} {g.totalRoomCharge.toLocaleString()}</td>
                      <td>{currency} {g.totalTreatmentFee.toLocaleString()}</td>
                      <td>{currency} {g.grandTotal.toLocaleString()}</td>
                    </tr>
                  </tfoot>
                </table>
                <div className="mt-10 pt-6 flex justify-between text-xs font-semibold">
                  <span>{isEn ? 'Patient / Guardian: ........................' : 'රෝගියාගේ / භාරකරුගේ අත්සන: ........................'}</span>
                  <span>{isEn ? 'Cashier / Officer: ........................' : 'මුදල් අයකැමි / භාර නිලධාරී: ........................'}</span>
                </div>
              </div>
            );
          }

          if (printState?.type === 'history') {
            const { regNo, visits } = printState.payload;
            const total = visits.reduce((s, v) => s + (Number(v.fee) || 0), 0);
            return (
              <div className="space-y-6">
                {!letterhead && (
                  <div className="text-center border-b-2 border-black pb-4">
                    <p className="text-xs font-bold">{isEn ? DEPT_NAME_EN : DEPT_NAME_SI}</p>
                    <p className="text-lg font-bold">{isEn ? HOSPITAL_NAME_EN : HOSPITAL_NAME_SI}</p>
                    <h2 className="text-xl font-extrabold">
                      {isEn ? 'Panchakarma Outpatient Treatment History' : 'පංචකර්ම බාහිර රෝගී ප්‍රතිකාර ඉතිහාසය'}
                    </h2>
                  </div>
                )}
                <p className="text-sm font-bold">
                  {regNo} — {visits[0]?.patientName}
                </p>
                <table className="w-full gov-table text-sm border-collapse">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>{isEn ? 'Date' : 'දිනය'}</th>
                      <th>{isEn ? 'Treatments' : 'ප්‍රතිකාර'}</th>
                      <th>{isEn ? 'Fee' : 'ගාස්තුව'}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visits.map((v, i) => (
                      <tr key={v.id}>
                        <td>{i + 1}</td>
                        <td>{v.date}</td>
                        <td className="text-left">{v.treatmentName || '-'}</td>
                        <td>{currency} {(Number(v.fee) || 0).toLocaleString()}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="font-bold bg-slate-100">
                    <tr>
                      <td colSpan={3} className="text-right">{isEn ? 'Total Charges' : 'මුළු එකතුව'}</td>
                      <td>{currency} {total.toLocaleString()}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            );
          }

          return null;
        }}
      </PrintView>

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

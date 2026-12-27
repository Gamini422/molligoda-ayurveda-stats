import { PK_MONTH_LETTERS_NO_I } from './constants.js';

export function getTodayStr() {
  const today = new Date();
  const yyyy = today.getFullYear();
  const mm = String(today.getMonth() + 1).padStart(2, '0');
  const dd = String(today.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function getCurrentMonthStr() {
  return getTodayStr().slice(0, 7);
}

export function getPreviousMonthPrefix(monthStr) {
  const [y, m] = String(monthStr).split('-').map(Number);
  if (!y || !m) return getCurrentMonthStr();
  if (m === 1) return `${y - 1}-12`;
  return `${y}-${String(m - 1).padStart(2, '0')}`;
}

/**
 * Preserved month-code mapping excluding letter 'I':
 * Jan=A, Feb=B, Mar=C, Apr=D, May=E, Jun=F, Jul=G, Aug=H, Sep=J, Oct=K, Nov=L, Dec=M
 */
export function getPkMonthLetter(dateStr) {
  if (!dateStr || dateStr.length < 7) return 'A';
  const monthNum = parseInt(dateStr.slice(5, 7), 10);
  if (Number.isNaN(monthNum) || monthNum < 1 || monthNum > 12) return 'A';
  return PK_MONTH_LETTERS_NO_I[monthNum - 1] || 'A';
}

export function normalizeRegNo(raw) {
  if (!raw) return '';
  const cleaned = String(raw).trim().toUpperCase();
  const match = cleaned.match(/^([A-Z])[- ]?(\d+)$/);
  if (match) {
    return `${match[1]}-${String(parseInt(match[2], 10)).padStart(3, '0')}`;
  }
  return cleaned;
}

export function generateNextPkRegNo(pkRecords = [], dateStr = getTodayStr()) {
  const letter = getPkMonthLetter(dateStr);
  const yearPrefix = (dateStr || getTodayStr()).slice(0, 4);
  let maxNum = 0;

  pkRecords
    .filter((r) => r.type === 'outpatient' && r.date && r.date.startsWith(yearPrefix))
    .forEach((r) => {
      const norm = normalizeRegNo(r.regNo);
      const m = norm.match(new RegExp(`^${letter}-(\\d+)$`));
      if (m) {
        const num = parseInt(m[1], 10);
        if (num > maxNum) maxNum = num;
      }
    });

  return `${letter}-${String(maxNum + 1).padStart(3, '0')}`;
}

export function generateNextPkAdmissionNo(pkRecords = [], dateStr = getTodayStr()) {
  const year = (dateStr || getTodayStr()).slice(0, 4);
  let maxNum = 0;

  pkRecords
    .filter((r) => r.type === 'inpatient_room')
    .forEach((r) => {
      const match = String(r.admissionNo || '').trim().toUpperCase().match(/^ADM-(\d{4})-(\d+)$/);
      if (match && match[1] === year) {
        maxNum = Math.max(maxNum, parseInt(match[2], 10) || 0);
      }
    });

  return `ADM-${year}-${String(maxNum + 1).padStart(2, '0')}`;
}

export function getAllAvailableYears(records = [], wardRecords = [], pkRecords = []) {
  const currentYear = new Date().getFullYear();
  const yearsSet = new Set([currentYear]);
  [...records, ...wardRecords, ...pkRecords].forEach((r) => {
    if (r?.date && r.date.length >= 4) {
      const y = parseInt(r.date.slice(0, 4), 10);
      if (!Number.isNaN(y) && y > 2000) yearsSet.add(y);
    }
  });
  return Array.from(yearsSet).sort((a, b) => b - a);
}

/**
 * Exact analytics computation preserved from the original hospital system.
 */
export function computePeriodMetrics(data, prefix, unitFilter = 'ALL', subFilter = 'ALL') {
  const { records = [], wardRecords = [], pkRecords = [], wardSettings = {} } = data || {};
  const matchDate = (d) => Boolean(d) && (prefix === 'ALL_YEARS' || String(d).startsWith(prefix));

  let opdRecs = records.filter((r) => matchDate(r.date));
  if (unitFilter === 'OPD' && subFilter !== 'ALL') {
    opdRecs = opdRecs.filter((r) => r.clinicId === subFilter);
  }
  let opdX = 0;
  let opdY = 0;
  let opdMale = 0;
  let opdFemale = 0;
  let opdChild = 0;
  opdRecs.forEach((r) => {
    const a = Number(r.a) || 0;
    const b = Number(r.b) || 0;
    const c = Number(r.c) || 0;
    const d = Number(r.d) || 0;
    const e = Number(r.e) || 0;
    const f = Number(r.f) || 0;
    opdX += a + b + c;
    opdY += d + e + f;
    opdMale += a + d;
    opdFemale += b + e;
    opdChild += c + f;
  });
  const opdTotal = opdX + opdY;

  let wRecs = wardRecords.filter((r) => matchDate(r.date));
  if (unitFilter === 'WARDS' && subFilter !== 'ALL') {
    wRecs = wRecs.filter((r) => r.wardId === subFilter);
  }
  const maleAdm = wRecs
    .filter((r) => r.wardId === 'w_male')
    .reduce((s, r) => s + (Number(r.admitted) || 0), 0);
  const femaleAdm = wRecs
    .filter((r) => r.wardId === 'w_female')
    .reduce((s, r) => s + (Number(r.admitted) || 0), 0);
  const wardDischarged = wRecs.reduce((s, r) => s + (Number(r.discharged) || 0), 0);
  const wardPatientDays = wRecs.reduce((s, r) => s + (Number(r.remaining) || 0), 0);
  const activeBeds =
    unitFilter === 'WARDS' && subFilter !== 'ALL'
      ? Number(wardSettings[subFilter]?.beds) || 20
      : (Number(wardSettings.w_male?.beds) || 20) + (Number(wardSettings.w_female?.beds) || 20);
  const uniqueWardDatesCount = new Set(wRecs.map((r) => r.date)).size;
  const wardOccupancyPct =
    uniqueWardDatesCount > 0 && activeBeds > 0
      ? Math.min(100, Math.round((wardPatientDays / (uniqueWardDatesCount * activeBeds)) * 100))
      : 0;

  let pRecs = pkRecords.filter((r) => matchDate(r.date));
  if (unitFilter === 'PK') {
    if (subFilter === 'PK_OPD') {
      pRecs = pRecs.filter((r) => r.type === 'outpatient');
    } else if (subFilter === 'PK_INPATIENT') {
      pRecs = pRecs.filter((r) => r.type === 'inpatient_room');
    }
  }
  const pkOpdRecs = pRecs.filter((r) => r.type === 'outpatient');
  const pkRoomRecs = pRecs.filter((r) => r.type === 'inpatient_room' && r.status !== 'vacant');
  const pkOpdIncome = pkOpdRecs.reduce((s, r) => s + (Number(r.fee) || 0), 0);
  const pkRoomIncome = pkRoomRecs.reduce((s, r) => s + (Number(r.fee) || 0), 0);
  const nonVacant = pRecs.filter((r) => r.status !== 'vacant');
  const pkLocalCount = nonVacant.filter((r) => (r.nationality || 'local') === 'local').length;
  const pkForeignCount = nonVacant.filter((r) => r.nationality === 'foreign').length;
  const pkLocalIncome = nonVacant
    .filter((r) => (r.nationality || 'local') === 'local')
    .reduce((s, r) => s + (Number(r.fee) || 0), 0);
  const pkForeignIncome = nonVacant
    .filter((r) => r.nationality === 'foreign')
    .reduce((s, r) => s + (Number(r.fee) || 0), 0);

  return {
    opdRecs,
    opdX,
    opdY,
    opdTotal,
    opdMale,
    opdFemale,
    opdChild,
    wRecs,
    maleAdm,
    femaleAdm,
    wardAdmissions: maleAdm + femaleAdm,
    wardDischarged,
    wardPatientDays,
    wardOccupancyPct,
    pRecs,
    pkOpdRecs,
    pkRoomRecs,
    pkOpdCount: pkOpdRecs.length,
    pkRoomCount: pkRoomRecs.length,
    pkTotalSessions: pkOpdRecs.length + pkRoomRecs.length,
    pkOpdIncome,
    pkRoomIncome,
    pkTotalIncome: pkOpdIncome + pkRoomIncome,
    pkLocalCount,
    pkForeignCount,
    pkLocalIncome,
    pkForeignIncome,
  };
}

import { onValue, ref, set, update } from 'firebase/database';
import { DB_PATHS, db, isFirebaseConfigured } from '../config/firebase.js';
import {
  DEFAULT_CLINICS,
  DEFAULT_PK_SETTINGS,
  DEFAULT_WARD_SETTINGS,
} from '../utils/constants.js';
import { getPkMonthLetter } from '../utils/dateCodes.js';

/**
 * Ensures loaded RTDB data matches the complete hospital shape without breaking legacy records.
 */
export function normalizeHospitalData(raw) {
  const data = raw && typeof raw === 'object' ? raw : {};

  const clinics =
    Array.isArray(data.clinics) && data.clinics.length > 0
      ? data.clinics
      : [...DEFAULT_CLINICS];

  const wardSettings =
    data.wardSettings && data.wardSettings.w_male && data.wardSettings.w_female
      ? data.wardSettings
      : structuredClone(DEFAULT_WARD_SETTINGS);

  const rawPk = data.pkSettings && typeof data.pkSettings === 'object' ? data.pkSettings : {};
  const treatments =
    Array.isArray(rawPk.treatments) && rawPk.treatments.length > 0
      ? rawPk.treatments.map((t) => ({
          ...t,
          enabled: t.enabled !== false,
          localPkg3Fee:
            t.localPkg3Fee !== undefined
              ? Number(t.localPkg3Fee)
              : Math.round((Number(t.localFee) || 0) * 2.5),
          foreignPkg3Fee:
            t.foreignPkg3Fee !== undefined
              ? Number(t.foreignPkg3Fee)
              : Math.round((Number(t.foreignFee) || 0) * 2.5),
        }))
      : structuredClone(DEFAULT_PK_SETTINGS.treatments);

  const pkSettings = {
    ...DEFAULT_PK_SETTINGS,
    ...rawPk,
    rooms: Array.isArray(rawPk.rooms) && rawPk.rooms.length === 6
      ? rawPk.rooms.map((room, index) => ({
          ...DEFAULT_PK_SETTINGS.rooms[index],
          ...room,
          enabled: room.enabled !== false,
        }))
      : structuredClone(DEFAULT_PK_SETTINGS.rooms),
    treatments,
  };

  return {
    clinics,
    records: Array.isArray(data.records) ? data.records : [],
    wardSettings,
    wardRecords: Array.isArray(data.wardRecords) ? data.wardRecords : [],
    pkSettings,
    pkRecords: Array.isArray(data.pkRecords) ? data.pkRecords : [],
    updatedAt: data.updatedAt || null,
  };
}

/**
 * Live subscription to the legacy-compatible `/molligoda_hospital_data` node.
 */
export function subscribeToHospitalData(callback, onError) {
  if (!isFirebaseConfigured || !db) {
    callback(normalizeHospitalData(null), { exists: false });
    return () => {};
  }

  const dataRef = ref(db, DB_PATHS.HOSPITAL_DATA);
  return onValue(
    dataRef,
    (snapshot) => {
      const exists = snapshot.exists();
      callback(normalizeHospitalData(exists ? snapshot.val() : null), { exists });
    },
    (err) => {
      console.error('Hospital data subscription error:', err);
      if (onError) onError(err);
    }
  );
}

/**
 * Persists the complete hospital dataset back to `/molligoda_hospital_data`.
 */
export async function saveHospitalData(payload, changedKey = null) {
  if (!isFirebaseConfigured || !db) {
    throw new Error('Firebase is not configured.');
  }

  const normalized = normalizeHospitalData(payload);
  const updatePayload = { updatedAt: new Date().toISOString() };
  const allowedKeys = ['clinics', 'records', 'wardSettings', 'wardRecords', 'pkSettings', 'pkRecords'];
  const keys = changedKey ? [changedKey] : allowedKeys;
  keys.forEach((key) => {
    if (Object.prototype.hasOwnProperty.call(normalized, key)) updatePayload[key] = normalized[key];
  });
  await update(ref(db, DB_PATHS.HOSPITAL_DATA), updatePayload);
}

/**
 * Generates sample data matching the original app's test dataset (for Admin use).
 */
export function buildSampleHospitalData(baseData = null) {
  const base = normalizeHospitalData(baseData);
  const today = new Date();
  const yyyy = today.getFullYear();
  const mm = String(today.getMonth() + 1).padStart(2, '0');
  const defaultLetter = getPkMonthLetter(`${yyyy}-${mm}-02`);

  return {
    ...base,
    records: [
      { id: 's1', clinicId: 'c_opd', date: `${yyyy}-${mm}-02`, doctor: 'වෛද්‍ය ඒ. පෙරේරා', a: 18, b: 29, c: 9, d: 12, e: 21, f: 5 },
      { id: 's2', clinicId: 'c_arthritis', date: `${yyyy}-${mm}-03`, doctor: 'වෛද්‍ය කේ. බණ්ඩාර', a: 8, b: 16, c: 0, d: 14, e: 27, f: 0 },
      { id: 's3', clinicId: 'c_skin', date: `${yyyy}-${mm}-04`, doctor: 'වෛද්‍ය එස්. විජේසිංහ', a: 6, b: 11, c: 4, d: 9, e: 14, f: 3 },
    ],
    wardRecords: [
      { id: 'ws1', wardId: 'w_male', date: `${yyyy}-${mm}-02`, doctor: base.wardSettings.w_male.doctor, prev: 10, admitted: 3, discharged: 2, remaining: 11, note: '' },
      { id: 'ws2', wardId: 'w_male', date: `${yyyy}-${mm}-03`, doctor: base.wardSettings.w_male.doctor, prev: 11, admitted: 2, discharged: 1, remaining: 12, note: '' },
      { id: 'ws3', wardId: 'w_female', date: `${yyyy}-${mm}-02`, doctor: base.wardSettings.w_female.doctor, prev: 12, admitted: 4, discharged: 2, remaining: 14, note: '' },
    ],
    pkRecords: [
      {
        id: 'pks1',
        type: 'outpatient',
        date: `${yyyy}-${mm}-02`,
        regNo: `${defaultLetter}-001`,
        doctor: base.pkSettings.doctor,
        patientName: 'කේ. ඩී. සුනිල් පෙරේරා',
        patientAge: 52,
        patientGender: 'පුරුෂ (Male)',
        nationality: 'local',
        treatments: [
          { treatmentId: 't_1', treatmentName: 'ඒකාංග නාඩි ස්වේදය (Ekanga Nadi Sweda)', plan: 'pkg3', fee: 3000 },
          { treatmentId: 't_4', treatmentName: 'වාෂ්ප ස්වේදය (Steam Bath)', plan: 'daily', fee: 1000 },
        ],
        treatmentName: 'ඒකාංග නාඩි ස්වේදය [දින 3 පැකේජය] + වාෂ්ප ස්වේදය [දින 1]',
        fee: 4000,
        note: 'දින 3 පැකේජය',
      },
      {
        id: 'pks2',
        type: 'outpatient',
        date: `${yyyy}-${mm}-02`,
        regNo: `${defaultLetter}-002`,
        doctor: base.pkSettings.doctor,
        patientName: 'Sarah Jenkins',
        patientAge: 38,
        patientGender: 'ස්ත්‍රී (Female)',
        nationality: 'foreign',
        treatments: [
          { treatmentId: 't_3', treatmentName: 'ශිරෝධාරා ප්‍රතිකාරය (Shirodhara)', plan: 'pkg3', fee: 19500 },
        ],
        treatmentName: 'ශිරෝධාරා ප්‍රතිකාරය (Shirodhara) [දින 3 පැකේජය]',
        fee: 19500,
        note: '3-Day Wellness Package',
      },
      {
        id: `pk_room_${yyyy}-${mm}-02_1`,
        type: 'inpatient_room',
        date: `${yyyy}-${mm}-02`,
        doctor: base.pkSettings.doctor,
        roomNo: 1,
        status: 'occupied',
        admissionNo: 'ADM-2026-01',
        patientName: 'ඩබ්. එම්. ජයසේන',
        patientAge: 61,
        patientGender: 'පුරුෂ (Male)',
        nationality: 'local',
        roomCharge: 2500,
        treatments: [
          { treatmentId: 't_2', treatmentName: 'සර්වාංග අභ්‍යංගය (Full Body Therapy)', plan: 'daily', fee: 2500 },
        ],
        treatmentName: 'සර්වාංග අභ්‍යංගය [දින 1]',
        treatmentFee: 2500,
        fee: 5000,
        note: 'දින 1',
      },
      {
        id: `pk_room_${yyyy}-${mm}-03_1`,
        type: 'inpatient_room',
        date: `${yyyy}-${mm}-03`,
        doctor: base.pkSettings.doctor,
        roomNo: 1,
        status: 'occupied',
        admissionNo: 'ADM-2026-01',
        patientName: 'ඩබ්. එම්. ජයසේන',
        patientAge: 61,
        patientGender: 'පුරුෂ (Male)',
        nationality: 'local',
        roomCharge: 2500,
        treatments: [
          { treatmentId: 't_3', treatmentName: 'ශිරෝධාරා ප්‍රතිකාරය (Shirodhara)', plan: 'daily', fee: 3000 },
        ],
        treatmentName: 'ශිරෝධාරා ප්‍රතිකාරය [දින 1]',
        treatmentFee: 3000,
        fee: 5500,
        note: 'දින 2',
      },
    ],
  };
}

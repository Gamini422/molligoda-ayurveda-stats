/**
 * Lightweight reusable form validators for hospital statistics & billing modules.
 */

export function isValidDateStr(dateStr) {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(dateStr || '').trim());
}

export function isValidMonthStr(monthStr) {
  return /^\d{4}-\d{2}$/.test(String(monthStr || '').trim());
}

export function isValidPin(pin) {
  return /^\d{4}$/.test(String(pin || '').trim());
}

export function toNonNegativeInt(val) {
  const num = parseInt(val, 10);
  if (Number.isNaN(num) || num < 0) return 0;
  return num;
}

export function toNonNegativeNumber(val) {
  const num = parseFloat(val);
  if (Number.isNaN(num) || num < 0) return 0;
  return num;
}

export function validateOpdEntry({ clinicId, date }) {
  if (!clinicId) return 'කරුණාකර සායනයක් තෝරන්න (Please select a clinic).';
  if (!isValidDateStr(date)) return 'කරුණාකර වලංගු දිනයක් තෝරන්න (Select a valid date).';
  return null;
}

export function validateWardEntry({ wardId, date, prev, admitted, discharged }) {
  if (!wardId) return 'කරුණාකර වාට්ටුවක් තෝරන්න (Please select a ward).';
  if (!isValidDateStr(date)) return 'කරුණාකර වලංගු දිනයක් තෝරන්න (Select a valid date).';
  if (toNonNegativeInt(discharged) > toNonNegativeInt(prev) + toNonNegativeInt(admitted)) {
    return 'පිටව ගිය ගණන පෙර සිටි + ඇතුළත් වූ ගණනට වඩා වැඩි විය නොහැක (Discharged cannot exceed available patients).';
  }
  return null;
}

export function validatePkOutpatientEntry({ date, patientName, treatments }) {
  if (!isValidDateStr(date)) return 'කරුණාකර වලංගු දිනයක් තෝරන්න (Select a valid date).';
  if (!String(patientName || '').trim()) {
    return 'කරුණාකර රෝගියාගේ නම ඇතුළත් කරන්න (Patient name is required).';
  }
  if (!Array.isArray(treatments) || treatments.length === 0) {
    return 'අවම වශයෙන් එක් ප්‍රතිකාරයක්වත් තෝරන්න (Select at least one treatment).';
  }
  return null;
}

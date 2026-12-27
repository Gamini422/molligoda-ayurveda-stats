import { HOSPITAL_NAME_SI } from './constants.js';

function escapeCsvCell(value) {
  return `"${String(value ?? '').replace(/"/g, '""')}"`;
}

export function downloadBlob(content, filename, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Exports structured tabular data as UTF-8 BOM CSV (Excel-safe for Sinhala text).
 */
export function exportTableToCSV({ title, metaLines = [], headers = [], rows = [], filename }) {
  let csv = '\uFEFF';
  if (title) csv += `${escapeCsvCell(`${HOSPITAL_NAME_SI} - ${title}`)}\n`;
  if (metaLines.length > 0) {
    metaLines.forEach((line) => {
      csv += `${escapeCsvCell(line)}\n`;
    });
    csv += '\n';
  }
  if (headers.length > 0) {
    csv += `${headers.map(escapeCsvCell).join(',')}\n`;
  }
  rows.forEach((row) => {
    csv += `${row.map(escapeCsvCell).join(',')}\n`;
  });
  downloadBlob(csv, filename.endsWith('.csv') ? filename : `${filename}.csv`, 'text/csv;charset=utf-8;');
}

export function exportJsonBackup(payload, filename) {
  downloadBlob(
    JSON.stringify(payload, null, 2),
    filename.endsWith('.json') ? filename : `${filename}.json`,
    'application/json'
  );
}

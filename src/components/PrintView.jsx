import { useRef, useState } from 'react';
import { HOSPITAL_NAME_SI } from '../utils/constants.js';
import { downloadBlob } from '../utils/csvExport.js';

/**
 * Full-screen in-app Print Preview Overlay with:
 * - Bilingual Sinhala / English toggle (optional via `showLangToggle`)
 * - Official Letterhead Paper mode with adjustable top margin (mm)
 * - Native browser print (window.print)
 * - Standalone printable HTML download
 * - Table-to-CSV export from current preview
 */
export default function PrintView({
  open,
  title = 'Official Report / Bill Print View',
  filename = 'Hospital_Report',
  showLangToggle = false,
  lang = 'si',
  onLangChange,
  onClose,
  children,
}) {
  const [letterhead, setLetterhead] = useState(false);
  const [topMm, setTopMm] = useState(42);
  const paperRef = useRef(null);

  if (!open) return null;

  function handleNativePrint() {
    window.focus();
    window.print();
  }

  function handleDownloadHtml() {
    const htmlContent = paperRef.current?.innerHTML || '';
    const fullHtml = `<!DOCTYPE html>
<html lang="${lang}">
<head>
  <meta charset="UTF-8">
  <title>${filename} - ${HOSPITAL_NAME_SI}</title>
  <script src="https://cdn.tailwindcss.com"><\/script>
  <link href="https://fonts.googleapis.com/css2?family=Noto+Sans+Sinhala:wght@400;600;700;800&display=swap" rel="stylesheet">
  <style>
    body { font-family: 'Noto Sans Sinhala', sans-serif; padding: 20px; color: #000; background: #fff; }
    .gov-table th, .gov-table td { border: 1px solid #000; padding: 5px 7px; text-align: center; font-size: 10pt; }
    .gov-table thead th { background-color: #e2e8f0; font-weight: 700; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    @page { size: landscape; margin: 10mm; }
  </style>
</head>
<body onload="setTimeout(function(){ window.print(); }, 400);">
  ${htmlContent}
</body>
</html>`;
    downloadBlob(fullHtml, `${filename}.html`, 'text/html;charset=utf-8;');
  }

  function handleDownloadCsv() {
    const root = paperRef.current;
    if (!root) return;
    let csv = '\uFEFF';
    csv += `"${HOSPITAL_NAME_SI} - ${filename}"\n\n`;
    const tables = root.querySelectorAll('table');
    tables.forEach((table, idx) => {
      if (idx > 0) csv += '\n';
      table.querySelectorAll('tr').forEach((tr) => {
        const vals = [];
        tr.querySelectorAll('th, td').forEach((cell) => {
          const text = cell.textContent.replace(/\s+/g, ' ').trim().replace(/"/g, '""');
          const colspan = parseInt(cell.getAttribute('colspan') || '1', 10);
          vals.push(`"${text}"`);
          for (let i = 1; i < colspan; i += 1) vals.push('""');
        });
        if (vals.length > 0) csv += `${vals.join(',')}\n`;
      });
    });
    downloadBlob(csv, `${filename}.csv`, 'text/csv;charset=utf-8;');
  }

  return (
    <div
      id="print-preview-overlay"
      className="fixed inset-0 bg-slate-900/90 z-[9999] overflow-y-auto p-2 sm:p-6"
    >
      <div className="max-w-6xl mx-auto space-y-4">
        {/* Action Bar (hidden during print) */}
        <div className="bg-slate-800 text-white rounded-2xl px-5 py-3.5 shadow-xl flex flex-wrap items-center justify-between gap-3 no-print border border-slate-700">
          <div className="flex items-center gap-2.5 text-xs sm:text-sm">
            <i className="fa-solid fa-file-lines text-amber-300 text-lg" />
            <div>
              <p className="font-bold">{title}</p>
              <p className="text-[11px] text-slate-300">
                මුද්‍රණය කිරීමට හෝ HTML / CSV ලෙස බාගත කිරීමට පහත බොත්තම් භාවිතා කරන්න
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {showLangToggle && onLangChange && (
              <div className="inline-flex rounded-xl bg-slate-900 p-1 border border-slate-600">
                <button
                  type="button"
                  onClick={() => onLangChange('si')}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition ${
                    lang === 'si' ? 'bg-teal-600 text-white' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  සිංහල
                </button>
                <button
                  type="button"
                  onClick={() => onLangChange('en')}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition ${
                    lang === 'en' ? 'bg-teal-600 text-white' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  English
                </button>
              </div>
            )}

            <div className="inline-flex items-center gap-2 bg-slate-900 px-3 py-1.5 rounded-xl border border-slate-600">
              <label className="inline-flex items-center gap-1.5 cursor-pointer text-xs font-bold text-amber-300">
                <input
                  type="checkbox"
                  checked={letterhead}
                  onChange={(e) => setLetterhead(e.target.checked)}
                  className="rounded text-teal-600"
                />
                <span>Letterhead</span>
              </label>
              {letterhead && (
                <div className="flex items-center gap-1 border-l border-slate-600 pl-2">
                  <input
                    type="number"
                    min="10"
                    max="100"
                    step="2"
                    value={topMm}
                    onChange={(e) => setTopMm(Math.max(10, Math.min(100, Number(e.target.value) || 42)))}
                    className="w-12 rounded bg-slate-800 border border-slate-500 px-1 py-0.5 text-xs font-bold text-white text-center"
                  />
                  <span className="text-[11px] text-slate-300">mm</span>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={handleNativePrint}
              className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-3.5 py-2 rounded-xl transition flex items-center gap-1.5"
            >
              <i className="fa-solid fa-print" />
              <span>Print Now</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadHtml}
              className="bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-bold px-3.5 py-2 rounded-xl transition flex items-center gap-1.5"
            >
              <i className="fa-solid fa-download" />
              <span>.html</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadCsv}
              className="bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold px-3.5 py-2 rounded-xl transition flex items-center gap-1.5"
            >
              <i className="fa-solid fa-file-excel" />
              <span>CSV</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="bg-slate-700 hover:bg-slate-600 text-white text-xs font-semibold px-3.5 py-2 rounded-xl transition"
            >
              <i className="fa-solid fa-xmark mr-1" />
              <span>වසන්න</span>
            </button>
          </div>
        </div>

        {/* Printable Paper */}
        <div
          id="print-preview-paper"
          ref={paperRef}
          className={`bg-white rounded-2xl shadow-2xl p-6 sm:p-10 text-black ${
            letterhead ? 'print-letterhead-active' : ''
          }`}
        >
          {letterhead && (
            <div
              className="border-b border-dashed border-slate-300 print:border-none text-center text-[11px] text-slate-400 flex items-end justify-center pb-1 mb-4"
              style={{ height: `${topMm}mm` }}
            >
              <span className="no-print">[ රෝහලේ නිල ලෙටර් හෙඩ් (Letterhead) ශීර්ෂය සඳහා වෙන් කළ ඉඩ ]</span>
            </div>
          )}
          {typeof children === 'function' ? children({ letterhead, lang }) : children}
        </div>
      </div>
    </div>
  );
}

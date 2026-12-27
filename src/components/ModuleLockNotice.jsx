import { Link } from 'react-router-dom';
import { MODULE_META } from '../services/locksService.js';

export default function ModuleLockNotice({ moduleKey, type = 'locked', reason = '', updatedBy = '' }) {
  const meta = MODULE_META[moduleKey];
  const isPerm = type === 'permission';

  return (
    <div className="ayurveda-card rounded-2xl p-8 max-w-xl mx-auto text-center space-y-4 my-6">
      <div
        className={`w-16 h-16 rounded-2xl flex items-center justify-center text-2xl mx-auto ${
          isPerm ? 'bg-rose-100 text-rose-700' : 'bg-amber-100 text-amber-700'
        }`}
      >
        <i className={`fa-solid ${isPerm ? 'fa-ban' : 'fa-lock'}`} />
      </div>

      <div className="space-y-1.5">
        <span
          className={`inline-block text-[11px] font-bold uppercase px-3 py-1 rounded-full ${
            isPerm
              ? 'bg-rose-50 text-rose-800 border border-rose-200'
              : 'bg-amber-50 text-amber-900 border border-amber-200'
          }`}
        >
          {isPerm ? 'Permission Restricted' : 'Temporarily Locked by Admin'}
        </span>
        <h2 className="text-xl font-extrabold text-slate-900 pt-1">
          {meta?.labelSi || moduleKey}
        </h2>
        <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
          {isPerm
            ? 'You do not currently have permission to access this module. Contact the hospital administrator if you need access.'
            : 'මෙම අංශය තාවකාලිකව Admin විසින් Lock කර ඇත. කරුණාකර Admin වෙතින් Unlock කරගන්න.'}
        </p>
        {!isPerm && reason && (
          <p className="text-xs font-semibold text-amber-900 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 inline-block">
            Reason: {reason}
          </p>
        )}
        {!isPerm && updatedBy && (
          <p className="text-[11px] text-slate-400">Locked by: {updatedBy}</p>
        )}
      </div>

      <Link
        to="/"
        className="inline-flex items-center gap-2 bg-teal-800 hover:bg-teal-900 text-white text-xs sm:text-sm font-bold px-5 py-2.5 rounded-xl transition"
      >
        <i className="fa-solid fa-arrow-left" />
        <span>Dashboard වෙත ආපසු යන්න</span>
      </Link>
    </div>
  );
}

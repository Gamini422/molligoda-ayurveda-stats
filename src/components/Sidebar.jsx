import { NavLink } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth.js';
import { MODULE_KEYS, MODULE_META } from '../services/locksService.js';

export default function Sidebar({ open, onClose, locks = {} }) {
  const { isAdmin, allowedModules } = useAuth();

  const navLinkClass = ({ isActive }) =>
    `flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition ${
      isActive
        ? 'bg-teal-800 text-white shadow-sm'
        : 'text-slate-700 hover:bg-teal-50 hover:text-teal-900'
    }`;

  return (
    <>
      {/* Mobile/Tablet Backdrop */}
      {open && (
        <div
          className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-40 lg:hidden no-print"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed lg:sticky top-0 left-0 z-50 lg:z-20 h-screen w-72 shrink-0 bg-white/95 backdrop-blur border-r border-slate-200 flex flex-col transition-transform duration-200 ease-out no-print ${
          open ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        {/* Brand Header */}
        <div className="p-5 border-b border-slate-200 flex items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/icon-192.png?v=2"
              alt="Molligoda Ayurveda Hospital"
              className="w-11 h-11 rounded-xl object-cover shrink-0 shadow-sm border border-amber-200"
            />
            <div className="min-w-0">
              <p className="text-xs font-extrabold text-teal-900 truncate">මොල්ලිගොඩ ආයුර්වේද</p>
              <p className="text-[11px] text-slate-500 truncate">Statistics &amp; Management</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="lg:hidden text-slate-500 hover:text-slate-800 p-1.5 rounded-lg"
            aria-label="Close navigation menu"
          >
            <i className="fa-solid fa-xmark text-lg" />
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="flex-grow overflow-y-auto p-4 space-y-1.5">
          <p className="px-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Overview
          </p>
          <NavLink to="/" end onClick={onClose} className={navLinkClass}>
            <span className="flex items-center gap-2.5">
              <i className="fa-solid fa-chart-pie w-4 text-center" />
              <span>Dashboard &amp; Analytics</span>
            </span>
          </NavLink>

          <p className="px-3 pt-4 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Hospital Units
          </p>
          {MODULE_KEYS.map((key) => {
            const meta = MODULE_META[key];
            const isLocked = Boolean(locks?.[key]?.locked);
            const hasPerm = isAdmin || Boolean(allowedModules?.[key]);
            return (
              <NavLink key={key} to={meta.path} onClick={onClose} className={navLinkClass}>
                <span className="flex items-center gap-2.5 min-w-0">
                  <i className={`fa-solid ${meta.icon} w-4 text-center shrink-0`} />
                  <span className="truncate">{meta.labelEn}</span>
                </span>
                {isLocked ? (
                  <span
                    className="text-[10px] bg-amber-100 text-amber-800 px-1.5 py-0.5 rounded font-bold shrink-0"
                    title="Locked by Admin"
                  >
                    <i className="fa-solid fa-lock" />
                  </span>
                ) : !hasPerm ? (
                  <span
                    className="text-[10px] bg-rose-100 text-rose-700 px-1.5 py-0.5 rounded font-bold shrink-0"
                    title="Restricted"
                  >
                    <i className="fa-solid fa-ban" />
                  </span>
                ) : null}
              </NavLink>
            );
          })}

          {isAdmin && (
            <>
              <p className="px-3 pt-4 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Administration
              </p>
              <NavLink to="/admin" onClick={onClose} className={navLinkClass}>
                <span className="flex items-center gap-2.5">
                  <i className="fa-solid fa-user-shield w-4 text-center" />
                  <span>Admin Controls</span>
                </span>
              </NavLink>
            </>
          )}
        </nav>

        {/* Bottom Info */}
        <div className="p-4 border-t border-slate-200 text-[11px] text-slate-500">
          <p className="font-bold text-slate-700">Western Provincial Council</p>
          <p>Dept. of Ayurveda • v2.0</p>
        </div>
      </aside>
    </>
  );
}

import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../hooks/useAuth.js';
import { usePresence } from '../hooks/usePresence.js';

export default function Navbar({ onToggleSidebar }) {
  const { user, profile, isAdmin, logout } = useAuth();
  const { onlineCount, onlineUsers } = usePresence();
  const [showPresenceMenu, setShowPresenceMenu] = useState(false);
  const menuRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setShowPresenceMenu(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <header className="ayurveda-header text-white shadow-lg border-b-4 border-amber-500/80 sticky top-0 z-30 no-print">
      <div className="px-4 sm:px-6 py-3 relative z-10 flex items-center justify-between gap-3">
        {/* Left: Hamburger + Hospital Title */}
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onToggleSidebar}
            className="lg:hidden bg-white/15 hover:bg-white/25 text-white w-9 h-9 rounded-xl flex items-center justify-center border border-white/20 shrink-0"
            aria-label="Open navigation menu"
          >
            <i className="fa-solid fa-bars" />
          </button>
          <img
            src="/icon-192.png?v=2"
            alt="Molligoda Ayurveda Hospital"
            className="hidden sm:block w-10 h-10 rounded-xl object-cover border border-amber-300/70 shadow-sm shrink-0"
          />
          <div className="min-w-0">
            <p className="text-[10px] sm:text-[11px] font-bold text-amber-200 truncate">
              බස්නාහිර පළාත් ආයුර්වේද දෙපාර්තමේන්තුව
            </p>
            <h1 className="text-sm sm:text-lg font-extrabold tracking-tight truncate">
              මොල්ලිගොඩ දිස්ත්‍රික් ආයුර්වේද රෝහල
            </h1>
          </div>
        </div>

        {/* Right: Live Presence Counter + User Pill + Logout */}
        <div className="flex items-center gap-2 shrink-0">
          {/* Online Presence Popover */}
          <div className="relative" ref={menuRef}>
            <button
              type="button"
              onClick={() => setShowPresenceMenu((prev) => !prev)}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-bold bg-black/30 hover:bg-black/45 text-emerald-100 border border-emerald-400/35 transition"
              title="Active online users (real-time heartbeat)"
            >
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span>{onlineCount} Online</span>
            </button>

            {showPresenceMenu && (
              <div className="absolute right-0 mt-2 w-64 bg-white text-slate-800 rounded-2xl shadow-2xl border border-slate-200 overflow-hidden z-50">
                <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                  <span className="text-xs font-extrabold text-slate-800">
                    Active Users ({onlineCount})
                  </span>
                  <span className="text-[10px] font-semibold text-emerald-700">Live 30s</span>
                </div>
                <div className="max-h-60 overflow-y-auto divide-y divide-slate-100">
                  {onlineUsers.length === 0 ? (
                    <p className="px-4 py-4 text-xs text-slate-400 text-center">No active users</p>
                  ) : (
                    onlineUsers.map((u) => (
                      <div key={u.uid} className="px-4 py-2.5 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-900 truncate">
                            {u.displayName || u.email}
                          </p>
                          <p className="text-[10px] text-slate-500 truncate">{u.email}</p>
                        </div>
                        <span
                          className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded shrink-0 ${
                            u.role === 'admin'
                              ? 'bg-amber-100 text-amber-900'
                              : 'bg-teal-50 text-teal-800'
                          }`}
                        >
                          {u.role || 'staff'}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Current User Badge (desktop) */}
          <span className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-white/10 border border-white/20">
            <i className={`fa-solid ${isAdmin ? 'fa-user-shield text-amber-300' : 'fa-user text-emerald-200'}`} />
            <span className="max-w-[140px] truncate">{profile?.fullName || user?.email}</span>
          </span>

          <button
            type="button"
            onClick={logout}
            className="bg-white/15 hover:bg-rose-600/90 text-white px-3 py-1.5 rounded-xl text-xs font-bold border border-white/25 transition flex items-center gap-1.5"
            title="Sign Out"
          >
            <i className="fa-solid fa-right-from-bracket" />
            <span className="hidden sm:inline">Logout</span>
          </button>
        </div>
      </div>
    </header>
  );
}

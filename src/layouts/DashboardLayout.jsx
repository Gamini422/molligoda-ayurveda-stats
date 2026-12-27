import { useState } from 'react';
import { Outlet } from 'react-router-dom';
import Sidebar from '../components/Sidebar.jsx';
import Navbar from '../components/Navbar.jsx';
import { useModuleLocks } from '../hooks/useModuleLocks.js';

export default function DashboardLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const lockState = useModuleLocks();

  return (
    <div className="min-h-screen flex">
      <Sidebar
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        locks={lockState.locks}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <Navbar onToggleSidebar={() => setSidebarOpen((prev) => !prev)} />

        <main className="flex-grow p-4 sm:p-6 max-w-7xl w-full mx-auto">
          <Outlet context={lockState} />
        </main>

        <footer className="bg-white/90 border-t border-slate-200 py-3.5 px-4 sm:px-6 text-xs text-slate-500 flex flex-col sm:flex-row items-center justify-between gap-2 no-print">
          <p>
            බස්නාහිර පළාත් ආයුර්වේද දෙපාර්තමේන්තුව | මොල්ලිගොඩ දිස්ත්‍රික් ආයුර්වේද රෝහල
          </p>
          <p className="text-slate-400 font-medium flex items-center gap-1.5">
            <i className="fa-solid fa-shield-halved text-teal-700" />
            <span>Role-based Access &amp; Live Sync Enabled</span>
          </p>
        </footer>
      </div>
    </div>
  );
}

import { Link } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth.js';
import ProtectedRoute from './ProtectedRoute.jsx';

/**
 * Guards Admin-only routes (user approvals, role management, module locks, settings).
 */
export default function AdminRoute({ children }) {
  const { isAdmin } = useAuth();

  return (
    <ProtectedRoute>
      {isAdmin ? (
        children
      ) : (
        <div className="min-h-screen flex items-center justify-center p-4">
          <div className="ayurveda-card rounded-2xl p-8 max-w-md w-full text-center space-y-4">
            <div className="w-14 h-14 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center text-2xl mx-auto">
              <i className="fa-solid fa-user-lock" />
            </div>
            <h2 className="text-lg font-extrabold text-slate-900">
              Admin අවසරය අවශ්‍යයි (Admin Only)
            </h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              This section is restricted to approved hospital administrators only.
            </p>
            <Link
              to="/"
              className="inline-flex items-center justify-center gap-2 w-full bg-teal-800 hover:bg-teal-900 text-white text-sm font-bold py-2.5 rounded-xl transition"
            >
              <i className="fa-solid fa-arrow-left" />
              <span>මුල් පිටුවට යන්න (Back Home)</span>
            </Link>
          </div>
        </div>
      )}
    </ProtectedRoute>
  );
}

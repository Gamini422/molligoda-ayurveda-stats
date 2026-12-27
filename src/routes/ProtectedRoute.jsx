import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth.js';

function FullPageLoader() {
  return (
    <div className="min-h-screen flex items-center justify-center p-6">
      <div className="ayurveda-card rounded-2xl px-8 py-6 flex items-center gap-3 text-teal-900">
        <i className="fa-solid fa-spinner animate-spin text-xl" />
        <span className="text-sm font-bold">පද්ධතිය පූරණය වෙමින් පවතී… (Loading…)</span>
      </div>
    </div>
  );
}

/**
 * Guards routes requiring an authenticated AND admin-approved user.
 */
export default function ProtectedRoute({ children }) {
  const { loading, isAuthenticated, isApproved, isPending, isDisabled, profileError, logout } =
    useAuth();
  const location = useLocation();

  if (loading) return <FullPageLoader />;

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (profileError) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <div className="ayurveda-card rounded-2xl p-6 max-w-md w-full text-center space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-rose-100 text-rose-700 flex items-center justify-center text-2xl mx-auto">
            <i className="fa-solid fa-shield-halved" />
          </div>
          <h2 className="text-lg font-extrabold text-slate-900">ප්‍රවේශ දෝෂය (Profile Error)</h2>
          <p className="text-xs text-slate-600 leading-relaxed">{profileError}</p>
          <button
            type="button"
            onClick={logout}
            className="w-full bg-slate-800 hover:bg-slate-900 text-white text-sm font-bold py-2.5 rounded-xl transition"
          >
            ඉවත් වන්න (Sign Out)
          </button>
        </div>
      </div>
    );
  }

  if (isPending) {
    return <Navigate to="/pending" replace />;
  }

  if (isDisabled) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <div className="ayurveda-card rounded-2xl p-6 max-w-md w-full text-center space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-rose-100 text-rose-700 flex items-center justify-center text-2xl mx-auto">
            <i className="fa-solid fa-user-slash" />
          </div>
          <h2 className="text-lg font-extrabold text-slate-900">
            ගිණුම අක්‍රීය කර ඇත (Access Disabled)
          </h2>
          <p className="text-xs text-slate-600 leading-relaxed">
            Your account access has been disabled or rejected by the hospital administrator.
            Please contact the Admin officer if you need access restored.
          </p>
          <button
            type="button"
            onClick={logout}
            className="w-full bg-slate-800 hover:bg-slate-900 text-white text-sm font-bold py-2.5 rounded-xl transition"
          >
            ඉවත් වන්න (Sign Out)
          </button>
        </div>
      </div>
    );
  }

  if (!isApproved) {
    return <Navigate to="/pending" replace />;
  }

  return children;
}

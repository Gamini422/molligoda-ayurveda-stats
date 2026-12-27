import { Navigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth.js';

export default function PendingApprovalPage() {
  const { user, profile, loading, isAuthenticated, isApproved, logout } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="ayurveda-card rounded-2xl px-8 py-6 flex items-center gap-3 text-teal-900">
          <i className="fa-solid fa-spinner animate-spin text-xl" />
          <span className="text-sm font-bold">Checking approval status…</span>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  if (isApproved) {
    return <Navigate to="/" replace />;
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <div className="ayurveda-card rounded-2xl p-8 max-w-lg w-full text-center space-y-5">
        <div className="w-16 h-16 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center text-3xl mx-auto">
          <i className="fa-solid fa-hourglass-half" />
        </div>

        <div className="space-y-1.5">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-900 bg-amber-50 border border-amber-200 px-3 py-1 rounded-full">
            <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
            Pending Admin Approval
          </span>
          <h1 className="text-xl font-extrabold text-slate-900 pt-1">
            Admin අනුමැතිය බලාපොරොත්තුවෙන් පවතී
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
            Your registration request has been submitted. Once the hospital administrator approves
            your account, this page will open automatically.
          </p>
        </div>

        <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 text-left text-xs space-y-1.5">
          <p>
            <span className="font-bold text-slate-500">Name:</span>{' '}
            <span className="font-bold text-slate-900">
              {profile?.fullName || user?.displayName || '—'}
            </span>
          </p>
          <p>
            <span className="font-bold text-slate-500">Email:</span>{' '}
            <span className="font-semibold text-slate-800">{user?.email || '—'}</span>
          </p>
          <p>
            <span className="font-bold text-slate-500">Requested Unit:</span>{' '}
            <span className="font-semibold uppercase text-teal-900">
              {profile?.requestedUnit || 'opd'}
            </span>
          </p>
          {profile?.designation && (
            <p>
              <span className="font-bold text-slate-500">Designation:</span>{' '}
              <span className="font-semibold text-slate-800">{profile.designation}</span>
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={logout}
          className="w-full bg-slate-800 hover:bg-slate-900 text-white text-sm font-bold py-2.5 rounded-xl transition flex items-center justify-center gap-2"
        >
          <i className="fa-solid fa-right-from-bracket" />
          <span>ඉවත් වන්න (Sign Out)</span>
        </button>
      </div>
    </div>
  );
}

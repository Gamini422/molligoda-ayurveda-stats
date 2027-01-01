import { useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { firebaseConfigStatus } from '../config/firebase.js';
import { useAuth } from '../hooks/useAuth.js';
import { getAdminStatus, mapAuthErrorMessage } from '../services/authService.js';

export default function LoginPage() {
  const { isAuthenticated, isApproved, isPending, isAdmin, loading, configReady, login, register, resetPassword } =
    useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const fromPath = location.state?.from?.pathname || '/';

  const [mode, setMode] = useState('login'); // 'login' | 'register' | 'reset'
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [designation, setDesignation] = useState('');
  const [unit, setUnit] = useState('opd');

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  if (!loading && isAuthenticated) {
    if (isApproved && isAdmin) return <Navigate to="/admin" replace />;
    if (isApproved) return <Navigate to={fromPath} replace />;
    if (isPending) return <Navigate to="/pending" replace />;
  }

  function switchMode(nextMode) {
    setMode(nextMode);
    setErrorMsg('');
    setSuccessMsg('');
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    if (!configReady) {
      setErrorMsg(`පද්ධතිය තවම සකසා නොමැත (Sign-in is not set up yet). Missing: ${firebaseConfigStatus.missingKeys.join(', ')}`);
      return;
    }

    if (mode === 'register') {
      if (!fullName.trim()) {
        setErrorMsg('කරුණාකර සම්පූර්ණ නම ඇතුළත් කරන්න (Full name is required).');
        return;
      }
      if (password.length < 6) {
        setErrorMsg('මුරපදය අවම වශයෙන් අක්ෂර 6ක් විය යුතුය (Minimum 6 characters).');
        return;
      }
      if (password !== confirmPassword) {
        setErrorMsg('මුරපද දෙක නොගැළපේ (Passwords do not match).');
        return;
      }
    }

    setSubmitting(true);
    try {
      if (mode === 'login') {
        const signedInUser = await login(email, password);
        const admin = await getAdminStatus(signedInUser);
        navigate(admin ? '/admin' : fromPath, { replace: true });
      } else if (mode === 'register') {
        await register({ email, password, fullName, unit, designation });
        setSuccessMsg(
          'ලියාපදිංචි ඉල්ලීම යවන ලදී! Admin අනුමැතිය ලැබෙන තුරු රැඳී සිටින්න.'
        );
        navigate('/pending', { replace: true });
      } else if (mode === 'reset') {
        await resetPassword(email);
        setSuccessMsg(
          'මුරපදය යළි සැකසීමේ සබැඳිය ඔබගේ විද්‍යුත් තැපෑලට යවන ලදී (Password reset email sent).'
        );
      }
    } catch (err) {
      setErrorMsg(mapAuthErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col">
      <header className="ayurveda-header text-white shadow-xl border-b-4 border-amber-500/80">
        <div className="max-w-5xl mx-auto px-4 py-6 relative z-10 text-center">
          <div className="flex items-center justify-center gap-3 mb-2">
            <img
              src="/icon-192.png?v=2"
              alt="Molligoda Ayurveda Hospital"
              className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl object-cover border-2 border-amber-300/80 shadow-lg"
            />
            <div className="inline-flex items-center justify-center gap-1.5 text-xs sm:text-sm font-extrabold tracking-wide text-amber-200 bg-black/35 px-4 py-1.5 rounded-full border border-amber-400/40">
              <span>බස්නාහිර පළාත් ආයුර්වේද දෙපාර්තමේන්තුව</span>
            </div>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
            මොල්ලිගොඩ දිස්ත්‍රික් ආයුර්වේද රෝහල
          </h1>
          <p className="text-xs sm:text-sm text-emerald-100/95 mt-1">
            රෝහල් සංඛ්‍යා ලේඛන සහ කළමනාකරණ පද්ධතිය
          </p>
        </div>
      </header>

      <main className="flex-grow flex items-center justify-center px-4 py-8">
        <div className="ayurveda-card rounded-2xl w-full max-w-md overflow-hidden">
          {/* Mode Tabs */}
          <div className="grid grid-cols-2 bg-slate-100 p-1.5 gap-1.5 border-b border-slate-200">
            <button
              type="button"
              onClick={() => switchMode('login')}
              className={`py-2.5 rounded-xl text-xs sm:text-sm font-bold transition ${
                mode === 'login'
                  ? 'bg-teal-800 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              පිවිසෙන්න (Sign In)
            </button>
            <button
              type="button"
              onClick={() => switchMode('register')}
              className={`py-2.5 rounded-xl text-xs sm:text-sm font-bold transition ${
                mode === 'register'
                  ? 'bg-teal-800 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              ලියාපදිංචි ඉල්ලීම (Register)
            </button>
          </div>

          <form onSubmit={handleSubmit} className="p-6 space-y-4">
            {!configReady && (
              <div className="rounded-xl bg-amber-50 border border-amber-300 px-3.5 py-2.5 text-xs text-amber-950 font-semibold">
                <i className="fa-solid fa-triangle-exclamation mr-1.5 text-amber-600" />
                පද්ධතිය තවම සකසා නොමැත (Sign-in is not set up yet). Missing:{' '}
                <span className="break-all">{firebaseConfigStatus.missingKeys.join(', ')}</span>
              </div>
            )}

            <div className="text-center">
              <h2 className="text-lg font-extrabold text-slate-900">
                {mode === 'login' && 'පද්ධතියට පිවිසෙන්න'}
                {mode === 'register' && 'නව ගිණුම් ඉල්ලීම (Admin Approval)'}
                {mode === 'reset' && 'මුරපදය යළි සකසන්න'}
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                {mode === 'login' && 'ඔබගේ විද්‍යුත් තැපෑල සහ මුරපදය ඇතුළත් කරන්න'}
                {mode === 'register' &&
                  'ලියාපදිංචියෙන් පසු Admin අනුමැතිය ලැබුණු විට පද්ධතියට පිවිසිය හැක'}
                {mode === 'reset' && 'Reset link එකක් ලබා ගැනීමට ඔබගේ විද්‍යුත් තැපෑල ඇතුළත් කරන්න'}
              </p>
            </div>

            {errorMsg && (
              <div className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-semibold text-rose-800 flex items-start gap-2">
                <i className="fa-solid fa-circle-exclamation mt-0.5 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            {successMsg && (
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs font-semibold text-emerald-900 flex items-start gap-2">
                <i className="fa-solid fa-circle-check mt-0.5 shrink-0" />
                <span>{successMsg}</span>
              </div>
            )}

            {mode === 'register' && (
              <>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    සම්පූර්ණ නම (Full Name) *
                  </label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="උදා: වෛද්‍ය ඒ. පෙරේරා"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:ring-2 focus:ring-teal-600 focus:outline-none bg-white"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      අංශය (Unit) *
                    </label>
                    <select
                      value={unit}
                      onChange={(e) => setUnit(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm font-semibold bg-white"
                    >
                      <option value="opd">OPD &amp; Clinics</option>
                      <option value="wards">Inpatient Wards</option>
                      <option value="panchakarma">Panchakarma Unit</option>
                      <option value="admin">Administration</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      තනතුර (Designation)
                    </label>
                    <input
                      type="text"
                      value={designation}
                      onChange={(e) => setDesignation(e.target.value)}
                      placeholder="MO / Nurse / Clerk"
                      className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm bg-white"
                    />
                  </div>
                </div>
              </>
            )}

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                විද්‍යුත් තැපෑල (Email) *
              </label>
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="staff@hospital.lk"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:ring-2 focus:ring-teal-600 focus:outline-none bg-white"
              />
            </div>

            {mode !== 'reset' && (
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  මුරපදය (Password) *
                </label>
                <input
                  type="password"
                  required
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:ring-2 focus:ring-teal-600 focus:outline-none bg-white"
                />
              </div>
            )}

            {mode === 'register' && (
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  මුරපදය තහවුරු කරන්න (Confirm Password) *
                </label>
                <input
                  type="password"
                  required
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:ring-2 focus:ring-teal-600 focus:outline-none bg-white"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full bg-teal-800 hover:bg-teal-900 disabled:bg-slate-400 text-white font-bold py-3 rounded-xl shadow-md transition flex items-center justify-center gap-2 text-sm"
            >
              {submitting && <i className="fa-solid fa-spinner animate-spin" />}
              <span>
                {mode === 'login' && 'පිවිසෙන්න (Sign In)'}
                {mode === 'register' && 'අනුමැතිය සඳහා ඉල්ලන්න (Submit Request)'}
                {mode === 'reset' && 'Reset Link යවන්න'}
              </span>
            </button>

            <div className="text-center pt-1">
              {mode === 'login' ? (
                <button
                  type="button"
                  onClick={() => switchMode('reset')}
                  className="text-xs font-semibold text-teal-800 hover:underline"
                >
                  මුරපදය අමතකද? (Forgot password?)
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className="text-xs font-semibold text-slate-600 hover:underline"
                >
                  පිවිසුම් පිටුවට ආපසු යන්න (Back to Sign In)
                </button>
              )}
            </div>
          </form>
        </div>
      </main>
    </div>
  );
}

import { useCallback, useEffect, useState } from 'react';
import {
  checkHospitalDataHealth,
  getFirebaseSetupSummary,
  subscribeToConnectionState,
} from '../services/connectionService.js';

const SOCKET_STYLES = {
  connected: {
    label: 'Connected (Live Socket)',
    badge: 'bg-emerald-100 text-emerald-900 border-emerald-300',
    dot: 'bg-emerald-500 animate-pulse',
  },
  disconnected: {
    label: 'Disconnected / Connecting…',
    badge: 'bg-amber-100 text-amber-900 border-amber-300',
    dot: 'bg-amber-500',
  },
  unconfigured: {
    label: 'Not Configured (.env.local missing)',
    badge: 'bg-rose-100 text-rose-900 border-rose-300',
    dot: 'bg-rose-500',
  },
  error: {
    label: 'Connection Error',
    badge: 'bg-rose-100 text-rose-900 border-rose-300',
    dot: 'bg-rose-600',
  },
};

export default function FirebaseStatusCard() {
  const setup = getFirebaseSetupSummary();
  const [socketState, setSocketState] = useState(
    setup.isConfigured ? 'disconnected' : 'unconfigured'
  );
  const [testing, setTesting] = useState(false);
  const [checkResult, setCheckResult] = useState(null);

  useEffect(() => {
    const unsubscribe = subscribeToConnectionState(setSocketState);
    return unsubscribe;
  }, []);

  const runHealthCheck = useCallback(async () => {
    setTesting(true);
    const result = await checkHospitalDataHealth();
    setCheckResult(result);
    setTesting(false);
  }, []);

  useEffect(() => {
    if (setup.isConfigured && socketState === 'connected' && !checkResult) {
      runHealthCheck();
    }
  }, [setup.isConfigured, socketState, checkResult, runHealthCheck]);

  const socketUi = SOCKET_STYLES[socketState] || SOCKET_STYLES.disconnected;

  const isPermissionDenied =
    checkResult?.errorCode === 'PERMISSION_DENIED' ||
    String(checkResult?.error || '').toLowerCase().includes('permission_denied');

  return (
    <section className="ayurveda-card rounded-2xl p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900 flex items-center gap-2">
            <i className="fa-solid fa-fire text-amber-500" />
            <span>Firebase Live Connection Check</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            සජීවී දත්ත ගබඩා සම්බන්ධතා පරීක්ෂාව (Read-only — පවතින දත්ත වෙනස් නොවේ)
          </p>
        </div>

        <span
          className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-bold border ${socketUi.badge}`}
        >
          <span className={`w-2 h-2 rounded-full ${socketUi.dot}`} />
          <span>{socketUi.label}</span>
        </span>
      </div>

      {/* Config Checklist */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
        <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5">
          <p className="font-bold text-slate-500">Environment Keys</p>
          <p
            className={`font-extrabold mt-1 ${
              setup.isConfigured ? 'text-emerald-800' : 'text-rose-700'
            }`}
          >
            {setup.isConfigured
              ? 'All required keys loaded'
              : `${setup.missingKeys.length} key(s) missing`}
          </p>
        </div>

        <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5">
          <p className="font-bold text-slate-500">Project ID</p>
          <p className="font-extrabold text-slate-900 mt-1 truncate">
            {setup.projectId || '—'}
          </p>
        </div>

        <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5">
          <p className="font-bold text-slate-500">Auth / RTDB SDK</p>
          <p className="font-extrabold text-slate-900 mt-1">
            Auth: {setup.authReady ? 'OK' : 'Off'} • RTDB: {setup.dbReady ? 'OK' : 'Off'}
          </p>
        </div>
      </div>

      {/* Missing Env Keys Warning */}
      {!setup.isConfigured && (
        <div className="rounded-xl bg-amber-50 border border-amber-300 p-4 text-xs text-amber-950 space-y-2">
          <p className="font-bold flex items-center gap-2">
            <i className="fa-solid fa-triangle-exclamation text-amber-600" />
            <span>Action Needed: Fill in your Firebase values in `.env.local`</span>
          </p>
          <p className="text-amber-900">Missing environment variable(s):</p>
          <ul className="list-disc list-inside font-mono text-[11px] space-y-0.5">
            {setup.missingKeys.map((key) => (
              <li key={key}>{key}</li>
            ))}
          </ul>
          <p className="text-amber-900 pt-1">
            After editing <code className="font-bold">.env.local</code>, restart{' '}
            <code className="font-bold">npm run dev</code> so Vite loads the new values.
          </p>
        </div>
      )}

      {setup.initError && (
        <div className="rounded-xl bg-rose-50 border border-rose-300 p-4 text-xs text-rose-900">
          <p className="font-bold">SDK Initialization Error</p>
          <p className="mt-1 font-mono">{setup.initError}</p>
        </div>
      )}

      {/* Database URL Preview + Manual Retest */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div className="text-xs text-slate-600 truncate max-w-full">
          <span className="font-bold text-slate-700">RTDB Node Checked: </span>
          <code className="bg-slate-100 px-2 py-0.5 rounded text-teal-900">
            /molligoda_hospital_data
          </code>
        </div>

        <button
          type="button"
          onClick={runHealthCheck}
          disabled={testing || !setup.isConfigured}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold bg-teal-800 hover:bg-teal-900 disabled:bg-slate-300 disabled:text-slate-600 text-white transition shadow-sm"
        >
          <i className={`fa-solid fa-arrows-rotate ${testing ? 'animate-spin' : ''}`} />
          <span>{testing ? 'Testing…' : 'Test Live Connection'}</span>
        </button>
      </div>

      {/* Health Check Result */}
      {checkResult && (
        <div
          className={`rounded-xl p-4 border text-xs space-y-2 ${
            checkResult.ok
              ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
              : isPermissionDenied
                ? 'bg-amber-50 border-amber-300 text-amber-950'
                : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          {checkResult.ok ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-extrabold flex items-center gap-2">
                  <i className="fa-solid fa-circle-check text-emerald-600" />
                  <span>
                    {checkResult.hasLegacyData
                      ? 'Realtime Database connected — existing hospital data detected!'
                      : 'Realtime Database connected — node is currently empty (ready to initialize).'}
                  </span>
                </p>
                <span className="font-mono font-bold text-emerald-800">
                  {checkResult.latencyMs} ms
                </span>
              </div>

              {checkResult.hasLegacyData && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2">
                  <div className="bg-white/90 rounded-lg p-2.5 border border-emerald-200">
                    <span className="text-[11px] text-slate-500 block">Clinics</span>
                    <span className="font-extrabold text-sm text-slate-900">
                      {checkResult.summary.clinics}
                    </span>
                  </div>
                  <div className="bg-white/90 rounded-lg p-2.5 border border-emerald-200">
                    <span className="text-[11px] text-slate-500 block">OPD Records</span>
                    <span className="font-extrabold text-sm text-slate-900">
                      {checkResult.summary.records}
                    </span>
                  </div>
                  <div className="bg-white/90 rounded-lg p-2.5 border border-emerald-200">
                    <span className="text-[11px] text-slate-500 block">Ward Records</span>
                    <span className="font-extrabold text-sm text-slate-900">
                      {checkResult.summary.wardRecords}
                    </span>
                  </div>
                  <div className="bg-white/90 rounded-lg p-2.5 border border-emerald-200">
                    <span className="text-[11px] text-slate-500 block">Panchakarma</span>
                    <span className="font-extrabold text-sm text-slate-900">
                      {checkResult.summary.pkRecords}
                    </span>
                  </div>
                </div>
              )}

              {checkResult.summary?.updatedAt && (
                <p className="text-[11px] text-emerald-800 pt-1">
                  Last updatedAt: <span className="font-mono">{checkResult.summary.updatedAt}</span>
                </p>
              )}
            </>
          ) : isPermissionDenied ? (
            <>
              <p className="font-extrabold flex items-center gap-2">
                <i className="fa-solid fa-shield-halved text-amber-600" />
                <span>
                  Connected to Firebase, but rules require sign-in (`PERMISSION_DENIED`)
                </span>
              </p>
              <p className="text-amber-900 leading-relaxed">
                This is expected if your Realtime Database rules already block unauthenticated reads.
                After we wire up Firebase Auth in <strong>Phase 3</strong> (and finalize rules in{' '}
                <strong>Phase 8</strong>), authenticated approved users will read and sync cleanly.
              </p>
              <p className="text-[11px] font-mono text-amber-800">
                Latency: {checkResult.latencyMs} ms • Code: {checkResult.errorCode}
              </p>
            </>
          ) : (
            <>
              <p className="font-extrabold flex items-center gap-2">
                <i className="fa-solid fa-circle-exclamation text-rose-600" />
                <span>Database Read Failed ({checkResult.errorCode})</span>
              </p>
              <p className="font-mono text-[11px]">{checkResult.error}</p>
            </>
          )}
        </div>
      )}
    </section>
  );
}

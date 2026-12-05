import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  BusFront,
  Check,
  CheckCircle2,
  LogOut,
  Sparkles,
  UserPlus,
} from 'lucide-react';
import {
  approveExtraShuttleDispatch,
  getAllStudents,
  getAdminDashboard,
  registerStudent,
  type AdminDashboard,
  type User,
} from '../services/api';

interface AdminPortalProps {
  user: User;
  onLogout: () => void;
}

type AdminTab = 'dashboard' | 'register';

export function AdminPortal({ onLogout }: AdminPortalProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>('dashboard');
  const [dashboard, setDashboard] = useState<AdminDashboard | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Register Student state
  const [students, setStudents] = useState<User[]>([]);
  const [studentId, setStudentId] = useState('');
  const [fullName, setFullName] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [isRegistering, setIsRegistering] = useState(false);
  const isExtraDispatched = dashboard?.dispatched ?? false;

  useEffect(() => {
    let active = true;
    void Promise.all([getAdminDashboard(), getAllStudents()])
      .then(([adminDashboard, registeredStudents]) => {
        if (active) {
          setDashboard(adminDashboard);
          setStudents(registeredStudents);
        }
      })
      .catch((error: unknown) => {
        if (active) {
          setToastMessage(
            error instanceof Error ? error.message : 'Unable to load admin data.'
          );
        }
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => {
      setToastMessage(null);
    }, 2800);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  async function handleApproveExtraShuttle() {
    if (isExtraDispatched) return;
    try {
      await approveExtraShuttleDispatch();
      setDashboard(await getAdminDashboard());
      setToastMessage('Extra shuttle dispatched for 08:00 AM tomorrow (+40 seats).');
    } catch (error) {
      setToastMessage(
        error instanceof Error ? error.message : 'Unable to dispatch extra shuttle.'
      );
    }
  }

  async function handleRegisterSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFormError(null);
    setIsRegistering(true);
    try {
      const created = await registerStudent({
        id: studentId,
        name: fullName,
      });
      setStudents(await getAllStudents());
      setStudentId('');
      setFullName('');
      setToastMessage(
        `Registered ${created.name} (${created.id}). Ready to log in.`
      );
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Unable to register student.'
      );
    } finally {
      setIsRegistering(false);
    }
  }

  return (
    <div className="h-dvh w-full overflow-y-auto bg-slate-100">
      <div className="relative max-w-5xl mx-auto w-full min-h-dvh flex flex-col bg-slate-50 border-x border-slate-200/60">
        {/* Top Toast Banner */}
        {toastMessage && (
          <div
            role="status"
            aria-live="polite"
            className="fixed md:absolute top-4 left-4 right-4 md:left-auto md:right-6 z-50 bg-slate-900 text-white rounded-xl px-4 py-2.5 flex items-center gap-2 shadow-sm"
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span className="text-xs font-medium">{toastMessage}</span>
          </div>
        )}

        {/* Responsive Top Header Bar */}
        <header className="shrink-0 bg-white border-b border-slate-200/80 px-4 md:px-6 py-3.5 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          {/* Brand Title + Mobile Logout Row */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-slate-900 text-white flex items-center justify-center shrink-0">
                <BusFront className="w-4 h-4" strokeWidth={1.9} />
              </div>
              <div className="flex items-center flex-wrap gap-1.5 min-w-0">
                <h1 className="text-base font-semibold tracking-tight text-slate-900">
                  JomShuttle Admin
                </h1>
                <span className="px-2.5 py-0.5 rounded-full bg-slate-100 border border-slate-200/80 text-[11px] font-medium text-slate-600">
                  Transport Operations
                </span>
              </div>
            </div>

            {/* Mobile Logout Button */}
            <button
              type="button"
              onClick={onLogout}
              className="md:hidden shrink-0 h-9 px-3 rounded-xl bg-white hover:bg-slate-50 border border-slate-200/90 text-xs font-medium text-slate-700 inline-flex items-center gap-1.5 transition cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5 text-slate-500" />
              <span>Logout</span>
            </button>
          </div>

          {/* 2-Tab Segmented Switcher */}
          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 w-full md:w-80 shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('dashboard')}
              className={`h-8 rounded-lg text-xs font-medium transition cursor-pointer ${
                activeTab === 'dashboard'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              Operations Dashboard
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('register')}
              className={`h-8 rounded-lg text-xs font-medium transition cursor-pointer ${
                activeTab === 'register'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              Register Student
            </button>
          </div>

          {/* Desktop Logout Button */}
          <button
            type="button"
            onClick={onLogout}
            className="hidden md:inline-flex shrink-0 h-9 px-3.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-200/90 text-xs font-medium text-slate-700 items-center gap-1.5 transition cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5 text-slate-500" />
            <span>Logout</span>
          </button>
        </header>

        {/* Main Content (Scrolls on mobile, strictly zero-scroll on md+) */}
        <main className="flex-1 p-4 md:p-6 flex flex-col">
          {activeTab === 'dashboard' ? (
            <div className="flex-1 flex flex-col md:justify-between gap-4 md:gap-5">
              {/* Row 1: 3 Responsive KPI Cards */}
              <section className="grid grid-cols-1 sm:grid-cols-3 gap-3 md:gap-4 shrink-0">
                <div className="bg-white rounded-2xl border border-slate-200/80 p-4 md:p-5">
                  <p className="text-xs font-medium text-slate-500">
                    Seat Utilization Rate
                  </p>
                  <p className="text-2xl md:text-3xl font-semibold tracking-tight text-slate-900 mt-1.5 tabular-nums">
                    {dashboard?.kpis.seatUtilizationRate ?? 0}%
                  </p>
                  <p className="text-xs text-emerald-700 font-medium mt-1">
                    +18% vs static schedule
                  </p>
                </div>

                <div className="bg-white rounded-2xl border border-slate-200/80 p-4 md:p-5">
                  <p className="text-xs font-medium text-slate-500">
                    Predicted No-Show Rate
                  </p>
                  <p className="text-2xl md:text-3xl font-semibold tracking-tight text-slate-900 mt-1.5 tabular-nums">
                    {dashboard?.kpis.predictedNoShowRate ?? 0}%
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    AI overbooking buffer active
                  </p>
                </div>

                <div className="bg-white rounded-2xl border border-slate-200/80 p-4 md:p-5">
                  <p className="text-xs font-medium text-slate-500">
                    Next-Day Peak Shortfall
                  </p>
                  <p
                    className={`text-2xl md:text-3xl font-semibold tracking-tight mt-1.5 tabular-nums ${
                      isExtraDispatched ? 'text-emerald-700' : 'text-amber-700'
                    }`}
                  >
                    {dashboard?.kpis.peakShortfall
                      ? `-${dashboard.kpis.peakShortfall} Seats`
                      : '0 Seats'}
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    {isExtraDispatched
                      ? 'Absorbed by extra 08:00 AM shuttle'
                      : '07:30–08:30 AM Peak'}
                  </p>
                </div>
              </section>

              {/* Row 2: AI Dispatch Recommendation Card */}
              <section
                className={`rounded-2xl border p-4 md:p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4 md:gap-6 shrink-0 transition-colors ${
                  isExtraDispatched
                    ? 'bg-emerald-50/70 border-emerald-200/80'
                    : 'bg-white border-amber-200/90'
                }`}
              >
                <div className="flex items-start gap-3.5 min-w-0">
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                      isExtraDispatched
                        ? 'bg-emerald-100 text-emerald-700'
                        : 'bg-amber-50 border border-amber-200/80 text-amber-700'
                    }`}
                  >
                    <Sparkles className="w-5 h-5" strokeWidth={1.85} />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center flex-wrap gap-2">
                      <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                        AI Dispatch Recommendation
                      </span>
                      <span
                        className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                          isExtraDispatched
                            ? 'bg-emerald-100 text-emerald-700'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {isExtraDispatched ? 'Resolved' : 'High Impact'}
                      </span>
                    </div>
                    <p className="text-sm font-medium text-slate-900 mt-1 leading-relaxed">
                        {dashboard?.aiRecommendation ?? 'Loading dispatch recommendation...'}
                    </p>
                  </div>
                </div>

                {isExtraDispatched ? (
                  <button
                    type="button"
                    disabled
                    className="w-full md:w-auto shrink-0 h-11 px-5 rounded-xl bg-emerald-600 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                  >
                    <span>Dispatched</span>
                    <Check className="w-4 h-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void handleApproveExtraShuttle()}
                    className="w-full md:w-auto shrink-0 h-11 px-5 rounded-xl bg-slate-900 hover:bg-slate-800 active:scale-[0.99] text-white text-xs font-medium transition cursor-pointer"
                  >
                    Approve Extra Shuttle
                  </button>
                )}
              </section>

              {/* Row 3: Compact 3-Row Live Shuttle Fleet Table */}
              <section className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden shrink-0">
                <div className="px-4 md:px-5 py-3.5 border-b border-slate-100 flex items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold text-slate-900">
                    Live Shuttle Fleet
                  </h2>
                  <span className="text-[11px] text-slate-400">
                    Real-time NFC boarding telemetry
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[460px] text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-100 text-[11px] font-medium uppercase tracking-wider text-slate-400">
                        <th className="py-2.5 px-4 md:px-5">Shuttle</th>
                        <th className="py-2.5 px-4 md:px-5">Slot</th>
                        <th className="py-2.5 px-4 md:px-5">Occupancy</th>
                        <th className="py-2.5 px-4 md:px-5 text-right">
                          Status
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-sm">
                      {(dashboard?.fleetList ?? []).map((row, index) => (
                        <tr
                          key={`${row.name}-${row.slot}-${index}`}
                          className="hover:bg-slate-50/70"
                        >
                          <td className="py-3 px-4 md:px-5 font-semibold text-slate-900 whitespace-nowrap">
                            {row.name}
                          </td>
                          <td className="py-3 px-4 md:px-5 text-slate-600 tabular-nums whitespace-nowrap">
                            {row.slot}
                          </td>
                          <td className="py-3 px-4 md:px-5 text-slate-700 font-medium tabular-nums whitespace-nowrap">
                            {row.occupied} / {row.capacity}
                          </td>
                          <td className="py-3 px-4 md:px-5 text-right whitespace-nowrap">
                            <span
                              className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                                row.status === 'Full'
                                  ? 'bg-amber-50 border border-amber-200/80 text-amber-800'
                                  : row.status === 'Boarding'
                                    ? 'bg-emerald-50 border border-emerald-200/80 text-emerald-700'
                                    : 'bg-slate-100 border border-slate-200/80 text-slate-600'
                              }`}
                            >
                              {row.status}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          ) : (
            /* Tab 2: Register Student (1-col on mobile, 2-col split on desktop) */
            <div className="flex-1 grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Left / Top Panel: Form Card */}
              <section className="bg-white rounded-2xl border border-slate-200/80 p-5 md:p-6 flex flex-col justify-between">
                <div>
                  <div className="flex items-start gap-3 mb-5">
                    <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
                      <UserPlus className="w-4 h-4" strokeWidth={1.9} />
                    </div>
                    <div>
                      <h2 className="text-base font-semibold text-slate-900">
                        Register New Student
                      </h2>
                      <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                        Timetable syncs automatically once linked to University
                        Portal.
                      </p>
                    </div>
                  </div>

                  <form
                    id="register-student-form"
                    onSubmit={handleRegisterSubmit}
                    className="space-y-4"
                    noValidate
                  >
                    <div>
                      <label
                        htmlFor="reg-student-id"
                        className="block text-xs font-medium text-slate-700 mb-1.5"
                      >
                        Student ID
                      </label>
                      <input
                        id="reg-student-id"
                        type="text"
                        placeholder="e.g., TP078910"
                        value={studentId}
                        onChange={(e) => {
                          setStudentId(e.target.value);
                          if (formError) setFormError(null);
                        }}
                        className="w-full h-11 px-3.5 rounded-xl bg-slate-50/70 border border-slate-200 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-slate-900 transition-colors"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="reg-full-name"
                        className="block text-xs font-medium text-slate-700 mb-1.5"
                      >
                        Full Name
                      </label>
                      <input
                        id="reg-full-name"
                        type="text"
                        placeholder="e.g., Nurul Aina"
                        value={fullName}
                        onChange={(e) => {
                          setFullName(e.target.value);
                          if (formError) setFormError(null);
                        }}
                        className="w-full h-11 px-3.5 rounded-xl bg-slate-50/70 border border-slate-200 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-slate-900 transition-colors"
                      />
                    </div>

                    {formError && (
                      <div
                        role="alert"
                        className="flex items-center gap-2 text-xs text-rose-600 bg-rose-50 border border-rose-200/70 rounded-xl px-3 py-2"
                      >
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                        <span>{formError}</span>
                      </div>
                    )}
                  </form>
                </div>

                <button
                  type="submit"
                  form="register-student-form"
                  disabled={isRegistering}
                  className="mt-5 w-full h-11 rounded-xl bg-slate-900 hover:bg-slate-800 active:scale-[0.99] disabled:opacity-60 text-white text-sm font-medium transition cursor-pointer"
                >
                  {isRegistering ? 'Registering...' : 'Register Student'}
                </button>
              </section>

              {/* Right / Bottom Panel: Registered Students List Card */}
              <section className="bg-white rounded-2xl border border-slate-200/80 flex flex-col">
                <div className="px-4 md:px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-2 shrink-0">
                  <div>
                    <h2 className="text-sm font-semibold text-slate-900">
                      Registered Students
                    </h2>
                    <p className="text-[11px] text-slate-400">
                      Newly registered IDs can sign in immediately on Login
                    </p>
                  </div>
                  <span className="shrink-0 px-2.5 py-1 rounded-full bg-slate-100 text-[11px] font-semibold text-slate-600 tabular-nums">
                    {students.length} Total
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full min-w-[340px] text-left border-collapse">
                    <thead className="sticky top-0 bg-white">
                      <tr className="border-b border-slate-100 text-[11px] font-medium uppercase tracking-wider text-slate-400">
                        <th className="py-2.5 px-4 md:px-5">Student ID</th>
                        <th className="py-2.5 px-4 md:px-5">Name</th>
                        <th className="py-2.5 px-4 md:px-5 text-right">
                          Portal Status
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-sm">
                      {students.map((student) => {
                        const isSynced = student.portalSyncStatus === 'synced';
                        return (
                          <tr
                            key={student.id}
                            className="hover:bg-slate-50/70"
                          >
                            <td className="py-3 px-4 md:px-5 font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                              {student.id}
                            </td>
                            <td className="py-3 px-4 md:px-5 text-slate-700">
                              {student.name}
                            </td>
                            <td className="py-3 px-4 md:px-5 text-right whitespace-nowrap">
                              {isSynced ? (
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200/80 text-[11px] font-semibold text-emerald-700">
                                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                                  Synced
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-50 border border-amber-200/80 text-[11px] font-semibold text-amber-800">
                                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                                  Pending Sync
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}

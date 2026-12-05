import { useState, type FormEvent } from 'react';
import { BusFront, ArrowRight, AlertCircle } from 'lucide-react';
import { loginUser, type User } from '../services/api';

interface LoginPageProps {
  onLoginSuccess: (user: User) => void;
}

const DEMO_ACCOUNTS = [
  { id: 'S001', label: '8:30 AM Student' },
  { id: 'S002', label: '10:00 AM Student' },
  { id: 'ADMIN01', label: 'Admin' },
] as const;

export function LoginPage({ onLoginSuccess }: LoginPageProps) {
  const [userId, setUserId] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleLogin(idToUse: string, pwdToUse?: string) {
    setError(null);
    setIsSubmitting(true);
    try {
      const user = await loginUser(idToUse, pwdToUse);
      onLoginSuccess(user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setIsSubmitting(false);
    }
  }

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    void handleLogin(userId, password);
  }

  return (
    <div className="flex-1 flex flex-col justify-between px-6 py-6 overflow-hidden">
      {/* Top spacer for balanced vertical centering */}
      <div className="h-6 shrink-0" aria-hidden="true" />

      {/* Center Content: Header + Form Card + Footer Note */}
      <main className="w-full flex flex-col items-center">
        {/* Brand Header */}
        <header className="flex flex-col items-center text-center mb-7">
          <div className="w-12 h-12 rounded-2xl bg-slate-900 text-white flex items-center justify-center mb-3.5">
            <BusFront className="w-6 h-6" strokeWidth={1.85} />
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            JomShuttle
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Smart Campus Shuttle Allocation
          </p>
        </header>

        {/* Login Form Card */}
        <section className="w-full bg-white rounded-2xl border border-slate-200/80 p-5">
          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <div>
              <label
                htmlFor="user-id"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Student / Admin ID
              </label>
              <input
                id="user-id"
                type="text"
                autoComplete="username"
                placeholder="TP061234 or S001"
                value={userId}
                onChange={(e) => {
                  setUserId(e.target.value);
                  if (error) setError(null);
                }}
                className="w-full h-11 px-3.5 rounded-xl bg-slate-50/70 border border-slate-200 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-slate-900 transition-colors"
              />
            </div>

            <div>
              <label
                htmlFor="password"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Password
              </label>
              <input
                id="password"
                type="password"
                autoComplete="current-password"
                placeholder="Enter password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl bg-slate-50/70 border border-slate-200 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-slate-900 transition-colors"
              />
            </div>

            {error && (
              <div
                role="alert"
                className="flex items-center gap-2 text-xs text-rose-600 bg-rose-50 border border-rose-200/70 rounded-xl px-3 py-2"
              >
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full h-11 rounded-xl bg-slate-900 hover:bg-slate-800 active:scale-[0.99] disabled:opacity-60 text-white text-sm font-medium flex items-center justify-center gap-2 transition cursor-pointer"
            >
              <span>{isSubmitting ? 'Signing in...' : 'Login'}</span>
              {!isSubmitting && <ArrowRight className="w-4 h-4" />}
            </button>
          </form>
        </section>

        {/* Subtle Footer Note */}
        <p className="text-xs text-slate-400 mt-4 text-center">
          New student? Contact Admin.
        </p>
      </main>

      {/* Subtle Demo Quick Login Bar pinned near bottom */}
      <footer className="pt-4 shrink-0">
        <p className="text-[10px] font-medium uppercase tracking-wider text-slate-400 text-center mb-2">
          Demo Quick Login
        </p>
        <div className="flex items-center justify-center gap-1.5 flex-wrap">
          {DEMO_ACCOUNTS.map((account) => (
            <button
              key={account.id}
              type="button"
              disabled={isSubmitting}
              onClick={() => void handleLogin(account.id)}
              className="px-3 py-1.5 rounded-full bg-white border border-slate-200/80 text-[11px] font-medium text-slate-600 hover:text-slate-900 hover:border-slate-300 active:scale-[0.98] transition cursor-pointer"
            >
              {account.label}
            </button>
          ))}
        </div>
      </footer>
    </div>
  );
}

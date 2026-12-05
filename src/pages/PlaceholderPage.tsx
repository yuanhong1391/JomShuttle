import { CheckCircle2, LogOut } from 'lucide-react';
import type { User } from '../services/api';

interface PlaceholderPageProps {
  user: User;
  onLogout: () => void;
}

export function PlaceholderPage({ user, onLogout }: PlaceholderPageProps) {
  return (
    <div className="flex-1 min-h-0 overflow-y-auto flex flex-col items-center justify-center px-6">
      <div className="w-full bg-white rounded-2xl border border-slate-200/80 p-6 text-center">
        <div className="w-10 h-10 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto mb-4">
          <CheckCircle2 className="w-5 h-5" />
        </div>

        <p className="text-base font-semibold text-slate-900">
          Logged in as {user.name} ({user.role})
        </p>
        <p className="text-xs text-slate-400 mt-1">
          ID: {user.id} · Round 1 Placeholder
        </p>

        <button
          type="button"
          onClick={onLogout}
          className="mt-6 w-full h-11 rounded-xl bg-slate-900 hover:bg-slate-800 active:scale-[0.99] text-white text-sm font-medium flex items-center justify-center gap-2 transition cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          <span>Logout</span>
        </button>
      </div>
    </div>
  );
}

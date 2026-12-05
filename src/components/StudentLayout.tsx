import { useEffect, useState } from 'react';
import { CheckCircle2, LogOut, ShieldCheck } from 'lucide-react';
import type { User } from '../services/api';
import { BottomNav, type StudentTab } from './BottomNav';
import { CustomRideModal } from './CustomRideModal';
import { HomePage } from '../pages/HomePage';

interface StudentLayoutProps {
  user: User;
  onLogout: () => void;
}

const TAB_PLACEHOLDERS: Record<Exclude<StudentTab, 'home'>, { title: string; subtitle: string }> = {
  rsvp: {
    title: 'RSVP View — Coming in Round 3',
    subtitle: 'Confirm tomorrow’s morning and return shuttle seats here.',
  },
  pass: {
    title: 'Shuttle Pass — Coming in Round 4',
    subtitle: 'Your allocated boarding pass and seat status will appear here.',
  },
  checkin: {
    title: 'Check-In — Coming in Round 4',
    subtitle: 'Scan the shuttle QR code upon boarding.',
  },
};

export function StudentLayout({ user, onLogout }: StudentLayoutProps) {
  const [activeTab, setActiveTab] = useState<StudentTab>('home');
  const [isCustomRideOpen, setIsCustomRideOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => {
      setToastMessage(null);
    }, 2500);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  function handleCustomRideSuccess(message: string) {
    setIsCustomRideOpen(false);
    setToastMessage(message);
  }

  return (
    <div className="flex-1 h-full overflow-hidden flex flex-col">
      {/* Subtle Top Toast Banner */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="absolute top-3 left-4 right-4 z-50 bg-slate-900 text-white rounded-xl px-3.5 py-2.5 flex items-center gap-2 shadow-sm"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span className="text-xs font-medium leading-snug">{toastMessage}</span>
        </div>
      )}

      {/* Fixed Top Header Bar */}
      <header className="shrink-0 px-5 pt-4 pb-2.5 flex items-center justify-between">
        <div className="min-w-0 flex items-center gap-2.5">
          <h1 className="text-base font-semibold tracking-tight text-slate-900 truncate">
            Hi, {user.name}
          </h1>
          {typeof user.reliabilityScore === 'number' && (
            <span className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white border border-slate-200/80 text-[11px] font-medium text-slate-700">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
              <span>Score: {user.reliabilityScore}</span>
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={onLogout}
          aria-label="Logout"
          title="Logout"
          className="shrink-0 w-9 h-9 rounded-xl bg-white border border-slate-200/80 flex items-center justify-center text-slate-500 hover:text-slate-900 hover:border-slate-300 transition cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
        </button>
      </header>

      {/* Main Content Area (Strictly Zero Scroll) */}
      <main className="flex-1 overflow-hidden flex flex-col">
        {activeTab === 'home' ? (
          <HomePage
            user={user}
            onGoToRsvp={() => setActiveTab('rsvp')}
            onOpenCustomRide={() => setIsCustomRideOpen(true)}
          />
        ) : (
          <div className="flex-1 flex items-center justify-center px-5 overflow-hidden">
            <div className="w-full bg-white rounded-2xl border border-slate-200/80 p-6 text-center">
              <p className="text-sm font-semibold text-slate-900">
                {TAB_PLACEHOLDERS[activeTab].title}
              </p>
              <p className="text-xs text-slate-400 mt-1.5">
                {TAB_PLACEHOLDERS[activeTab].subtitle}
              </p>
            </div>
          </div>
        )}
      </main>

      {/* Pinned 4-Tab Bottom Navigation */}
      <BottomNav activeTab={activeTab} onSelectTab={setActiveTab} />

      {/* Centered Custom / Early Ride Modal */}
      {isCustomRideOpen && (
        <CustomRideModal
          userId={user.id}
          onClose={() => setIsCustomRideOpen(false)}
          onSuccess={handleCustomRideSuccess}
        />
      )}
    </div>
  );
}

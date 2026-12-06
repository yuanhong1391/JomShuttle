import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, LogOut, ShieldCheck } from 'lucide-react';
import {
  bookCustomOrReschedulePass,
  confirmRsvp,
  fetchRsvpState,
  getRsvpState,
  releaseSeat,
  skipRsvp,
  type RideDirection,
  type User,
  type UserRsvpBundle,
} from '../services/api';
import { BottomNav, type StudentTab } from './BottomNav';
import { CustomRideModal } from './CustomRideModal';
import { HomePage } from '../pages/HomePage';
import { RsvpPage } from '../pages/RsvpPage';
import { PassPage } from '../pages/PassPage';
import { CarpoolPage } from '../pages/CarpoolPage';
import { CheckInPage } from '../pages/CheckInPage';

interface StudentLayoutProps {
  user: User;
  isRainy: boolean;
  onToggleRain: () => void;
  onUserUpdate: (updatedUser: User) => void;
  onLogout: () => void;
}

export function StudentLayout({
  user,
  isRainy,
  onToggleRain,
  onUserUpdate,
  onLogout,
}: StudentLayoutProps) {
  const [activeTab, setActiveTab] = useState<StudentTab>('home');
  const [activeDirection, setActiveDirection] =
    useState<RideDirection>('toCampus');
  const [rsvpBundle, setRsvpBundle] = useState<UserRsvpBundle>(() =>
    getRsvpState(user)
  );
  const [isCustomRideOpen, setIsCustomRideOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void fetchRsvpState(user.id, isRainy)
      .then((bundle) => {
        if (active) setRsvpBundle(bundle);
      })
      .catch((error: unknown) => {
        if (active) {
          setToastMessage(
            error instanceof Error ? error.message : 'Unable to load shuttle passes.'
          );
        }
      });
    return () => {
      active = false;
    };
  }, [user.id, isRainy]);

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

  async function handleConfirmRsvp(direction: RideDirection) {
    const updated = await confirmRsvp(user, direction, isRainy);
    setRsvpBundle(updated);
    setActiveDirection(direction);
    setActiveTab('pass');
  }

  async function handleSkipRsvp(direction: RideDirection) {
    const updated = await skipRsvp(user, direction);
    setRsvpBundle(updated);
    setToastMessage("Skipped tomorrow's shuttle. You can re-confirm anytime.");
  }

  async function handleReleaseSeat(direction: RideDirection) {
    const updated = await releaseSeat(user, direction);
    setRsvpBundle(updated);
    setToastMessage(
      'Seat released. No score penalty — reassigned to standby.'
    );
  }

  async function handleCustomOrRescheduleSeat(
    direction: RideDirection,
    newTime12h: string
  ) {
    const updated = await bookCustomOrReschedulePass(
      user,
      direction,
      newTime12h,
      isRainy
    );
    setRsvpBundle(updated);
    setActiveDirection(direction);
  }

  const handleRefreshPass = useCallback(async () => {
    try {
      const latest = await fetchRsvpState(user.id, isRainy);
      setRsvpBundle(latest);
    } catch {
      // Ignore transient poll errors
    }
  }, [user.id, isRainy]);

  function handleCheckInSync(updatedUser: User, updatedRsvp: UserRsvpBundle) {
    onUserUpdate(updatedUser);
    setRsvpBundle(updatedRsvp);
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
      <header className="shrink-0 px-5 pt-4 pb-2.5 flex items-center justify-between gap-2">
        <div className="min-w-0 flex items-center gap-2">
          <h1 className="text-base font-semibold tracking-tight text-slate-900 truncate">
            Hi, {user.name}
          </h1>
          {typeof user.reliabilityScore === 'number' && (
            <span className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white border border-slate-200/80 text-[11px] font-medium text-slate-700">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
              <span className="tabular-nums">{user.reliabilityScore}</span>
            </span>
          )}
        </div>

        <div className="shrink-0 flex items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleRain}
            title="Toggle weather scenario for AI prediction"
            className={`h-9 px-2.5 rounded-xl border text-[11px] font-medium inline-flex items-center gap-1 transition cursor-pointer ${
              isRainy
                ? 'bg-sky-50 border-sky-200 text-sky-800 hover:bg-sky-100/70'
                : 'bg-white border-slate-200/80 text-slate-600 hover:text-slate-900 hover:border-slate-300'
            }`}
          >
            <span>{isRainy ? '🌧️ Heavy Rain' : '☀️ Clear'}</span>
          </button>

          <button
            type="button"
            onClick={onLogout}
            aria-label="Logout"
            title="Logout"
            className="shrink-0 w-9 h-9 rounded-xl bg-white border border-slate-200/80 flex items-center justify-center text-slate-500 hover:text-slate-900 hover:border-slate-300 transition cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Content Area (Strictly Zero Scroll) */}
      <main className="flex-1 min-h-0 overflow-y-auto flex flex-col">
        {activeTab === 'home' && (
          <HomePage
            user={user}
            toCampusRsvp={rsvpBundle.toCampus}
            onGoToRsvp={() => setActiveTab('rsvp')}
            onGoToPass={() => {
              setActiveDirection('toCampus');
              setActiveTab('pass');
            }}
            onOpenCustomRide={() => setIsCustomRideOpen(true)}
          />
        )}

        {activeTab === 'rsvp' && (
          <RsvpPage
            user={user}
            direction={activeDirection}
            onDirectionChange={setActiveDirection}
            rsvpState={rsvpBundle[activeDirection]}
            onConfirm={handleConfirmRsvp}
            onSkip={handleSkipRsvp}
            onReleaseSeat={handleReleaseSeat}
            onGoToPass={() => setActiveTab('pass')}
            onOpenCustomRide={() => setIsCustomRideOpen(true)}
          />
        )}

        {activeTab === 'pass' && (
          <PassPage
            user={user}
            direction={activeDirection}
            onDirectionChange={setActiveDirection}
            passState={rsvpBundle[activeDirection]}
            onRefreshPass={handleRefreshPass}
            onGoToRsvp={() => setActiveTab('rsvp')}
            onGoToCarpool={() => setActiveTab('carpool')}
            onReleaseSeat={handleReleaseSeat}
            onRescheduleSeat={handleCustomOrRescheduleSeat}
            onToast={setToastMessage}
          />
        )}

        {activeTab === 'carpool' && (
          <CarpoolPage
            userId={user.id}
            isRainy={isRainy}
            onAutoReleasedSeat={(slot) => {
              setToastMessage(
                `Original ${slot} bus seat auto-released to Standby #1 (0 penalty)`
              );
              void fetchRsvpState(user.id, isRainy).then(setRsvpBundle);
            }}
            onToast={setToastMessage}
          />
        )}

        {activeTab === 'checkin' && (
          <CheckInPage
            user={user}
            direction={activeDirection}
            activePass={rsvpBundle[activeDirection]}
            onSyncState={handleCheckInSync}
            onGoToRsvp={() => setActiveTab('rsvp')}
            onToast={setToastMessage}
          />
        )}
      </main>

      {/* Pinned 4-Tab Bottom Navigation */}
      <BottomNav activeTab={activeTab} onSelectTab={setActiveTab} />

      {/* Centered Custom Ride Modal */}
      {isCustomRideOpen && (
        <CustomRideModal
          userId={user.id}
          activePassSlots={{
            to_campus:
              rsvpBundle.toCampus.status === 'confirmed'
                ? rsvpBundle.toCampus.assignedSlot
                : null,
            return_home:
              rsvpBundle.returnHome.status === 'confirmed'
                ? rsvpBundle.returnHome.assignedSlot
                : null,
          }}
          onReplacePass={handleCustomOrRescheduleSeat}
          onClose={() => setIsCustomRideOpen(false)}
          onSuccess={handleCustomRideSuccess}
        />
      )}
    </div>
  );
}

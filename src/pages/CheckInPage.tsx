import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BusFront,
  CheckCircle2,
  CreditCard,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import {
  fetchRsvpState,
  getTomorrowSchedule,
  getCheckInState,
  simulateCardTap,
  simulateNoShow,
  type CheckInSimState,
  type DirectionRsvpState,
  type RideDirection,
  type User,
  type UserRsvpBundle,
} from '../services/api';

interface CheckInPageProps {
  user: User;
  direction: RideDirection;
  activePass: DirectionRsvpState;
  onSyncState: (updatedUser: User, updatedRsvp: UserRsvpBundle) => void;
  onGoToRsvp: () => void;
  onToast: (message: string) => void;
}

export function CheckInPage({
  user,
  direction,
  activePass,
  onSyncState,
  onGoToRsvp,
  onToast,
}: CheckInPageProps) {
  const [simState, setSimState] = useState<CheckInSimState>({
    shuttleCode: 'Shuttle',
    seatsFilled: 0,
    seatsTotal: 40,
    standbyReleased: 0,
    studentStatus: 'reserved',
  });
  const [isBusy, setIsBusy] = useState(false);
  const slot = activePass.assignedSlot || getTomorrowSchedule(user).earliestClass;

  useEffect(() => {
    let active = true;
    void getCheckInState(user.id, direction, slot)
      .then((state) => {
        if (active) setSimState(state);
      })
      .catch((error: unknown) => {
        if (active) {
          onToast(error instanceof Error ? error.message : 'Unable to load shuttle status.');
        }
      });
    return () => {
      active = false;
    };
  }, [user.id, direction, slot, activePass.status, activePass.boardingStatus, onToast]);

  const hasActivePass = activePass.status === 'confirmed';
  const boardingStatus = hasActivePass ? activePass.boardingStatus : 'reserved';
  const isBoarded = hasActivePass && boardingStatus === 'boarded';
  const isNoShow = hasActivePass && boardingStatus === 'no_show';

  async function handleCardTap() {
    if (isBusy || !hasActivePass) return;
    setIsBusy(true);
    try {
      const { checkIn, updatedUser, updatedRsvp } = await simulateCardTap(
        user,
        direction
      );
      setSimState(checkIn);
      onSyncState(updatedUser, updatedRsvp);
      onToast('Verified ✓ · Boarding confirmed (+1 Reliability Score)');
    } catch (error) {
      onToast(error instanceof Error ? error.message : 'Unable to confirm boarding.');
    } finally {
      setIsBusy(false);
    }
  }

  async function handleNoShow() {
    if (isBusy || !hasActivePass) return;
    setIsBusy(true);
    try {
      const { checkIn, updatedUser, updatedRsvp, warningMsg } = await simulateNoShow(
        user,
        direction
      );
      setSimState(checkIn);
      onSyncState(updatedUser, updatedRsvp);
      onToast(warningMsg ?? 'No-Show recorded · Reliability Score -10');
    } catch (error) {
      onToast(error instanceof Error ? error.message : 'Unable to record no-show.');
    } finally {
      setIsBusy(false);
    }
  }

  async function handleRefresh() {
    if (isBusy) return;
    setIsBusy(true);
    try {
      const [latestCheckIn, latestRsvp] = await Promise.all([
        getCheckInState(user.id, direction, slot),
        fetchRsvpState(user.id),
      ]);
      setSimState(latestCheckIn);
      onSyncState(user, latestRsvp);
      onToast('Live shuttle status refreshed');
    } catch (error) {
      onToast(error instanceof Error ? error.message : 'Unable to refresh shuttle status.');
    } finally {
      setIsBusy(false);
    }
  }

  const fillPercent = Math.min(
    100,
    Math.round((simState.seatsFilled / simState.seatsTotal) * 100)
  );

  return (
    <div className="flex-1 flex flex-col justify-between px-5 py-3">
      {/* Top: Live Bus Capacity Card */}
      <section className="bg-white rounded-2xl border border-slate-200/80 p-4 space-y-3.5 shrink-0">
        {/* Card Header Row */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-slate-900 text-white flex items-center justify-center shrink-0">
              <BusFront className="w-4 h-4" strokeWidth={1.85} />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-slate-900 truncate tabular-nums">
                {hasActivePass
                  ? `${simState.shuttleCode} · ${activePass.assignedSlot}`
                  : 'No Active Shuttle Booking'}
              </p>
              <span
                className={`inline-flex items-center gap-1.5 text-[11px] font-medium ${
                  hasActivePass ? 'text-emerald-700' : 'text-slate-400'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    hasActivePass ? 'bg-emerald-500' : 'bg-slate-300'
                  }`}
                />
                {hasActivePass ? 'Boarding Now' : 'Waiting for RSVP'}
              </span>
            </div>
          </div>

          <button
            type="button"
            disabled={isBusy}
            onClick={() => void handleRefresh()}
            className="shrink-0 inline-flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-slate-100 text-[10px] font-medium text-slate-500 hover:text-slate-800 disabled:opacity-50 transition cursor-pointer"
          >
            <RotateCcw className={`w-3 h-3 ${isBusy ? 'animate-spin' : ''}`} />
            <span>{isBusy ? 'Refreshing...' : 'Refresh status'}</span>
          </button>
        </div>

        {/* Seat Progress Bar */}
        <div className="space-y-1.5">
          <div className="flex items-baseline justify-between">
            <span className="text-xs font-semibold text-slate-900 tabular-nums">
              {simState.seatsFilled} / {simState.seatsTotal} Seats Filled
            </span>
            <span className="text-[11px] text-slate-400">
              Standby seats released: {simState.standbyReleased}
            </span>
          </div>
          <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
            <div
              className="h-full rounded-full bg-slate-900 transition-all duration-300"
              style={{ width: `${fillPercent}%` }}
            />
          </div>
        </div>

        {/* Student Boarding Status Row */}
        <div className="pt-1 border-t border-slate-100 flex items-center justify-between">
          <span className="text-xs text-slate-500">Your Boarding Status</span>
          {!hasActivePass ? (
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-slate-100 border border-slate-200/80 text-[11px] font-semibold text-slate-400">
              No Booking
            </span>
          ) : isBoarded ? (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200/80 text-[11px] font-semibold text-emerald-700">
              <CheckCircle2 className="w-3 h-3" />
              Boarded ✓
            </span>
          ) : isNoShow ? (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-50 border border-rose-200/80 text-[11px] font-semibold text-rose-700">
              <XCircle className="w-3 h-3" />
              No-Show &times;
            </span>
          ) : (
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-slate-100 border border-slate-200/80 text-[11px] font-semibold text-slate-600">
              Reserved
            </span>
          )}
        </div>
      </section>

      {/* Middle: Primary Action Card */}
      <section className="my-auto bg-white rounded-2xl border border-slate-200/80 p-5 space-y-3.5 text-center">
        {!hasActivePass ? (
          <>
            <div className="space-y-1">
              <p className="text-xs font-medium uppercase tracking-wider text-slate-400">
                Check-In Locked
              </p>
              <p className="text-sm font-semibold text-slate-900">
                Book a shuttle seat before boarding
              </p>
              <p className="text-xs text-slate-400">
                Confirm your daily RSVP or Custom Ride to activate NFC check-in.
              </p>
            </div>
            <button
              type="button"
              onClick={onGoToRsvp}
              className="w-full h-11 rounded-xl bg-slate-900 hover:bg-slate-800 active:scale-[0.99] text-white text-sm font-medium flex items-center justify-center gap-2 transition cursor-pointer"
            >
              <span>Go to RSVP</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </>
        ) : (
          <>
            {isBoarded ? (
              <div className="rounded-xl bg-emerald-50 border border-emerald-200/80 px-4 py-4 flex flex-col items-center gap-1.5">
                <CheckCircle2
                  className="w-7 h-7 text-emerald-600"
                  strokeWidth={1.9}
                />
                <p className="text-sm font-semibold text-emerald-900">
                  Verified ✓ &middot; Seat Confirmed
                </p>
                <p className="text-[11px] text-emerald-700">
                  NFC tap logged &middot; Reliability Score updated to{' '}
                  <span className="font-semibold tabular-nums">
                    {user.reliabilityScore ?? 98}
                  </span>
                </p>
              </div>
            ) : (
              <div className="space-y-1">
                <p className="text-xs font-medium uppercase tracking-wider text-slate-400">
                  NFC Boarding Gate
                </p>
                <p className="text-sm font-semibold text-slate-900">
                  Tap Student Card on Shuttle Reader
                </p>
              </div>
            )}

            <button
              type="button"
              disabled={isBusy || !hasActivePass}
              onClick={() => void handleCardTap()}
              className="w-full h-12 rounded-xl bg-slate-900 hover:bg-slate-800 active:scale-[0.99] disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-medium flex items-center justify-center gap-2 transition cursor-pointer"
            >
              <CreditCard className="w-4 h-4" strokeWidth={1.9} />
              <span>Simulate Student Card Tap</span>
            </button>

            {isNoShow && (
              <div
                role="alert"
                className="rounded-xl bg-rose-50 border border-rose-200/80 px-3.5 py-2.5 flex items-start gap-2 text-left"
              >
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <p className="text-[11px] leading-relaxed text-rose-800">
                  Score -10. 3 no-shows will downgrade priority to Standby.
                </p>
              </div>
            )}
          </>
        )}
      </section>

      {/* Bottom: Accountability Demo Button */}
      <section className="pt-2 shrink-0">
        <button
          type="button"
          disabled={isBusy || !hasActivePass}
          onClick={() => void handleNoShow()}
          className="w-full h-11 rounded-xl bg-white hover:bg-rose-50 active:scale-[0.99] disabled:opacity-45 disabled:cursor-not-allowed border border-rose-200 text-rose-600 text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer"
        >
          <AlertTriangle className="w-3.5 h-3.5" />
          <span>Simulate No-Show</span>
        </button>
      </section>
    </div>
  );
}

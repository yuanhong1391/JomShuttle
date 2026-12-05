import { useState } from 'react';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Loader2,
  Sparkles,
} from 'lucide-react';
import {
  getTomorrowSchedule,
  type DirectionRsvpState,
  type RideDirection,
  type User,
} from '../services/api';

interface RsvpPageProps {
  user: User;
  direction: RideDirection;
  onDirectionChange: (direction: RideDirection) => void;
  rsvpState: DirectionRsvpState;
  onConfirm: (direction: RideDirection) => Promise<void>;
  onSkip: (direction: RideDirection) => Promise<void>;
  onReleaseSeat: (direction: RideDirection) => Promise<void>;
  onGoToPass: () => void;
  onOpenCustomRide: () => void;
}

export function RsvpPage({
  user,
  direction,
  onDirectionChange,
  rsvpState,
  onConfirm,
  onSkip,
  onReleaseSeat,
  onGoToPass,
  onOpenCustomRide,
}: RsvpPageProps) {
  const [isCalculating, setIsCalculating] = useState(false);
  const [isSkipping, setIsSkipping] = useState(false);

  const isPendingSync =
    user.portalSyncStatus === 'pending' || (user.schedule?.length ?? 0) === 0;
  const tomorrow = getTomorrowSchedule(user);
  const isToCampus = direction === 'toCampus';
  const classTime = isToCampus ? tomorrow.earliestClass : tomorrow.latestClass;
  const isConfirmed = rsvpState.status === 'confirmed';
  const isSkipped = rsvpState.status === 'skipped';

  async function handleConfirmClick() {
    setIsCalculating(true);
    try {
      await onConfirm(direction);
    } finally {
      setIsCalculating(false);
    }
  }

  async function handleSkipClick() {
    setIsSkipping(true);
    try {
      await onSkip(direction);
    } finally {
      setIsSkipping(false);
    }
  }

  async function handleReleaseClick() {
    setIsSkipping(true);
    try {
      await onReleaseSeat(direction);
    } finally {
      setIsSkipping(false);
    }
  }

  const busy = isCalculating || isSkipping;

  return (
    <div className="flex-1 flex flex-col justify-between px-5 py-3">
      {/* Top Bar: Title + Direction Segmented Toggle */}
      <div className="space-y-3 shrink-0">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold tracking-tight text-slate-900">
            Daily RSVP
          </h2>
          {isConfirmed && (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200/80 text-[11px] font-medium text-emerald-700">
              <Check className="w-3 h-3" />
              Confirmed
            </span>
          )}
          {isSkipped && (
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-slate-100 border border-slate-200/80 text-[11px] font-medium text-slate-500">
              Skipped
            </span>
          )}
        </div>

        <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-200/70">
          <button
            type="button"
            disabled={busy}
            onClick={() => onDirectionChange('toCampus')}
            className={`h-9 rounded-lg text-xs font-medium transition cursor-pointer ${
              isToCampus
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            To Campus
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => onDirectionChange('returnHome')}
            className={`h-9 rounded-lg text-xs font-medium transition cursor-pointer ${
              !isToCampus
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            Return Home
          </button>
        </div>
      </div>

      {/* Center Content: Confirmed Summary OR Pending Sync OR Prompt Card */}
      {isConfirmed ? (
        <>
          <section className="my-auto bg-white rounded-2xl border border-slate-200/80 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="w-10 h-10 rounded-2xl bg-emerald-50 border border-emerald-200/80 text-emerald-600 flex items-center justify-center">
                <CheckCircle2 className="w-5 h-5" strokeWidth={1.9} />
              </div>
              <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                {tomorrow.day}
              </span>
            </div>

            <div>
              <h3 className="text-lg font-semibold tracking-tight text-slate-900">
                {rsvpState.bookingType === 'custom'
                  ? "Tomorrow's shuttle is confirmed (Custom Ride)"
                  : isToCampus
                    ? "Tomorrow's morning shuttle is confirmed"
                    : "Tomorrow's return shuttle is confirmed"}
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                {rsvpState.bookingType === 'custom'
                  ? 'Your custom shuttle slot is locked in and ready to board.'
                  : `Your seat is locked in based on your synced ${classTime} class.`}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2.5 bg-slate-50 border border-slate-200/70 rounded-xl p-3.5">
              <div>
                <p className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
                  Assigned Shuttle
                </p>
                <p className="text-base font-semibold text-slate-900 tabular-nums mt-0.5">
                  {rsvpState.assignedSlot}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
                  Seat Status
                </p>
                <p
                  className={`text-sm font-semibold mt-0.5 ${
                    rsvpState.boardingStatus === 'boarded'
                      ? 'text-emerald-700'
                      : rsvpState.seatStatus === 'full_standby'
                        ? 'text-amber-700'
                        : rsvpState.bookingType === 'custom'
                          ? 'text-sky-700'
                          : 'text-emerald-700'
                  }`}
                >
                  {rsvpState.boardingStatus === 'boarded'
                    ? 'Boarded ✓'
                    : rsvpState.seatStatus === 'full_standby'
                      ? 'Full · Standby'
                      : rsvpState.bookingType === 'custom'
                        ? 'Custom · Standard'
                        : 'Priority Seat'}
                </p>
              </div>
            </div>
          </section>

          <section className="space-y-2.5 pt-3 shrink-0">
            <button
              type="button"
              onClick={onGoToPass}
              className="w-full h-12 rounded-xl bg-slate-900 hover:bg-slate-800 active:scale-[0.99] text-white text-sm font-medium flex items-center justify-center gap-2 transition cursor-pointer"
            >
              <span>View Boarding Pass</span>
              <ArrowRight className="w-4 h-4" />
            </button>

            <button
              type="button"
              disabled={busy || rsvpState.boardingStatus === 'boarded'}
              onClick={() => void handleReleaseClick()}
              className="w-full h-11 rounded-xl bg-white hover:bg-slate-50 active:scale-[0.99] disabled:opacity-50 disabled:cursor-not-allowed border border-slate-200/90 text-slate-600 text-xs font-medium transition cursor-pointer"
            >
              {rsvpState.boardingStatus === 'boarded'
                ? 'Already Boarded'
                : 'Cancel / Release Seat'}
            </button>
          </section>
        </>
      ) : isPendingSync ? (
        <>
          <section className="my-auto bg-white rounded-2xl border border-slate-200/80 p-5 space-y-3 text-center">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200/80 text-[11px] font-semibold text-amber-800">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
              Pending Sync
            </span>
            <p className="text-sm font-semibold text-slate-900">
              Daily RSVP activates after timetable sync
            </p>
            <p className="text-xs leading-relaxed text-slate-500">
              While waiting for University Portal sync, you can book a Standard
              Seat anytime using Custom Ride.
            </p>
          </section>

          <section className="pt-3 shrink-0">
            <button
              type="button"
              onClick={onOpenCustomRide}
              className="w-full h-12 rounded-xl bg-slate-900 hover:bg-slate-800 active:scale-[0.99] text-white text-sm font-medium transition cursor-pointer"
            >
              Book via Custom Ride
            </button>
          </section>
        </>
      ) : (
        <>
          <section className="my-auto bg-white rounded-2xl border border-slate-200/80 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-slate-100 text-[11px] font-medium text-slate-600">
                {isSkipped ? 'Skipped · Re-confirm anytime' : "Tomorrow's Synced Class"}
              </span>
              <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                {tomorrow.day}
              </span>
            </div>

            <p className="text-xl font-medium leading-snug tracking-tight text-slate-900">
              {isToCampus ? (
                <>
                  Your earliest class tomorrow is at{' '}
                  <span className="font-semibold tabular-nums">{classTime}</span>
                  . Do you need a shuttle?
                </>
              ) : (
                <>
                  Your latest class tomorrow ends at{' '}
                  <span className="font-semibold tabular-nums">{classTime}</span>
                  . Do you need a return shuttle?
                </>
              )}
            </p>

            {/* Compact AI Forecast Callout (Live from Random Forest predictions.json) */}
            <div className="bg-slate-50 border border-slate-200/70 rounded-xl p-3 flex items-start gap-2.5">
              <Sparkles
                className="w-4 h-4 text-slate-700 shrink-0 mt-0.5"
                strokeWidth={1.85}
              />
              <div className="space-y-0.5 min-w-0">
                <p className="text-xs font-medium text-slate-800 tabular-nums">
                  Recommended Slot: {rsvpState.assignedSlot} (Est. board{' '}
                  {rsvpState.predictedBoardingTime})
                </p>
                <p className="text-[11px] leading-relaxed text-slate-500">
                  {rsvpState.aiReason}
                </p>
              </div>
            </div>
          </section>

          {/* Bottom Decision Buttons (Side-by-side) */}
          <section className="grid grid-cols-2 gap-2.5 pt-3 shrink-0">
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleSkipClick()}
              className="h-12 rounded-xl bg-slate-200/75 hover:bg-slate-200 active:scale-[0.99] disabled:opacity-60 text-slate-700 text-sm font-medium transition cursor-pointer"
            >
              No, Skip
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={() => void handleConfirmClick()}
              className="h-12 rounded-xl bg-slate-900 hover:bg-slate-800 active:scale-[0.99] disabled:opacity-80 text-white text-sm font-medium flex items-center justify-center gap-2 transition cursor-pointer"
            >
              {isCalculating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                  <span className="text-xs">AI Calculating Slot...</span>
                </>
              ) : (
                <span>Yes, Need Bus</span>
              )}
            </button>
          </section>
        </>
      )}
    </div>
  );
}

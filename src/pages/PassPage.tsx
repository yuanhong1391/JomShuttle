import { useState } from 'react';
import { ArrowRight, CreditCard, QrCode, Ticket } from 'lucide-react';
import type {
  DirectionRsvpState,
  RideDirection,
  User,
} from '../services/api';
import { BackupQrModal } from '../components/BackupQrModal';
import { CustomRideModal } from '../components/CustomRideModal';
import { CarpoolPage } from './CarpoolPage';

interface PassPageProps {
  user: User;
  direction: RideDirection;
  onDirectionChange: (direction: RideDirection) => void;
  passState: DirectionRsvpState;
  onGoToRsvp: () => void;
  onReleaseSeat: (direction: RideDirection) => Promise<void>;
  onRescheduleSeat: (
    direction: RideDirection,
    newTime12h: string
  ) => Promise<void>;
  onToggleDemoFull: (direction: RideDirection) => void;
  onToast: (message: string) => void;
}

export function PassPage({
  user,
  direction,
  onDirectionChange,
  passState,
  onGoToRsvp,
  onReleaseSeat,
  onRescheduleSeat,
  onToggleDemoFull,
  onToast,
}: PassPageProps) {
  const [isQrOpen, setIsQrOpen] = useState(false);
  const [isRescheduleOpen, setIsRescheduleOpen] = useState(false);
  const [showCarpool, setShowCarpool] = useState(false);
  const [isReleasing, setIsReleasing] = useState(false);

  const isToCampus = direction === 'toCampus';
  const isConfirmed = passState.status === 'confirmed';
  const isPriority = passState.seatStatus === 'priority';
  const isBoarded = passState.boardingStatus === 'boarded';
  const isCustomBooking = passState.bookingType === 'custom';
  const isPendingSync =
    user.portalSyncStatus === 'pending' || (user.schedule?.length ?? 0) === 0;

  async function handleReleaseClick() {
    setIsReleasing(true);
    try {
      await onReleaseSeat(direction);
    } finally {
      setIsReleasing(false);
    }
  }

  if (showCarpool) {
    return (
      <CarpoolPage
        userId={user.id}
        direction={direction}
        onBack={() => setShowCarpool(false)}
        onToast={onToast}
      />
    );
  }

  return (
    <div className="flex-1 overflow-hidden flex flex-col justify-between px-5 py-3">
      {/* Top Bar: Title + Direction Toggle */}
      <div className="space-y-3 shrink-0">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold tracking-tight text-slate-900">
            My Boarding Pass
          </h2>
        </div>

        <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-200/70">
          <button
            type="button"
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

      {/* Center Content: Empty State OR Apple Wallet Boarding Pass */}
      {!isConfirmed ? (
        <>
          <section className="my-auto bg-white rounded-2xl border border-slate-200/80 p-6 text-center">
            <div className="w-11 h-11 rounded-2xl bg-slate-100 text-slate-500 flex items-center justify-center mx-auto mb-3.5">
              <Ticket className="w-5 h-5" strokeWidth={1.85} />
            </div>
            <p className="text-sm font-semibold text-slate-900">
              No active shuttle pass for this direction
            </p>
            <p className="text-xs text-slate-400 mt-1">
              Confirm your daily RSVP to generate your allocated boarding pass.
            </p>
            <button
              type="button"
              onClick={onGoToRsvp}
              className="mt-5 w-full h-11 rounded-xl bg-slate-900 hover:bg-slate-800 active:scale-[0.99] text-white text-sm font-medium flex items-center justify-center gap-2 transition cursor-pointer"
            >
              <span>Go to RSVP</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </section>
          <div className="h-2 shrink-0" aria-hidden="true" />
        </>
      ) : (
        <>
          {/* Apple Wallet Style Boarding Pass Card */}
          <section className="my-auto bg-white rounded-2xl border border-slate-200/80 overflow-hidden">
            {/* Upper Pass Section */}
            <div className="p-5 pb-4">
              {/* Card Header Row */}
              <div className="flex items-center justify-between gap-2 mb-4">
                {isBoarded ? (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200/80 text-[11px] font-semibold text-emerald-700">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                    Boarded &check;
                  </span>
                ) : !isPriority ? (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200/80 text-[11px] font-semibold text-amber-800">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                    Full &middot; Standby
                  </span>
                ) : isCustomBooking ? (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-sky-50 border border-sky-200/80 text-[11px] font-semibold text-sky-800">
                    <span className="w-1.5 h-1.5 rounded-full bg-sky-500" />
                    {isPendingSync ? 'Standard Seat' : 'Custom · Standard'}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200/80 text-[11px] font-semibold text-emerald-700">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                    Priority Seat
                  </span>
                )}

                {!isBoarded && (
                  <button
                    type="button"
                    onClick={() => onToggleDemoFull(direction)}
                    className="text-[10px] font-medium text-slate-400 hover:text-slate-700 underline underline-offset-2 transition cursor-pointer"
                  >
                    {isPriority ? 'Demo: Simulate Full' : 'Reset Priority'}
                  </button>
                )}
              </div>

              {/* Hero Time Display */}
              <div>
                <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                  Assigned Shuttle
                </p>
                <p className="text-4xl font-semibold tracking-tight text-slate-900 mt-1 tabular-nums">
                  {passState.assignedSlot}
                </p>

                <div className="mt-3 inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-200/70">
                  <span className="text-[11px] text-slate-500">
                    Predicted Boarding
                  </span>
                  <span className="text-xs font-semibold text-slate-900 tabular-nums">
                    {passState.predictedBoardingTime}
                  </span>
                </div>

                <p className="text-[11px] text-slate-400 mt-3 leading-relaxed">
                  {passState.aiReason}
                </p>
              </div>
            </div>

            {/* Dashed Ticket Divider with Classic Side Notches */}
            <div className="relative flex items-center">
              <span
                aria-hidden="true"
                className="w-3 h-6 rounded-r-full bg-slate-50 border-y border-r border-slate-200/80 -ml-px shrink-0"
              />
              <div className="flex-1 border-t border-dashed border-slate-200" />
              <span
                aria-hidden="true"
                className="w-3 h-6 rounded-l-full bg-slate-50 border-y border-l border-slate-200/80 -mr-px shrink-0"
              />
            </div>

            {/* Boarding Verification Row */}
            <div className="p-5 pt-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center shrink-0">
                  <CreditCard className="w-4 h-4" strokeWidth={1.85} />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-900 leading-tight">
                    Tap Student Card to Board
                  </p>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    0.5s fast tap
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsQrOpen(true)}
                className="shrink-0 h-9 px-3 rounded-xl bg-white hover:bg-slate-50 border border-slate-200/90 text-[11px] font-medium text-slate-700 inline-flex items-center gap-1.5 transition cursor-pointer"
              >
                <QrCode className="w-3.5 h-3.5 text-slate-600" />
                <span>Show Backup QR</span>
              </button>
            </div>
          </section>

          {/* Bottom Action Area */}
          <section className="pt-3 shrink-0">
            {isPriority || isBoarded ? (
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={isBoarded}
                  onClick={() => setIsRescheduleOpen(true)}
                  className="h-11 rounded-xl bg-white hover:bg-slate-50 active:scale-[0.99] disabled:opacity-45 disabled:cursor-not-allowed border border-slate-200/90 text-slate-800 text-xs font-medium transition cursor-pointer"
                >
                  Reschedule
                </button>
                <button
                  type="button"
                  disabled={isReleasing || isBoarded}
                  onClick={() => void handleReleaseClick()}
                  className="h-11 rounded-xl bg-white hover:bg-slate-50 active:scale-[0.99] disabled:opacity-45 disabled:cursor-not-allowed border border-slate-200/90 text-slate-700 text-xs font-medium transition cursor-pointer"
                >
                  {isReleasing ? 'Releasing...' : 'Release Seat'}
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setShowCarpool(true)}
                className="w-full h-12 rounded-xl bg-amber-500 hover:bg-amber-600 active:scale-[0.99] text-white text-sm font-medium flex items-center justify-center gap-2 transition cursor-pointer"
              >
                <span>Shuttle Full? View Carpool</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
          </section>
        </>
      )}

      {/* Backup QR Modal */}
      {isQrOpen && (
        <BackupQrModal
          studentName={user.name}
          studentId={user.id}
          assignedSlot={passState.assignedSlot}
          onClose={() => setIsQrOpen(false)}
        />
      )}

      {/* Reschedule Shuttle Modal */}
      {isRescheduleOpen && (
        <CustomRideModal
          userId={user.id}
          title="Reschedule Shuttle"
          initialDirection={isToCampus ? 'to_campus' : 'return_home'}
          onClose={() => setIsRescheduleOpen(false)}
          onReschedule={(formattedTime) =>
            onRescheduleSeat(direction, formattedTime)
          }
          onSuccess={(message) => {
            setIsRescheduleOpen(false);
            onToast(message);
          }}
        />
      )}
    </div>
  );
}

import { useEffect, useState, type FormEvent } from 'react';
import { AlertCircle, AlertTriangle, X } from 'lucide-react';
import {
  fetchShuttleSlots,
  submitCustomRideRequest,
  type CustomRideDirection,
  type RideDirection,
  type ShuttleSlotOption,
} from '../services/api';

interface CustomRideModalProps {
  userId: string;
  title?: string;
  initialDirection?: CustomRideDirection;
  activePassSlots?: {
    to_campus?: string | null;
    return_home?: string | null;
  };
  onClose: () => void;
  onSuccess: (message: string) => void;
  onReschedule?: (formattedTime: string) => Promise<void>;
  onReplacePass?: (
    direction: RideDirection,
    formattedTime: string
  ) => Promise<void>;
}

const FALLBACK_SLOTS: Record<CustomRideDirection, ShuttleSlotOption[]> = {
  to_campus: [
    { slotTime: '07:00 AM', booked: 0, capacity: 40, seatsLeft: 40, isFull: false },
    { slotTime: '07:20 AM', booked: 40, capacity: 40, seatsLeft: 0, isFull: true },
    { slotTime: '07:40 AM', booked: 38, capacity: 40, seatsLeft: 2, isFull: false },
    { slotTime: '08:00 AM', booked: 36, capacity: 40, seatsLeft: 4, isFull: false },
    { slotTime: '08:20 AM', booked: 0, capacity: 40, seatsLeft: 40, isFull: false },
    { slotTime: '08:40 AM', booked: 0, capacity: 40, seatsLeft: 40, isFull: false },
    { slotTime: '09:00 AM', booked: 0, capacity: 40, seatsLeft: 40, isFull: false },
    { slotTime: '09:20 AM', booked: 0, capacity: 40, seatsLeft: 40, isFull: false },
    { slotTime: '09:40 AM', booked: 0, capacity: 40, seatsLeft: 40, isFull: false },
    { slotTime: '10:00 AM', booked: 0, capacity: 40, seatsLeft: 40, isFull: false },
    { slotTime: '10:20 AM', booked: 0, capacity: 40, seatsLeft: 40, isFull: false },
    { slotTime: '10:40 AM', booked: 0, capacity: 40, seatsLeft: 40, isFull: false },
  ],
  return_home: [
    { slotTime: '03:00 PM', booked: 0, capacity: 40, seatsLeft: 40, isFull: false },
    { slotTime: '03:20 PM', booked: 0, capacity: 40, seatsLeft: 40, isFull: false },
    { slotTime: '03:40 PM', booked: 0, capacity: 40, seatsLeft: 40, isFull: false },
    { slotTime: '04:00 PM', booked: 0, capacity: 40, seatsLeft: 40, isFull: false },
    { slotTime: '04:20 PM', booked: 0, capacity: 40, seatsLeft: 40, isFull: false },
    { slotTime: '04:40 PM', booked: 0, capacity: 40, seatsLeft: 40, isFull: false },
    { slotTime: '05:00 PM', booked: 0, capacity: 40, seatsLeft: 40, isFull: false },
    { slotTime: '05:20 PM', booked: 0, capacity: 40, seatsLeft: 40, isFull: false },
    { slotTime: '05:40 PM', booked: 0, capacity: 40, seatsLeft: 40, isFull: false },
    { slotTime: '06:00 PM', booked: 0, capacity: 40, seatsLeft: 40, isFull: false },
    { slotTime: '06:20 PM', booked: 0, capacity: 40, seatsLeft: 40, isFull: false },
    { slotTime: '06:40 PM', booked: 0, capacity: 40, seatsLeft: 40, isFull: false },
  ],
};

export function CustomRideModal({
  userId,
  title = 'Custom Ride',
  initialDirection = 'to_campus',
  activePassSlots,
  onClose,
  onSuccess,
  onReschedule,
  onReplacePass,
}: CustomRideModalProps) {
  const [direction, setDirection] =
    useState<CustomRideDirection>(initialDirection);
  const [slots, setSlots] = useState<ShuttleSlotOption[]>(
    () => FALLBACK_SLOTS[initialDirection]
  );
  const [selectedSlot, setSelectedSlot] = useState<string>(() => {
    const firstAvailable = FALLBACK_SLOTS[initialDirection].find(
      (slot) => !slot.isFull
    );
    return firstAvailable?.slotTime ?? FALLBACK_SLOTS[initialDirection][0].slotTime;
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isRescheduleMode = Boolean(onReschedule);
  const existingSlot = !isRescheduleMode
    ? activePassSlots?.[direction] ?? null
    : null;
  const willReplaceActivePass = Boolean(existingSlot && onReplacePass);

  useEffect(() => {
    let cancelled = false;
    const apiDirection: RideDirection =
      direction === 'to_campus' ? 'toCampus' : 'returnHome';

    fetchShuttleSlots(apiDirection)
      .then((liveSlots) => {
        if (cancelled || liveSlots.length === 0) return;
        setSlots(liveSlots);
        setSelectedSlot((current) => {
          if (liveSlots.some((s) => s.slotTime === current)) return current;
          const firstOpen = liveSlots.find((s) => !s.isFull);
          return firstOpen?.slotTime ?? liveSlots[0].slotTime;
        });
      })
      .catch(() => {
        if (cancelled) return;
        const fallback = FALLBACK_SLOTS[direction];
        setSlots(fallback);
        setSelectedSlot((current) => {
          if (fallback.some((s) => s.slotTime === current)) return current;
          const firstOpen = fallback.find((s) => !s.isFull);
          return firstOpen?.slotTime ?? fallback[0].slotTime;
        });
      });

    return () => {
      cancelled = true;
    };
  }, [direction]);

  const activeSlotInfo = slots.find((s) => s.slotTime === selectedSlot);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!selectedSlot) return;
    setError(null);
    setIsSubmitting(true);
    try {
      const directionLabel =
        direction === 'to_campus' ? 'To Campus' : 'Return Home';
      const standbySuffix = activeSlotInfo?.isFull ? ' · Standby Queue' : '';

      if (onReschedule) {
        await onReschedule(selectedSlot);
        onSuccess(`Shuttle rescheduled to ${selectedSlot}${standbySuffix}`);
      } else if (onReplacePass) {
        const mappedDirection: RideDirection =
          direction === 'to_campus' ? 'toCampus' : 'returnHome';
        await onReplacePass(mappedDirection, selectedSlot);
        onSuccess(
          willReplaceActivePass
            ? `Shuttle pass replaced with ${selectedSlot} (${directionLabel})${standbySuffix}`
            : `Custom ride confirmed for ${selectedSlot} (${directionLabel})${standbySuffix}`
        );
      } else {
        await submitCustomRideRequest({
          userId,
          direction,
          requestedTime: selectedSlot,
        });
        onSuccess(
          `Custom ride requested for ${selectedSlot} (${directionLabel})${standbySuffix}`
        );
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to update shuttle slot. Please ensure backend is running.'
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="custom-ride-title"
      className="absolute inset-0 z-40 bg-slate-900/35 backdrop-blur-[2px] flex items-center justify-center p-5"
      onClick={onClose}
    >
      <div
        className="w-full bg-white rounded-2xl border border-slate-200/80 p-5"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between mb-4">
          <h2
            id="custom-ride-title"
            className="text-base font-semibold text-slate-900"
          >
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Direction Segmented Toggle (shown in Custom Ride mode) */}
          {!isRescheduleMode && (
            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100">
              <button
                type="button"
                onClick={() => {
                  setDirection('to_campus');
                  setError(null);
                }}
                className={`h-9 rounded-lg text-xs font-medium transition cursor-pointer ${
                  direction === 'to_campus'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                To Campus
              </button>
              <button
                type="button"
                onClick={() => {
                  setDirection('return_home');
                  setError(null);
                }}
                className={`h-9 rounded-lg text-xs font-medium transition cursor-pointer ${
                  direction === 'return_home'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                Return Home
              </button>
            </div>
          )}

          {/* Overwrite Warning Banner when an active pass exists for this direction */}
          {willReplaceActivePass && existingSlot && (
            <div
              role="alert"
              className="rounded-xl bg-amber-50 border border-amber-200/80 text-amber-900 px-3 py-2 flex items-start gap-2"
            >
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <p className="text-[11px] leading-relaxed">
                You already have a pass at{' '}
                <span className="font-semibold tabular-nums">{existingSlot}</span>.
                Submitting will replace it.
              </p>
            </div>
          )}

          {/* Live Scheduled Shuttle Slots */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <p className="text-xs font-medium text-slate-700">
                Select Shuttle Slot
              </p>
              <span className="text-[10px] text-slate-400">
                Full slots queue as Standby
              </span>
            </div>
            <div className="max-h-52 overflow-y-auto pr-0.5 grid grid-cols-2 gap-2">
              {slots.map((slot) => {
                const selected = selectedSlot === slot.slotTime;
                return (
                  <button
                    key={slot.slotTime}
                    type="button"
                    onClick={() => {
                      setSelectedSlot(slot.slotTime);
                      setError(null);
                    }}
                    className={`px-3 py-2 rounded-xl border text-left transition cursor-pointer ${
                      selected
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-slate-50/70 text-slate-800 border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <p className="text-xs font-semibold tabular-nums leading-tight">
                      {slot.slotTime}
                    </p>
                    <p
                      className={`text-[10px] mt-0.5 font-medium ${
                        selected
                          ? slot.isFull
                            ? 'text-amber-300'
                            : 'text-emerald-300'
                          : slot.isFull
                            ? 'text-amber-700'
                            : 'text-emerald-700'
                      }`}
                    >
                      {slot.isFull
                        ? 'Full · Standby'
                        : `${slot.seatsLeft} ${slot.seatsLeft === 1 ? 'seat' : 'seats'} left`}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Context Note */}
          {activeSlotInfo?.isFull ? (
            <p className="text-[11px] leading-relaxed text-amber-900 bg-amber-50 border border-amber-200/80 rounded-xl px-3 py-2">
              This shuttle is currently full ({activeSlotInfo.booked}/
              {activeSlotInfo.capacity}). You will be placed on{' '}
              <span className="font-semibold">Standby</span> and shown carpool
              alternatives.
            </p>
          ) : !willReplaceActivePass ? (
            <p className="text-[11px] leading-relaxed text-slate-500 bg-slate-50 border border-slate-200/70 rounded-xl px-3 py-2">
              {isRescheduleMode
                ? 'Your boarding pass will update immediately with the new slot.'
                : 'Standard priority — assigned after urgent class commuters.'}
            </p>
          ) : null}

          {/* Error Feedback */}
          {error && (
            <div
              role="alert"
              className="flex items-center gap-2 text-xs text-rose-600 bg-rose-50 border border-rose-200/70 rounded-xl px-3 py-2"
            >
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Footer Buttons */}
          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="h-10 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="h-10 rounded-xl bg-slate-900 hover:bg-slate-800 active:scale-[0.99] disabled:opacity-60 text-xs font-medium text-white transition cursor-pointer"
            >
              {isSubmitting
                ? 'Updating...'
                : activeSlotInfo?.isFull
                  ? 'Join Standby'
                  : isRescheduleMode
                    ? 'Confirm New Time'
                    : willReplaceActivePass
                      ? 'Confirm & Replace'
                      : 'Submit Request'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

import { useState, type FormEvent } from 'react';
import { Clock, X } from 'lucide-react';
import {
  submitCustomRideRequest,
  type CustomRideDirection,
} from '../services/api';

interface CustomRideModalProps {
  userId: string;
  onClose: () => void;
  onSuccess: (message: string) => void;
}

const PRESET_TIMES: Record<CustomRideDirection, { label: string; value: string }[]> = {
  to_campus: [
    { label: '07:00 AM', value: '07:00' },
    { label: '07:30 AM', value: '07:30' },
    { label: '08:00 AM', value: '08:00' },
    { label: '09:00 AM', value: '09:00' },
  ],
  return_home: [
    { label: '01:30 PM', value: '13:30' },
    { label: '03:30 PM', value: '15:30' },
    { label: '05:30 PM', value: '17:30' },
    { label: '07:00 PM', value: '19:00' },
  ],
};

function formatTime24To12(time24: string): string {
  const [hourStr, minuteStr] = time24.split(':');
  const hourNum = Number(hourStr);
  if (Number.isNaN(hourNum) || !minuteStr) return time24;
  const period = hourNum >= 12 ? 'PM' : 'AM';
  const hour12 = hourNum % 12 === 0 ? 12 : hourNum % 12;
  return `${String(hour12).padStart(2, '0')}:${minuteStr} ${period}`;
}

export function CustomRideModal({
  userId,
  onClose,
  onSuccess,
}: CustomRideModalProps) {
  const [direction, setDirection] = useState<CustomRideDirection>('to_campus');
  const [timeValue, setTimeValue] = useState('07:30');
  const [isSubmitting, setIsSubmitting] = useState(false);

  function handleDirectionChange(next: CustomRideDirection) {
    setDirection(next);
    setTimeValue(next === 'to_campus' ? '07:30' : '17:30');
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!timeValue) return;
    setIsSubmitting(true);
    try {
      const formattedTime = formatTime24To12(timeValue);
      await submitCustomRideRequest({
        userId,
        direction,
        requestedTime: formattedTime,
      });
      const directionLabel =
        direction === 'to_campus' ? 'To Campus' : 'Return Home';
      onSuccess(`Custom ride requested for ${formattedTime} (${directionLabel})`);
    } finally {
      setIsSubmitting(false);
    }
  }

  const presets = PRESET_TIMES[direction];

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
            Custom / Early Ride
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
          {/* Direction Segmented Toggle */}
          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100">
            <button
              type="button"
              onClick={() => handleDirectionChange('to_campus')}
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
              onClick={() => handleDirectionChange('return_home')}
              className={`h-9 rounded-lg text-xs font-medium transition cursor-pointer ${
                direction === 'return_home'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              Return Home
            </button>
          </div>

          {/* Preset Time Pills */}
          <div>
            <p className="text-xs font-medium text-slate-700 mb-2">
              Preferred Departure
            </p>
            <div className="grid grid-cols-2 gap-2">
              {presets.map((preset) => {
                const selected = timeValue === preset.value;
                return (
                  <button
                    key={preset.value}
                    type="button"
                    onClick={() => setTimeValue(preset.value)}
                    className={`h-9 rounded-xl border text-xs font-medium transition cursor-pointer ${
                      selected
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-slate-50/70 text-slate-700 border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Custom Time Input */}
          <div>
            <label
              htmlFor="custom-ride-time"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Or pick exact time
            </label>
            <div className="relative">
              <Clock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="custom-ride-time"
                type="time"
                value={timeValue}
                onChange={(e) => setTimeValue(e.target.value)}
                required
                className="w-full h-10 pl-10 pr-3.5 rounded-xl bg-slate-50/70 border border-slate-200 text-sm text-slate-900 focus:outline-none focus:bg-white focus:border-slate-900 transition-colors"
              />
            </div>
          </div>

          {/* Priority Note */}
          <p className="text-[11px] leading-relaxed text-slate-500 bg-slate-50 border border-slate-200/70 rounded-xl px-3 py-2">
            Standard priority — assigned after urgent class commuters.
          </p>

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
              {isSubmitting ? 'Submitting...' : 'Submit Request'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

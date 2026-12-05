import { useState } from 'react';
import {
  ArrowRight,
  Bell,
  Bus,
  CheckCircle2,
  Clock,
  Home,
  Plus,
} from 'lucide-react';
import type { DayOfWeek, DirectionRsvpState, User } from '../services/api';

interface HomePageProps {
  user: User;
  toCampusRsvp: DirectionRsvpState;
  onGoToRsvp: () => void;
  onGoToPass: () => void;
  onOpenCustomRide: () => void;
}

const WEEKDAYS: DayOfWeek[] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];

function getInitialWeekday(): { day: DayOfWeek; isWeekend: boolean } {
  const jsDay = new Date().getDay(); // 0 = Sun, 1 = Mon ... 5 = Fri, 6 = Sat
  if (jsDay >= 1 && jsDay <= 5) {
    return { day: WEEKDAYS[jsDay - 1], isWeekend: false };
  }
  return { day: 'Mon', isWeekend: true };
}

export function HomePage({
  user,
  toCampusRsvp,
  onGoToRsvp,
  onGoToPass,
  onOpenCustomRide,
}: HomePageProps) {
  const [{ day: initialDay, isWeekend }] = useState(getInitialWeekday);
  const [selectedDay, setSelectedDay] = useState<DayOfWeek>(initialDay);

  const scheduleList = user.schedule ?? [];
  const isPendingSync =
    user.portalSyncStatus === 'pending' || scheduleList.length === 0;
  const activeSchedule =
    scheduleList.find((item) => item.day === selectedDay) ?? {
      day: selectedDay,
      earliestClass: '08:30 AM',
      latestClass: '04:30 PM',
    };

  const dayBadgeLabel =
    selectedDay === initialDay
      ? isWeekend
        ? 'Next: Mon'
        : 'Today'
      : selectedDay;

  const isConfirmed = toCampusRsvp.status === 'confirmed';

  if (isPendingSync) {
    return (
      <div className="flex-1 overflow-hidden flex flex-col justify-between px-5 py-3">
        <div className="my-auto space-y-3.5">
          {/* Pending Sync Minimal Card */}
          <section className="bg-white rounded-2xl border border-slate-200/80 p-5 space-y-3.5">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200/80 text-[11px] font-semibold text-amber-800">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                Pending Sync
              </span>
              <Clock className="w-4 h-4 text-slate-400" strokeWidth={1.85} />
            </div>

            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Timetable Sync Pending
              </h2>
              <p className="text-xs leading-relaxed text-slate-500 mt-1.5">
                Waiting for University Portal timetable sync. You can still book
                a Standard Pass via Custom Ride below.
              </p>
            </div>
          </section>

          {/* Status Banner if Custom Ride already booked */}
          {isConfirmed && (
            <div
              role="status"
              className="w-full bg-emerald-50 border border-emerald-200/80 text-emerald-900 rounded-xl px-4 py-3 flex items-center gap-2"
            >
              <CheckCircle2
                className="w-4 h-4 text-emerald-600 shrink-0"
                strokeWidth={1.9}
              />
              <span className="text-xs font-medium truncate">
                Tomorrow&apos;s shuttle confirmed &middot;{' '}
                <span className="tabular-nums">{toCampusRsvp.assignedSlot}</span>{' '}
                (Standard)
              </span>
            </div>
          )}
        </div>

        {/* Bottom Action Area */}
        <section className="space-y-2.5 pt-3 shrink-0">
          {isConfirmed && (
            <button
              type="button"
              onClick={onGoToPass}
              className="w-full h-12 rounded-xl bg-slate-900 hover:bg-slate-800 active:scale-[0.99] text-white text-sm font-medium flex items-center justify-center gap-2 transition cursor-pointer"
            >
              <span>View Boarding Pass</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          )}

          <button
            type="button"
            onClick={onOpenCustomRide}
            className={`w-full h-12 rounded-xl active:scale-[0.99] text-sm font-medium flex items-center justify-center gap-1.5 transition cursor-pointer ${
              isConfirmed
                ? 'bg-white hover:bg-slate-50 border border-slate-200/90 text-slate-800'
                : 'bg-slate-900 hover:bg-slate-800 text-white'
            }`}
          >
            <Plus className="w-4 h-4" />
            <span>Custom Ride</span>
          </button>
        </section>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-hidden flex flex-col justify-between px-5 py-3">
      {/* Top & Middle Section: Weekday Selector + Hero Schedule Card + RSVP Banner */}
      <div className="space-y-3.5">
        {/* Weekday Selector */}
        <section aria-label="Weekday selector">
          <div className="grid grid-cols-5 gap-1.5">
            {WEEKDAYS.map((day) => {
              const isActive = day === selectedDay;
              return (
                <button
                  key={day}
                  type="button"
                  onClick={() => setSelectedDay(day)}
                  aria-pressed={isActive}
                  className={`h-9 rounded-full text-xs font-medium transition cursor-pointer ${
                    isActive
                      ? 'bg-slate-900 text-white'
                      : 'bg-white text-slate-600 border border-slate-200/80 hover:border-slate-300 hover:text-slate-900'
                  }`}
                >
                  {day}
                </button>
              );
            })}
          </div>
        </section>

        {/* Synced Schedule Hero Card (Time Only) */}
        <section className="bg-white rounded-2xl border border-slate-200/80 p-5">
          {/* Synced Badge */}
          <div className="flex items-center justify-between mb-4">
            <div className="inline-flex items-center gap-1.5">
              <span
                className="w-2 h-2 rounded-full bg-emerald-500"
                aria-hidden="true"
              />
              <span className="text-[11px] font-medium text-slate-500">
                Synced with University Portal
              </span>
            </div>
            <span className="text-[11px] font-semibold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full">
              {dayBadgeLabel}
            </span>
          </div>

          {/* Time-Only Blocks */}
          <div className="space-y-4">
            {/* Earliest Class */}
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-slate-500">
                  Earliest Class
                </p>
                <p className="text-3xl font-semibold tracking-tight text-slate-900 mt-0.5 tabular-nums">
                  {activeSchedule.earliestClass}
                </p>
                <p className="text-xs text-slate-400 mt-0.5">Morning shuttle</p>
              </div>
              <div className="w-10 h-10 rounded-xl bg-slate-50 border border-slate-200/70 flex items-center justify-center text-slate-600 shrink-0">
                <Bus className="w-[18px] h-[18px]" strokeWidth={1.85} />
              </div>
            </div>

            <div className="h-px bg-slate-100" />

            {/* Latest Class */}
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-slate-500">
                  Latest Class
                </p>
                <p className="text-3xl font-semibold tracking-tight text-slate-900 mt-0.5 tabular-nums">
                  {activeSchedule.latestClass}
                </p>
                <p className="text-xs text-slate-400 mt-0.5">Return shuttle</p>
              </div>
              <div className="w-10 h-10 rounded-xl bg-slate-50 border border-slate-200/70 flex items-center justify-center text-slate-600 shrink-0">
                <Home className="w-[18px] h-[18px]" strokeWidth={1.85} />
              </div>
            </div>
          </div>
        </section>

        {/* Compact RSVP Status / Reminder Banner */}
        {isConfirmed ? (
          <div
            role="status"
            className="w-full bg-emerald-50 border border-emerald-200/80 text-emerald-900 rounded-xl px-4 py-3 flex items-center gap-2"
          >
            <CheckCircle2
              className="w-4 h-4 text-emerald-600 shrink-0"
              strokeWidth={1.9}
            />
            <span className="text-xs font-medium truncate">
              Tomorrow&apos;s shuttle confirmed &middot;{' '}
              <span className="tabular-nums">{toCampusRsvp.assignedSlot}</span>
              {toCampusRsvp.bookingType === 'custom' && ' (Custom)'}
            </span>
          </div>
        ) : (
          <button
            type="button"
            onClick={onGoToRsvp}
            className="w-full bg-amber-50 hover:bg-amber-100/70 active:scale-[0.99] border border-amber-200/80 text-amber-900 rounded-xl px-4 py-3 flex items-center justify-between gap-2 transition cursor-pointer text-left"
          >
            <span className="flex items-center gap-2 min-w-0">
              <Bell className="w-4 h-4 text-amber-600 shrink-0" strokeWidth={1.9} />
              <span className="text-xs font-medium truncate">
                Tomorrow&apos;s shuttle not confirmed yet
              </span>
            </span>
            <span className="text-xs font-semibold text-amber-800 shrink-0">
              RSVP &rarr;
            </span>
          </button>
        )}
      </div>

      {/* Bottom Action Area (Above Bottom Nav) */}
      <section className="space-y-2.5 pt-3 shrink-0">
        <button
          type="button"
          onClick={isConfirmed ? onGoToPass : onGoToRsvp}
          className="w-full h-12 rounded-xl bg-slate-900 hover:bg-slate-800 active:scale-[0.99] text-white text-sm font-medium flex items-center justify-center gap-2 transition cursor-pointer"
        >
          <span>
            {isConfirmed
              ? 'View Boarding Pass'
              : "Confirm Tomorrow's Shuttle"}
          </span>
          <ArrowRight className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={onOpenCustomRide}
          className="w-full h-11 rounded-xl bg-white hover:bg-slate-50 active:scale-[0.99] border border-slate-200/90 text-slate-800 text-sm font-medium flex items-center justify-center gap-1.5 transition cursor-pointer"
        >
          <Plus className="w-4 h-4 text-slate-600" />
          <span>Custom Ride</span>
        </button>
      </section>
    </div>
  );
}

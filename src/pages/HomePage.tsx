import { useState } from 'react';
import { ArrowRight, Plus, Sun, Moon } from 'lucide-react';
import type { DayOfWeek, User } from '../services/api';

interface HomePageProps {
  user: User;
  onGoToRsvp: () => void;
  onOpenCustomRide: () => void;
}

const WEEKDAYS: DayOfWeek[] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];

export function HomePage({
  user,
  onGoToRsvp,
  onOpenCustomRide,
}: HomePageProps) {
  const [selectedDay, setSelectedDay] = useState<DayOfWeek>('Mon');

  const scheduleList = user.schedule ?? [];
  const activeSchedule =
    scheduleList.find((item) => item.day === selectedDay) ?? {
      day: selectedDay,
      earliestClass: '08:30 AM',
      latestClass: '04:30 PM',
    };

  return (
    <div className="flex-1 overflow-hidden flex flex-col justify-between px-5 py-3">
      {/* Top Section: Weekday Selector + Hero Schedule Card */}
      <div className="space-y-4">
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
          <div className="flex items-center justify-between mb-5">
            <div className="inline-flex items-center gap-1.5">
              <span
                className="w-2 h-2 rounded-full bg-emerald-500"
                aria-hidden="true"
              />
              <span className="text-[11px] font-medium text-slate-500">
                Synced with University Portal
              </span>
            </div>
            <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
              {selectedDay}
            </span>
          </div>

          {/* Time-Only Blocks */}
          <div className="space-y-5">
            {/* Earliest Class */}
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-slate-500">
                  Earliest Class
                </p>
                <p className="text-3xl font-semibold tracking-tight text-slate-900 mt-1 tabular-nums">
                  {activeSchedule.earliestClass}
                </p>
                <p className="text-xs text-slate-400 mt-1">Morning shuttle</p>
              </div>
              <div className="w-10 h-10 rounded-xl bg-slate-50 border border-slate-200/70 flex items-center justify-center text-slate-600 shrink-0">
                <Sun className="w-[18px] h-[18px]" strokeWidth={1.85} />
              </div>
            </div>

            <div className="h-px bg-slate-100" />

            {/* Latest Class */}
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-slate-500">
                  Latest Class
                </p>
                <p className="text-3xl font-semibold tracking-tight text-slate-900 mt-1 tabular-nums">
                  {activeSchedule.latestClass}
                </p>
                <p className="text-xs text-slate-400 mt-1">Return shuttle</p>
              </div>
              <div className="w-10 h-10 rounded-xl bg-slate-50 border border-slate-200/70 flex items-center justify-center text-slate-600 shrink-0">
                <Moon className="w-[18px] h-[18px]" strokeWidth={1.85} />
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Bottom Action Area (Above Bottom Nav) */}
      <section className="space-y-2.5 pt-3 shrink-0">
        <button
          type="button"
          onClick={onGoToRsvp}
          className="w-full h-12 rounded-xl bg-slate-900 hover:bg-slate-800 active:scale-[0.99] text-white text-sm font-medium flex items-center justify-center gap-2 transition cursor-pointer"
        >
          <span>Confirm Tomorrow&apos;s Shuttle</span>
          <ArrowRight className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={onOpenCustomRide}
          className="w-full h-11 rounded-xl bg-white hover:bg-slate-50 active:scale-[0.99] border border-slate-200/90 text-slate-800 text-sm font-medium flex items-center justify-center gap-1.5 transition cursor-pointer"
        >
          <Plus className="w-4 h-4 text-slate-600" />
          <span>Custom / Early Ride</span>
        </button>
      </section>
    </div>
  );
}

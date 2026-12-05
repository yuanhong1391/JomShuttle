import { useState } from 'react';
import { ArrowLeft, BadgeCheck, Car, Check, Clock, Users } from 'lucide-react';
import {
  getCarpoolMatches,
  requestCarpoolMatch,
  type CarpoolMatch,
  type RideDirection,
} from '../services/api';

interface CarpoolPageProps {
  userId: string;
  direction: RideDirection;
  onBack: () => void;
  onToast: (message: string) => void;
}

export function CarpoolPage({
  userId,
  direction,
  onBack,
  onToast,
}: CarpoolPageProps) {
  const [matches, setMatches] = useState<CarpoolMatch[]>(() =>
    getCarpoolMatches(userId)
  );
  const [pendingId, setPendingId] = useState<string | null>(null);

  async function handleRequest(match: CarpoolMatch) {
    if (match.requested || pendingId) return;
    setPendingId(match.id);
    try {
      const updated = await requestCarpoolMatch(userId, match.id);
      setMatches(updated);
      onToast(`Carpool request sent to ${match.driverName}`);
    } finally {
      setPendingId(null);
    }
  }

  return (
    <div className="flex-1 overflow-hidden flex flex-col justify-between px-5 py-3">
      {/* Top Bar + Context Note */}
      <div className="space-y-3 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 transition cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Pass</span>
          </button>
          <span className="text-[11px] font-medium text-slate-400">
            Peak Overflow
          </span>
        </div>

        <div>
          <h2 className="text-lg font-semibold tracking-tight text-slate-900">
            Carpool Alternatives
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            {direction === 'toCampus'
              ? 'Verified student drivers heading to campus around 07:45 AM'
              : 'Verified student drivers heading home around 04:45 PM'}
          </p>
        </div>
      </div>

      {/* Strictly 2 Compact Match Cards */}
      <section className="my-auto space-y-3">
        {matches.slice(0, 2).map((match) => {
          const isRequesting = pendingId === match.id;
          return (
            <div
              key={match.id}
              className="bg-white rounded-2xl border border-slate-200/80 p-4 flex items-center justify-between gap-3"
            >
              <div className="min-w-0 space-y-2">
                {/* Driver Name + Verified Badge */}
                <div className="flex items-center gap-1.5 min-w-0">
                  <div className="w-8 h-8 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
                    <Car className="w-4 h-4" strokeWidth={1.85} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 truncate">
                      {match.driverName}
                    </p>
                    {match.verified && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
                        <BadgeCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span>Verified Student</span>
                      </span>
                    )}
                  </div>
                </div>

                {/* Compact Meta Pills */}
                <div className="flex items-center flex-wrap gap-2 text-[11px] text-slate-600">
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-50 border border-slate-200/70 font-medium tabular-nums">
                    <Clock className="w-3 h-3 text-slate-400" />
                    {match.departureTime}
                  </span>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-50 border border-slate-200/70">
                    <Users className="w-3 h-3 text-slate-400" />
                    {match.seatsLeft} {match.seatsLeft === 1 ? 'seat' : 'seats'} left
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-slate-50 border border-slate-200/70 font-semibold text-slate-800">
                    {match.fuelSplit}
                  </span>
                </div>
              </div>

              {/* Right-Side Request Button */}
              {match.requested ? (
                <button
                  type="button"
                  disabled
                  className="shrink-0 h-9 px-3 rounded-xl bg-emerald-50 border border-emerald-200/80 text-emerald-700 text-xs font-semibold inline-flex items-center gap-1"
                >
                  <span>Requested</span>
                  <Check className="w-3.5 h-3.5" />
                </button>
              ) : (
                <button
                  type="button"
                  disabled={isRequesting}
                  onClick={() => void handleRequest(match)}
                  className="shrink-0 h-9 px-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 active:scale-[0.98] disabled:opacity-60 text-white text-xs font-medium transition cursor-pointer"
                >
                  {isRequesting ? '...' : 'Request'}
                </button>
              )}
            </div>
          );
        })}
      </section>

      {/* Subtle Bottom Note */}
      <p className="text-[11px] text-slate-400 text-center pt-2 shrink-0">
        Fuel split is settled directly between students. Zero platform fee.
      </p>
    </div>
  );
}

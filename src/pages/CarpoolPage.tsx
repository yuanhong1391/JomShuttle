import { useEffect, useState, type FormEvent } from 'react';
import {
  BadgeCheck,
  Car,
  Check,
  CheckCircle2,
  Clock,
  Lock,
  MapPin,
  Plus,
  ShieldCheck,
  Users,
  Wallet,
  X,
  Zap,
} from 'lucide-react';
import {
  createCarpoolSplit,
  departCarpoolSplit,
  fetchCarpoolSplits,
  joinCarpoolSplit,
  leaveCarpoolSplit,
  toggleCarpoolPaid,
  type CarpoolSplit,
} from '../services/api';

interface CarpoolPageProps {
  userId: string;
  isRainy: boolean;
  onAutoReleasedSeat: (slot: string) => void;
  onToast: (message: string) => void;
}

const MIN_PAX_OPTIONS = [
  { pax: 2, tag: 'Go Fast' },
  { pax: 3, tag: 'Balanced' },
  { pax: 4, tag: 'Best Value' },
] as const;

const COUNTDOWN_OPTIONS = [3, 5, 10] as const;

function formatRm(amount: number): string {
  return `RM ${amount.toFixed(2)}`;
}

export function CarpoolPage({
  userId,
  isRainy,
  onAutoReleasedSeat,
  onToast,
}: CarpoolPageProps) {
  const [splits, setSplits] = useState<CarpoolSplit[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [autoReleasedSlot, setAutoReleasedSlot] = useState<string | null>(null);

  // Start a Split Modal state
  const [isStartOpen, setIsStartOpen] = useState(false);
  const [totalFare, setTotalFare] = useState('10');
  const [minPax, setMinPax] = useState<number>(2);
  const [leavingInMins, setLeavingInMins] = useState<number>(5);
  const [pickupPoint, setPickupPoint] = useState('LRT Bukit Jalil Exit B');
  const [isCreating, setIsCreating] = useState(false);

  useEffect(() => {
    let active = true;
    void fetchCarpoolSplits(isRainy)
      .then((list) => {
        if (active) {
          setSplits(list);
          setIsLoading(false);
        }
      })
      .catch(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [isRainy]);

  function replaceSplit(updated: CarpoolSplit) {
    setSplits((prev) =>
      prev.map((item) => (item.id === updated.id ? updated : item))
    );
  }

  async function handleJoin(split: CarpoolSplit) {
    if (busyId !== null) return;
    setBusyId(split.id);
    try {
      const { split: updated, autoReleasedSlot: released } =
        await joinCarpoolSplit(split.id, userId, isRainy);
      replaceSplit(updated);
      if (released) {
        setAutoReleasedSlot(released);
        onAutoReleasedSeat(released);
      } else {
        onToast(
          updated.status === 'ready'
            ? `Joined ${updated.hostName}'s split · Ready to Go!`
            : `Joined ${updated.hostName}'s Grab Split`
        );
      }
    } catch (err) {
      onToast(
        err instanceof Error ? err.message : 'Unable to join Grab Split.'
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handleLeave(split: CarpoolSplit) {
    if (busyId !== null) return;
    setBusyId(split.id);
    try {
      const { deleted, split: updated } = await leaveCarpoolSplit(
        split.id,
        userId,
        isRainy
      );
      if (deleted || !updated) {
        setSplits((prev) => prev.filter((item) => item.id !== split.id));
        onToast(
          split.departed ? 'Trip completed & cleared' : 'Grab Split cancelled'
        );
      } else {
        replaceSplit(updated);
        onToast('Left Grab Split');
      }
    } catch (err) {
      onToast(
        err instanceof Error ? err.message : 'Unable to leave Grab Split.'
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handleDepart(split: CarpoolSplit) {
    if (busyId !== null) return;
    setBusyId(split.id);
    try {
      const { split: updated } = await departCarpoolSplit(
        split.id,
        userId,
        isRainy
      );
      replaceSplit(updated);
      onToast(
        `Departed · Fare locked at ${formatRm(updated.currentPerPax)}/pax`
      );
    } catch (err) {
      onToast(
        err instanceof Error ? err.message : 'Unable to mark as departed.'
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handleTogglePaid(split: CarpoolSplit, targetUserId: string) {
    if (busyId !== null) return;
    setBusyId(split.id);
    try {
      const { split: updated } = await toggleCarpoolPaid(
        split.id,
        userId,
        targetUserId,
        isRainy
      );
      replaceSplit(updated);
      const member = updated.members.find((m) => m.id === targetUserId);
      onToast(
        member?.paid
          ? `Payment settled (${formatRm(updated.currentPerPax)})`
          : 'Payment marked pending'
      );
    } catch (err) {
      onToast(
        err instanceof Error ? err.message : 'Unable to update payment status.'
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handleCreateSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const numericFare = Number(totalFare);
    if (!Number.isFinite(numericFare) || numericFare <= 0) return;
    setIsCreating(true);
    try {
      const { split: created, autoReleasedSlot: released } =
        await createCarpoolSplit({
          userId,
          totalFare: numericFare,
          minPax,
          leavingInMins,
          pickupPoint,
          rain: isRainy,
        });
      setSplits((prev) => [created, ...prev]);
      setIsStartOpen(false);
      if (released) {
        setAutoReleasedSlot(released);
        onAutoReleasedSeat(released);
      } else {
        onToast(
          `Grab Split posted · ${formatRm(numericFare / minPax)}/pax at ${minPax} pax`
        );
      }
    } catch (err) {
      onToast(
        err instanceof Error ? err.message : 'Unable to create Grab Split.'
      );
    } finally {
      setIsCreating(false);
    }
  }

  const parsedFare = Math.max(1, Number(totalFare) || 10);
  const myActiveSplit =
    splits.find((item) => item.memberIds.includes(userId)) ?? null;
  const activeSplitId = myActiveSplit?.id ?? null;
  const myDepartedTrip =
    myActiveSplit && myActiveSplit.departed ? myActiveSplit : null;
  const openSplits = splits.filter(
    (item) => !item.departed && item.id !== myDepartedTrip?.id
  );

  return (
    <div className="flex-1 overflow-hidden flex flex-col px-5 py-3">
      {/* Header Row */}
      <div className="shrink-0 flex items-center justify-between gap-2 mb-2.5">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold tracking-tight text-slate-900">
            Grab Split Carpool
          </h2>
          <p className="text-[11px] text-slate-500 truncate">
            LRT Bukit Jalil &rarr; APU &middot; Verified students only
          </p>
        </div>

        <button
          type="button"
          disabled={activeSplitId !== null}
          title={
            activeSplitId !== null
              ? 'Leave or cancel your current Grab Split first'
              : 'Start a new Grab Split'
          }
          onClick={() => setIsStartOpen(true)}
          className="shrink-0 h-9 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 active:scale-[0.98] disabled:opacity-45 disabled:cursor-not-allowed text-white text-xs font-medium inline-flex items-center gap-1 transition cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Start a Split</span>
        </button>
      </div>

      {/* Zero-Penalty Auto-Release Banner */}
      {autoReleasedSlot && (
        <div
          role="status"
          className="shrink-0 mb-2.5 rounded-xl bg-emerald-50 border border-emerald-200/80 text-emerald-900 px-3.5 py-2.5 flex items-start gap-2"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
          <p className="text-[11px] leading-snug font-medium">
            Original{' '}
            <span className="font-semibold tabular-nums">
              {autoReleasedSlot}
            </span>{' '}
            bus seat auto-released to Standby #1 (0 penalty).
          </p>
        </div>
      )}

      {/* Scrollable Content (Outer viewport stays strictly zero-scroll) */}
      <div className="flex-1 overflow-y-auto space-y-2.5 pr-0.5 pb-1">
        {/* My Active Trip & Fare Split Card (Shown when user's split has departed) */}
        {myDepartedTrip && (
          <section className="bg-white rounded-2xl border border-emerald-200/90 p-4 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200/80 text-[10px] font-semibold text-emerald-700">
                    <Lock className="w-2.5 h-2.5" />
                    Departed &middot; Fare Locked
                  </span>
                </div>
                <h3 className="text-sm font-semibold text-slate-900 mt-1.5">
                  My Active Trip &amp; Fare Split
                </h3>
                <p className="text-[11px] text-slate-500">
                  {myDepartedTrip.route}
                </p>
              </div>
              <span className="shrink-0 px-2 py-1 rounded-lg bg-slate-100 text-[10px] font-semibold text-slate-700 tabular-nums">
                {myDepartedTrip.paidCount}/{myDepartedTrip.coRiderCount} paid
              </span>
            </div>

            {/* Locked Fare Math */}
            <div className="rounded-xl bg-slate-50 border border-slate-200/70 px-3 py-2.5 flex items-center justify-between gap-2">
              <div className="inline-flex items-center gap-1.5 text-xs text-slate-600 tabular-nums">
                <Wallet className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                <span>
                  {formatRm(myDepartedTrip.totalFare)} &divide;{' '}
                  {myDepartedTrip.currentPax} pax
                </span>
              </div>
              <span className="text-sm font-semibold text-slate-900 tabular-nums">
                {formatRm(myDepartedTrip.currentPerPax)}/pax
              </span>
            </div>

            {/* Co-Riders AA Settlement List */}
            <div className="divide-y divide-slate-100">
              {myDepartedTrip.members.map((member) => {
                const isMe = member.id === userId;
                const amHost = myDepartedTrip.hostId === userId;
                const canToggle = !member.isHost && (amHost || isMe);
                return (
                  <div
                    key={member.id}
                    className="py-2 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-slate-900 truncate">
                        {member.name}
                        {isMe && (
                          <span className="text-slate-400 font-normal">
                            {' '}
                            (You)
                          </span>
                        )}
                      </p>
                      <span className="inline-flex items-center gap-1 text-[10px] text-emerald-700">
                        <BadgeCheck className="w-3 h-3 text-emerald-600" />
                        APU Verified
                      </span>
                    </div>

                    {member.isHost ? (
                      <span className="shrink-0 px-2 py-0.5 rounded-full bg-slate-100 border border-slate-200/80 text-[10px] font-semibold text-slate-700">
                        Fronted Grab
                      </span>
                    ) : (
                      <div className="shrink-0 flex items-center gap-1.5">
                        {member.paid ? (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200/80 text-[10px] font-semibold text-emerald-700">
                            Paid ✓
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200/80 text-[10px] font-semibold text-amber-800">
                            Pending
                          </span>
                        )}

                        {canToggle && (
                          <button
                            type="button"
                            disabled={busyId === myDepartedTrip.id}
                            onClick={() =>
                              void handleTogglePaid(myDepartedTrip, member.id)
                            }
                            className={`h-7 px-2.5 rounded-lg text-[10px] font-medium transition cursor-pointer ${
                              member.paid
                                ? 'bg-white border border-slate-200 text-slate-500 hover:bg-slate-50'
                                : 'bg-slate-900 text-white hover:bg-slate-800'
                            }`}
                          >
                            {member.paid
                              ? 'Undo'
                              : amHost
                                ? 'Mark Paid'
                                : 'Pay DuitNow / TnG'}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {myDepartedTrip.hostId === userId && (
              <button
                type="button"
                disabled={busyId === myDepartedTrip.id}
                onClick={() => void handleLeave(myDepartedTrip)}
                className="w-full h-9 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-600 transition cursor-pointer"
              >
                Complete &amp; Close Trip
              </button>
            )}
          </section>
        )}

        {/* Open / Recruiting Grab Splits */}
        {isLoading ? (
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 text-center text-xs text-slate-400">
            Loading live Grab Splits...
          </div>
        ) : (
          openSplits.map((split) => {
            const isJoined = split.memberIds.includes(userId);
            const isHost = split.hostId === userId;
            const isFull = split.currentPax >= split.maxPax;
            const isReady = split.status === 'ready';
            const remainingForMin = Math.max(0, split.minPax - split.currentPax);
            const isBusy = busyId === split.id;

            return (
              <section
                key={split.id}
                className="bg-white rounded-2xl border border-slate-200/80 p-4 space-y-3"
              >
                {/* Top Row: Host Info + Status Pill */}
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
                      <Car className="w-4 h-4" strokeWidth={1.85} />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">
                        {split.hostName}
                      </p>
                      <div className="flex items-center gap-2 mt-0.5">
                        <span className="inline-flex items-center gap-1 text-[10px] font-medium text-emerald-700">
                          <BadgeCheck className="w-3 h-3 text-emerald-600 shrink-0" />
                          APU Verified
                        </span>
                        <span className="inline-flex items-center gap-0.5 text-[10px] font-medium text-slate-500 tabular-nums">
                          <ShieldCheck className="w-3 h-3 text-slate-400 shrink-0" />
                          {split.hostScore}
                        </span>
                      </div>
                    </div>
                  </div>

                  {isReady ? (
                    <span className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200/80 text-[10px] font-semibold text-emerald-700">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                      Ready to Go
                    </span>
                  ) : (
                    <span className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200/80 text-[10px] font-semibold text-amber-800">
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                      Need {remainingForMin} more
                    </span>
                  )}
                </div>

                {/* Dynamic Price & Time-Saved Callout */}
                <div className="rounded-xl bg-slate-50 border border-slate-200/70 px-3 py-2.5 space-y-1.5">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-900 tabular-nums">
                      {isJoined
                        ? `${formatRm(split.currentPerPax)}/pax now`
                        : `${formatRm(split.nextJoinPerPax)}/pax if you join`}
                    </span>
                    <span className="text-[10px] text-slate-500 tabular-nums">
                      {formatRm(split.totalFare)} Grab &middot; Min {split.minPax}
                    </span>
                  </div>

                  {!isFull && (
                    <p className="text-[11px] text-slate-500 tabular-nums">
                      {isReady
                        ? `Open for ${split.maxPax - split.currentPax} more — drops to `
                        : 'Drops to '}
                      <span className="font-semibold text-emerald-700">
                        {formatRm(split.fullPerPax)}/pax
                      </span>{' '}
                      if all 4 join
                    </p>
                  )}

                  <div className="flex items-center justify-between pt-0.5 text-[10px] text-slate-500">
                    <span className="inline-flex items-center gap-1 font-medium text-sky-700">
                      <Zap className="w-3 h-3 text-sky-600 shrink-0" />
                      Save ~{split.estimatedTimeSavedMins} mins vs. next shuttle
                    </span>
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <Clock className="w-3 h-3 text-slate-400" />
                      {split.leavingInMins}m
                    </span>
                  </div>
                </div>

                {/* Bottom Row: Pax Progress + Pickup + CTA */}
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 tabular-nums">
                      <Users className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>
                        {split.currentPax}/{split.maxPax} joined
                      </span>
                    </div>
                    <p className="text-[10px] text-slate-400 truncate inline-flex items-center gap-1 max-w-full">
                      <MapPin className="w-3 h-3 shrink-0" />
                      <span className="truncate">{split.pickupPoint}</span>
                    </p>
                  </div>

                  {isJoined ? (
                    <div className="shrink-0 flex items-center gap-1.5">
                      {isHost && isReady ? (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleDepart(split)}
                          className="h-9 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-[0.98] disabled:opacity-60 text-white text-[11px] font-semibold inline-flex items-center gap-1 transition cursor-pointer"
                        >
                          <Lock className="w-3 h-3" />
                          <span>Departed &middot; Lock Fare</span>
                        </button>
                      ) : (
                        <span className="h-9 px-2.5 rounded-xl bg-emerald-50 border border-emerald-200/80 text-emerald-700 text-xs font-semibold inline-flex items-center gap-1">
                          <span>Joined</span>
                          <Check className="w-3.5 h-3.5" />
                        </span>
                      )}
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleLeave(split)}
                        className="h-9 px-2.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-[11px] font-medium text-slate-500 transition cursor-pointer"
                      >
                        {isHost ? 'Cancel' : 'Leave'}
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={isBusy || isFull || activeSplitId !== null}
                      title={
                        activeSplitId !== null
                          ? 'Leave your current Grab Split first'
                          : undefined
                      }
                      onClick={() => void handleJoin(split)}
                      className="shrink-0 h-9 px-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 active:scale-[0.98] disabled:opacity-45 disabled:cursor-not-allowed text-white text-xs font-medium transition cursor-pointer"
                    >
                      {isFull
                        ? 'Full'
                        : activeSplitId !== null
                          ? 'In a Split'
                          : isBusy
                            ? 'Joining...'
                            : 'Join Split'}
                    </button>
                  )}
                </div>
              </section>
            );
          })
        )}
      </div>

      {/* Start a Split Modal */}
      {isStartOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="start-split-title"
          className="absolute inset-0 z-40 bg-slate-900/35 backdrop-blur-[2px] flex items-center justify-center p-5"
          onClick={() => setIsStartOpen(false)}
        >
          <div
            className="w-full bg-white rounded-2xl border border-slate-200/80 p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-3.5">
              <h3
                id="start-split-title"
                className="text-base font-semibold text-slate-900"
              >
                Start a Grab Split
              </h3>
              <button
                type="button"
                onClick={() => setIsStartOpen(false)}
                aria-label="Close modal"
                className="w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="space-y-3.5">
              {/* Estimated Grab Fare */}
              <div>
                <label
                  htmlFor="split-fare"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Estimated Grab Fare (RM)
                </label>
                <div className="flex items-center gap-2">
                  {[8, 10, 12].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setTotalFare(String(preset))}
                      className={`h-9 px-3 rounded-xl border text-xs font-medium transition cursor-pointer ${
                        Number(totalFare) === preset
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-slate-50 text-slate-700 border-slate-200'
                      }`}
                    >
                      RM {preset}
                    </button>
                  ))}
                  <input
                    id="split-fare"
                    type="number"
                    min="1"
                    max="100"
                    step="0.5"
                    value={totalFare}
                    onChange={(e) => setTotalFare(e.target.value)}
                    className="flex-1 h-9 px-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-900 focus:outline-none focus:bg-white focus:border-slate-900"
                  />
                </div>
              </div>

              {/* Min Pax to Go */}
              <div>
                <p className="text-xs font-medium text-slate-700 mb-1.5">
                  Min Pax to Go
                </p>
                <div className="grid grid-cols-3 gap-1.5">
                  {MIN_PAX_OPTIONS.map((opt) => {
                    const selected = minPax === opt.pax;
                    return (
                      <button
                        key={opt.pax}
                        type="button"
                        onClick={() => setMinPax(opt.pax)}
                        className={`p-2 rounded-xl border text-center transition cursor-pointer ${
                          selected
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-slate-50 text-slate-700 border-slate-200'
                        }`}
                      >
                        <p className="text-xs font-semibold tabular-nums">
                          {opt.pax} pax
                        </p>
                        <p
                          className={`text-[10px] mt-0.5 tabular-nums ${
                            selected ? 'text-emerald-300' : 'text-slate-500'
                          }`}
                        >
                          {formatRm(parsedFare / opt.pax)}
                        </p>
                        <p
                          className={`text-[9px] ${
                            selected ? 'text-slate-300' : 'text-slate-400'
                          }`}
                        >
                          {opt.tag}
                        </p>
                      </button>
                    );
                  })}
                </div>
                <p className="text-[11px] text-slate-500 mt-1.5 tabular-nums">
                  Ready at{' '}
                  <span className="font-semibold text-slate-800">
                    {formatRm(parsedFare / minPax)}/pax
                  </span>{' '}
                  &rarr; drops to{' '}
                  <span className="font-semibold text-emerald-700">
                    {formatRm(parsedFare / 4)}/pax
                  </span>{' '}
                  if 4 join.
                </p>
              </div>

              {/* Countdown + Pickup */}
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <p className="text-xs font-medium text-slate-700 mb-1">
                    Leaving In
                  </p>
                  <div className="grid grid-cols-3 gap-1">
                    {COUNTDOWN_OPTIONS.map((mins) => (
                      <button
                        key={mins}
                        type="button"
                        onClick={() => setLeavingInMins(mins)}
                        className={`h-9 rounded-xl border text-xs font-medium transition cursor-pointer ${
                          leavingInMins === mins
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-slate-50 text-slate-700 border-slate-200'
                        }`}
                      >
                        {mins}m
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label
                    htmlFor="split-pickup"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Pickup Point
                  </label>
                  <input
                    id="split-pickup"
                    type="text"
                    value={pickupPoint}
                    onChange={(e) => setPickupPoint(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-900 focus:outline-none focus:bg-white focus:border-slate-900"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setIsStartOpen(false)}
                  className="h-10 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isCreating}
                  className="h-10 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-xs font-medium text-white transition cursor-pointer"
                >
                  {isCreating ? 'Posting...' : 'Start Split'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

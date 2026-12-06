"""
Controlled A/B Simulation: Traditional FCFS vs. JomShuttle (AI + Airline-Style Overbooking)

Paired Monte-Carlo simulation over N=500 weekday morning peaks at APU (LRT Bukit Jalil -> APU).
Both groups face the EXACT same fixed bus fleet, student demand, individual no-shows,
and weather/traffic delays on every simulated morning.

Outputs (saved in ./ml/):
  - ab_comparison_summary.json
  - ab_comparison_summary.csv
  - ab_comparison.svg  (slide-ready vector chart)

Run: python ml/simulate_ab_comparison.py
"""
from __future__ import annotations

import csv
import json
import math
from pathlib import Path
import random
import statistics


SEED = 2026
N_DAYS = 500
CAPACITY = 40
# APU 20-minute morning intervals (minutes from midnight):
# 07:20, 07:40, 08:00, 08:20, 08:40, plus 09:00 overflow recovery bus
SLOTS = [440, 460, 480, 500, 520, 540]
SLOT_LABELS = ["07:20", "07:40", "08:00", "08:20", "08:40", "09:00"]
BASE_RIDE_AND_WALK_MIN = 15.0  # 7 min bus ride + 8 min campus walk/lift
MAX_OVERBOOK_RISK = 0.08       # Airline-style controlled overbooking risk cap (8%)


def normal_cdf(x: float) -> float:
    return 0.5 * (1.0 + math.erf(x / math.sqrt(2.0)))


def overflow_probability(no_show_probs: list[float], capacity: int) -> float:
    """Normal approximation (with continuity correction) for P(sum(show_i) > capacity)."""
    n = len(no_show_probs)
    if n <= capacity:
        return 0.0
    show_probs = [1.0 - p for p in no_show_probs]
    mean = sum(show_probs)
    var = sum(p * (1.0 - p) for p in show_probs)
    if var <= 1e-9:
        return 1.0 if mean > capacity else 0.0
    z = (capacity + 0.5 - mean) / math.sqrt(var)
    return 1.0 - normal_cdf(z)


def simulate_day(rng: random.Random, is_rain: bool) -> dict[str, dict[str, float]]:
    """Run one paired morning peak for FCFS, Naive 1:1 Booking, and JomShuttle."""
    # 1. Generate realistic traffic delays per slot (non-linear peak * rain interaction)
    actual_delays: dict[int, float] = {}
    pred_delays: dict[int, float] = {}
    for slot in SLOTS:
        is_peak = 1.0 if 460 <= slot <= 500 else 0.0  # 07:40 - 08:20 peak
        base_delay = 2.5 + 2.5 * is_peak
        rain_delay = (4.5 + 5.0 * is_peak) if is_rain else 0.0  # non-linear peak*rain
        noise = rng.gauss(0.0, 1.4)
        actual_d = max(0.5, base_delay + rain_delay + noise)
        # AI prediction has realistic ~0.8 min MAE noise (NOT a magic oracle!)
        pred_d = max(0.5, base_delay + rain_delay + rng.gauss(0.0, 0.95))
        actual_delays[slot] = actual_d
        pred_delays[slot] = pred_d

    # 2. Generate 175 morning commuters (110 with 08:30 class, 65 with 09:00 class)
    students = []
    for i in range(175):
        class_time = 510 if i < 110 else 540  # 08:30 (510) or 09:00 (540)
        # Individual reliability heterogeneity
        base_ns = min(0.35, max(0.03, rng.betavariate(1.6, 12.0)))
        true_p_ns = min(0.45, base_ns + (0.06 if is_rain else 0.0))
        # AI predicted no-show probability with realistic estimation noise
        pred_p_ns = min(0.45, max(0.02, true_p_ns + rng.gauss(0.0, 0.035)))
        did_show = rng.random() >= true_p_ns
        students.append({
            "id": i,
            "class_time": class_time,
            "true_p_ns": true_p_ns,
            "pred_p_ns": pred_p_ns,
            "show": did_show,
        })

    # ------------------------------------------------------------------
    # GROUP A: Traditional FCFS ("First-Come, First-Served", no guarantee)
    # ------------------------------------------------------------------
    fcfs_arrivals = []
    for s in students:
        if not s["show"]:
            continue
        # Without seat certainty, students arrive 12-36 min before their target bus
        # (target bus is 08:00 for 08:30 class, 08:20 for 09:00 class; some risk-averse
        # students target 07:40 directly)
        if s["class_time"] == 510:
            target_bus = 460 if rng.random() < 0.35 else 480
        else:
            target_bus = 480 if rng.random() < 0.30 else 500
        # Defensive early queuing hedge (longer in rain)
        hedge = rng.triangular(8.0, 32.0, 18.0 if not is_rain else 22.0)
        arrival_time = target_bus - hedge
        fcfs_arrivals.append((arrival_time, target_bus, s))

    fcfs_arrivals.sort(key=lambda x: x[0])
    queue: list[tuple[float, int, dict, bool]] = []  # (arrival_time, target_bus, student, was_bumped)
    arr_idx = 0
    fcfs_waits: list[float] = []
    fcfs_ontime = 0
    fcfs_bumped = 0
    fcfs_boarded_total = 0
    fcfs_peak_seats_used = 0
    fcfs_peak_seats_avail = 0

    for slot in SLOTS:
        dep_time = slot + actual_delays[slot]
        while arr_idx < len(fcfs_arrivals) and fcfs_arrivals[arr_idx][0] <= dep_time:
            queue.append((fcfs_arrivals[arr_idx][0], fcfs_arrivals[arr_idx][1], fcfs_arrivals[arr_idx][2], False))
            arr_idx += 1

        boarding = queue[:CAPACITY]
        remaining = queue[CAPACITY:]
        # Only count as bumped if the student was left behind on or after their target bus
        queue = [(a, tb, st, wb or (slot >= tb)) for (a, tb, st, wb) in remaining]

        if slot <= 500:  # core peak buses 07:20..08:20
            fcfs_peak_seats_used += len(boarding)
            fcfs_peak_seats_avail += CAPACITY

        for arr_t, tb, st, was_bumped in boarding:
            fcfs_boarded_total += 1
            if was_bumped:
                fcfs_bumped += 1
            wait_min = max(0.0, dep_time - arr_t)
            fcfs_waits.append(wait_min)
            campus_arrival = dep_time + BASE_RIDE_AND_WALK_MIN
            if campus_arrival <= st["class_time"]:
                fcfs_ontime += 1

    # ------------------------------------------------------------------
    # Helper for Reservation Systems (Naive 1:1 Cap vs. JomShuttle Overbooking)
    # ------------------------------------------------------------------
    def run_reservation_system(use_overbooking: bool, use_weather_shift: bool) -> dict[str, float]:
        # Sort by class time (earlier class first), then more reliable students first
        ordered = sorted(students, key=lambda s: (s["class_time"], s["pred_p_ns"]))
        slot_bookings: dict[int, list[dict]] = {sl: [] for sl in SLOTS}
        slot_ns_probs: dict[int, list[float]] = {sl: [] for sl in SLOTS}

        for st in ordered:
            # Eligible slots that arrive before class_time
            if use_weather_shift:
                eligible = [
                    sl for sl in SLOTS
                    if sl + pred_delays[sl] + BASE_RIDE_AND_WALK_MIN <= st["class_time"]
                ]
            else:
                # Static rule without weather shift (assumes fixed 5 min delay)
                eligible = [
                    sl for sl in SLOTS
                    if sl + 5.0 + BASE_RIDE_AND_WALK_MIN <= st["class_time"]
                ]
            # Prefer latest on-time slot so student doesn't wake up unnecessarily early;
            # if full, fall back to earlier on-time slots, then later overflow slots
            preferred_order = list(reversed(eligible)) + [sl for sl in SLOTS if sl not in eligible]

            assigned_slot = SLOTS[-1]
            for sl in preferred_order:
                if use_overbooking:
                    trial = slot_ns_probs[sl] + [st["pred_p_ns"]]
                    if overflow_probability(trial, CAPACITY) <= MAX_OVERBOOK_RISK:
                        assigned_slot = sl
                        break
                else:
                    if len(slot_bookings[sl]) < CAPACITY:
                        assigned_slot = sl
                        break

            slot_bookings[assigned_slot].append(st)
            slot_ns_probs[assigned_slot].append(st["pred_p_ns"])

        # Simulate actual departures with Priority rollover for rare overbooking bumps
        waits: list[float] = []
        ontime = 0
        bumped = 0
        boarded_total = 0
        peak_used = 0
        peak_avail = 0
        rollover_priority: list[tuple[float, dict]] = []  # (orig_arrival_time, student)

        for sl in SLOTS:
            dep_time = sl + actual_delays[sl]
            # Confirmed riders arrive just 4-7 minutes before scheduled departure (no blind queuing!)
            arriving_now = []
            for st in slot_bookings[sl]:
                if st["show"]:
                    # Small arrival buffer before bus departs
                    arr_t = sl - rng.uniform(3.0, 7.0)
                    arriving_now.append((arr_t, st))

            # Priority rollover from previous bus boards first, then current confirmed riders
            candidates = rollover_priority + arriving_now
            boarding = candidates[:CAPACITY]
            overflow = candidates[CAPACITY:]

            if sl <= 500:
                peak_used += len(boarding)
                peak_avail += CAPACITY

            for arr_t, st in boarding:
                boarded_total += 1
                wait_min = max(0.0, dep_time - arr_t)
                waits.append(wait_min)
                if dep_time + BASE_RIDE_AND_WALK_MIN <= st["class_time"]:
                    ontime += 1

            # Overflow riders are involuntarily bumped and rolled over to next bus with Priority
            bumped += len(overflow)
            rollover_priority = overflow

        return {
            "avg_wait_min": statistics.mean(waits) if waits else 0.0,
            "p90_wait_min": sorted(waits)[int(0.9 * len(waits))] if waits else 0.0,
            "ontime_rate_pct": (ontime / boarded_total * 100.0) if boarded_total else 0.0,
            "bump_rate_pct": (bumped / boarded_total * 100.0) if boarded_total else 0.0,
            "seat_util_pct": (peak_used / peak_avail * 100.0) if peak_avail else 0.0,
            "wasted_empty_seats_pct": ((peak_avail - peak_used) / peak_avail * 100.0) if peak_avail else 0.0,
        }

    fcfs_res = {
        "avg_wait_min": statistics.mean(fcfs_waits) if fcfs_waits else 0.0,
        "p90_wait_min": sorted(fcfs_waits)[int(0.9 * len(fcfs_waits))] if fcfs_waits else 0.0,
        "ontime_rate_pct": (fcfs_ontime / fcfs_boarded_total * 100.0) if fcfs_boarded_total else 0.0,
        "bump_rate_pct": (fcfs_bumped / fcfs_boarded_total * 100.0) if fcfs_boarded_total else 0.0,
        "seat_util_pct": (fcfs_peak_seats_used / fcfs_peak_seats_avail * 100.0) if fcfs_peak_seats_avail else 0.0,
        "wasted_empty_seats_pct": ((fcfs_peak_seats_avail - fcfs_peak_seats_used) / fcfs_peak_seats_avail * 100.0) if fcfs_peak_seats_avail else 0.0,
    }
    naive_res = run_reservation_system(use_overbooking=False, use_weather_shift=False)
    jom_res = run_reservation_system(use_overbooking=True, use_weather_shift=True)

    return {
        "fcfs": fcfs_res,
        "naive_1to1": naive_res,
        "jomshuttle": jom_res,
    }


def aggregate(records: list[dict[str, float]]) -> dict[str, float]:
    keys = records[0].keys()
    return {k: round(statistics.mean(r[k] for r in records), 2) for k in keys}


def generate_svg(summary: dict[str, dict[str, dict[str, float]]], out_path: Path) -> None:
    """Generate a crisp, slide-ready 3-panel SVG comparing Traditional FCFS vs JomShuttle."""
    ov_fcfs = summary["overall"]["fcfs"]
    ov_jom = summary["overall"]["jomshuttle"]
    rain_naive = summary["heavy_rain"]["naive_1to1"]
    rain_jom = summary["heavy_rain"]["jomshuttle"]

    panels = [
        {
            "title": "Avg. Station Wait Time",
            "subtitle": "Lower is better (minutes)",
            "fcfs": ov_fcfs["avg_wait_min"],
            "jom": ov_jom["avg_wait_min"],
            "max_val": 30.0,
            "unit": " min",
            "delta": f"-{round((ov_fcfs['avg_wait_min'] - ov_jom['avg_wait_min']) / ov_fcfs['avg_wait_min'] * 100, 1)}%",
        },
        {
            "title": "Worst-Case Wait (P90)",
            "subtitle": "No more queuing 35+ min early",
            "fcfs": ov_fcfs["p90_wait_min"],
            "jom": ov_jom["p90_wait_min"],
            "max_val": 42.0,
            "unit": " min",
            "delta": f"-{round((ov_fcfs['p90_wait_min'] - ov_jom['p90_wait_min']) / ov_fcfs['p90_wait_min'] * 100, 1)}%",
        },
        {
            "title": "Stranded / Bumped Rate",
            "subtitle": "Missed target bus (%)",
            "fcfs": ov_fcfs["bump_rate_pct"],
            "jom": ov_jom["bump_rate_pct"],
            "max_val": 18.0,
            "unit": "%",
            "delta": f"-{round((ov_fcfs['bump_rate_pct'] - ov_jom['bump_rate_pct']) / max(0.1, ov_fcfs['bump_rate_pct']) * 100, 1)}%",
        },
    ]

    W, H = 980, 468
    lines = [
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" style="font-family: -apple-system, BlinkMacSystemFont, Segoe UI, Roboto, sans-serif; background: #ffffff;">',
        '  <rect width="100%" height="100%" fill="#ffffff" rx="12"/>',
        '  <text x="36" y="42" font-size="22" font-weight="700" fill="#0f172a">Traditional FCFS vs. JomShuttle</text>',
        f'  <text x="36" y="66" font-size="13" fill="#475569">Paired Monte-Carlo Simulation (N={N_DAYS} mornings · 175 commuters · Fixed 40-seat APU fleet · 20-min intervals)</text>',
        # Legend
        '  <rect x="665" y="26" width="14" height="14" rx="3" fill="#94a3b8"/>',
        '  <text x="685" y="38" font-size="13" font-weight="600" fill="#334155">Traditional FCFS</text>',
        '  <rect x="820" y="26" width="14" height="14" rx="3" fill="#2563eb"/>',
        '  <text x="840" y="38" font-size="13" font-weight="600" fill="#1e3a8a">JomShuttle</text>',
    ]

    panel_w = 290
    gap = 25
    start_x = 30
    base_y = 328
    chart_h = 175

    for idx, p in enumerate(panels):
        px = start_x + idx * (panel_w + gap)
        lines.append(f'  <rect x="{px}" y="88" width="{panel_w}" height="292" rx="10" fill="#f8fafc" stroke="#e2e8f0" stroke-width="1"/>')
        lines.append(f'  <text x="{px + panel_w/2}" y="116" text-anchor="middle" font-size="14.5" font-weight="700" fill="#0f172a">{p["title"]}</text>')
        lines.append(f'  <text x="{px + panel_w/2}" y="134" text-anchor="middle" font-size="11.5" fill="#64748b">{p["subtitle"]}</text>')

        # Baseline axis
        lines.append(f'  <line x1="{px + 28}" y1="{base_y}" x2="{px + panel_w - 28}" y2="{base_y}" stroke="#cbd5e1" stroke-width="1.5"/>')

        bar_w = 68
        fcfs_x = px + 58
        jom_x = px + 164

        h_fcfs = min(chart_h, max(5.0, (p["fcfs"] / p["max_val"]) * chart_h))
        h_jom = min(chart_h, max(5.0, (p["jom"] / p["max_val"]) * chart_h))

        # FCFS bar
        lines.append(f'  <rect x="{fcfs_x}" y="{base_y - h_fcfs:.1f}" width="{bar_w}" height="{h_fcfs:.1f}" rx="6" fill="#94a3b8"/>')
        lines.append(f'  <text x="{fcfs_x + bar_w/2}" y="{base_y - h_fcfs - 8:.1f}" text-anchor="middle" font-size="14" font-weight="700" fill="#475569">{p["fcfs"]:.1f}{p["unit"]}</text>')
        lines.append(f'  <text x="{fcfs_x + bar_w/2}" y="{base_y + 19}" text-anchor="middle" font-size="12" font-weight="600" fill="#64748b">FCFS</text>')

        # JomShuttle bar
        lines.append(f'  <rect x="{jom_x}" y="{base_y - h_jom:.1f}" width="{bar_w}" height="{h_jom:.1f}" rx="6" fill="#2563eb"/>')
        lines.append(f'  <text x="{jom_x + bar_w/2}" y="{base_y - h_jom - 8:.1f}" text-anchor="middle" font-size="14" font-weight="700" fill="#1d4ed8">{p["jom"]:.1f}{p["unit"]}</text>')
        lines.append(f'  <text x="{jom_x + bar_w/2}" y="{base_y + 19}" text-anchor="middle" font-size="12" font-weight="600" fill="#1e3a8a">JomShuttle</text>')

        # Delta badge
        lines.append(f'  <rect x="{px + panel_w/2 - 44}" y="352" width="88" height="22" rx="11" fill="#dcfce7"/>')
        lines.append(f'  <text x="{px + panel_w/2}" y="367" text-anchor="middle" font-size="12" font-weight="700" fill="#166534">{p["delta"]}</text>')

    # Bottom callout bar
    lines.append('  <rect x="30" y="392" width="920" height="36" rx="8" fill="#eff6ff" stroke="#bfdbfe" stroke-width="1"/>')
    lines.append(
        f'  <text x="490" y="414" text-anchor="middle" font-size="12.5" font-weight="600" fill="#1e40af">'
        f'On-Time Class Arrival: {ov_fcfs["ontime_rate_pct"]:.1f}% → {ov_jom["ontime_rate_pct"]:.1f}% (+{ov_jom["ontime_rate_pct"] - ov_fcfs["ontime_rate_pct"]:.1f} pp)  |  '
        f'Heavy Rain vs. Naive 1:1 Cap: {rain_naive["ontime_rate_pct"]:.1f}% → {rain_jom["ontime_rate_pct"]:.1f}% (+{rain_jom["ontime_rate_pct"] - rain_naive["ontime_rate_pct"]:.1f} pp)'
        f'</text>'
    )
    lines.append(
        f'  <text x="490" y="451" text-anchor="middle" font-size="11.5" fill="#64748b">'
        f'Reproducible: python ml/simulate_ab_comparison.py (seed={SEED}, paired N={N_DAYS}) · github.com/yuanhong1391/JomShuttle'
        f'</text>'
    )
    lines.append('</svg>')
    out_path.write_text("\n".join(lines), encoding="utf-8")


def main() -> None:
    rng = random.Random(SEED)
    buckets: dict[str, dict[str, list[dict[str, float]]]] = {
        "overall": {"fcfs": [], "naive_1to1": [], "jomshuttle": []},
        "clear": {"fcfs": [], "naive_1to1": [], "jomshuttle": []},
        "heavy_rain": {"fcfs": [], "naive_1to1": [], "jomshuttle": []},
    }

    for day_idx in range(N_DAYS):
        # 25% rainy mornings (typical KL monsoon frequency)
        is_rain = (day_idx % 4 == 0)
        res = simulate_day(rng, is_rain=is_rain)
        weather_key = "heavy_rain" if is_rain else "clear"
        for group in ("fcfs", "naive_1to1", "jomshuttle"):
            buckets["overall"][group].append(res[group])
            buckets[weather_key][group].append(res[group])

    summary = {
        scenario: {group: aggregate(vals) for group, vals in groups.items()}
        for scenario, groups in buckets.items()
    }

    out_dir = Path(__file__).parent
    (out_dir / "ab_comparison_summary.json").write_text(
        json.dumps(summary, indent=2), encoding="utf-8"
    )

    with (out_dir / "ab_comparison_summary.csv").open("w", newline="", encoding="utf-8") as f:
        writer = csv.writer(f)
        writer.writerow([
            "scenario", "group", "avg_wait_min", "p90_wait_min",
            "ontime_rate_pct", "bump_rate_pct", "seat_util_pct", "wasted_empty_seats_pct",
        ])
        for scenario, groups in summary.items():
            for group, m in groups.items():
                writer.writerow([
                    scenario, group, m["avg_wait_min"], m["p90_wait_min"],
                    m["ontime_rate_pct"], m["bump_rate_pct"],
                    m["seat_util_pct"], m["wasted_empty_seats_pct"],
                ])

    generate_svg(summary, out_dir / "ab_comparison.svg")

    print("=== PAIRED SIMULATION SUMMARY (N=500 mornings, 175 commuters, fixed 40-seat fleet) ===")
    for scenario in ("overall", "clear", "heavy_rain"):
        print(f"\n--- Scenario: {scenario.upper()} ---")
        for group in ("fcfs", "naive_1to1", "jomshuttle"):
            m = summary[scenario][group]
            print(
                f"  {group:10s} | Wait: {m['avg_wait_min']:5.1f}m (P90 {m['p90_wait_min']:5.1f}m) "
                f"| On-time: {m['ontime_rate_pct']:5.1f}% "
                f"| Bumped: {m['bump_rate_pct']:4.1f}% "
                f"| Peak Seat Util: {m['seat_util_pct']:5.1f}%"
            )


if __name__ == "__main__":
    main()

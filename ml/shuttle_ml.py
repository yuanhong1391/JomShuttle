"""
Shuttle AI/ML core module
1) Generate 2,000 synthetic shuttle records
2) Train Random Forest: no-show (classification) + delay (regression)
3) Slot allocation function (overbooking by predicted no-show, buffer by predicted delay)
4) Export Baseline vs AI MAE comparison for slides

Run:  python shuttle_ml.py
Outputs (./output): shuttle_records.csv, mae_comparison.csv, mae_comparison.json,
                    mae_comparison.png, allocation_demo.csv
"""
import json
import os

import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestClassifier, RandomForestRegressor
from sklearn.metrics import mean_absolute_error
from sklearn.model_selection import train_test_split

SEED = 42
N = 2000
OUT = "output"
FEATURES = ["route", "hour", "day_of_week", "is_peak", "rain", "lead_time_days",
            "party_size", "prepaid", "past_no_show_rate", "traffic_index"]


# ----------------------------------------------------------------- 1. data
def generate_data(n=N, seed=SEED):
    rng = np.random.default_rng(seed)
    df = pd.DataFrame({
        "record_id": np.arange(1, n + 1),
        "route": rng.integers(0, 4, n),                 # 4 routes (0..3)
        "hour": rng.choice(np.arange(6, 23), n),
        "day_of_week": rng.integers(0, 7, n),           # 0 = Mon
        "rain": rng.binomial(1, 0.25, n),
        "lead_time_days": rng.integers(0, 15, n),
        "party_size": rng.integers(1, 6, n),
        "prepaid": rng.binomial(1, 0.6, n),
        "past_no_show_rate": np.clip(rng.beta(1.5, 12, n), 0, 1),
    })
    df["is_peak"] = (df.hour.isin([7, 8, 9, 17, 18, 19])).astype(int)
    df["traffic_index"] = np.clip(
        0.3 + 0.4 * df.is_peak + 0.15 * df.rain + rng.normal(0, 0.1, n), 0, 1)

    # no-show: higher with long lead time, not prepaid, bad history, rain
    logit = (-2.8 + 0.18 * df.lead_time_days - 1.4 * df.prepaid
             + 9.0 * df.past_no_show_rate + 0.9 * df.rain
             - 0.6 * df.is_peak + rng.normal(0, 0.3, n))
    df["no_show"] = rng.binomial(1, 1 / (1 + np.exp(-logit)))

    # delay (minutes): traffic, rain, peak, route 2 is slower, + noise, >= 0
    delay = (0.5 + 4.0 * df.traffic_index + 2.0 * df.rain + 1.5 * df.is_peak
             + 1.0 * (df.route == 2) + 0.2 * df.party_size
             + rng.gamma(1.5, 0.8, n) - 1.2)
    df["delay_min"] = np.clip(delay, 0, None).round(1)
    return df


# ---------------------------------------------------------------- 2. models
def train_models(df, seed=SEED):
    X, y_ns, y_dl = df[FEATURES], df["no_show"], df["delay_min"]
    Xtr, Xte, ns_tr, ns_te, dl_tr, dl_te = train_test_split(
        X, y_ns, y_dl, test_size=0.25, random_state=seed, stratify=y_ns)

    clf = RandomForestClassifier(n_estimators=300, min_samples_leaf=5,
                                 random_state=seed, n_jobs=-1).fit(Xtr, ns_tr)
    reg = RandomForestRegressor(n_estimators=300, min_samples_leaf=3,
                                random_state=seed, n_jobs=-1).fit(Xtr, dl_tr)

    # ---- Baseline vs AI
    # Baseline = what a no-AI operator does: use the historical average
    base_ns = np.full(len(Xte), ns_tr.mean())
    base_dl = np.full(len(Xte), dl_tr.mean())
    ai_ns = clf.predict_proba(Xte)[:, 1]
    ai_dl = reg.predict(Xte)

    res = {"delay_mae_min": (mean_absolute_error(dl_te, base_dl),
                             mean_absolute_error(dl_te, ai_dl)),
           "noshow_prob_mae": (mean_absolute_error(ns_te, base_ns),
                               mean_absolute_error(ns_te, ai_ns))}

    # slot-level: group test bookings by slot (route + departure hour)
    te = Xte.copy()
    te["no_show"], te["ai_p"], te["base_p"] = ns_te.values, ai_ns, base_ns
    te["slot"] = te["route"] * 100 + te["hour"]   # a slot = route + departure hour
    g = te.groupby("slot").agg(actual=("no_show", "sum"),
                               ai=("ai_p", "sum"), base=("base_p", "sum"))
    res["slot_noshow_count_mae"] = (mean_absolute_error(g.actual, g.base),
                                    mean_absolute_error(g.actual, g.ai))
    return clf, reg, res, (Xte, ns_te, dl_te)


def export_metrics(res):
    rows = []
    labels = {"delay_mae_min": "Delay prediction MAE (minutes)",
              "noshow_prob_mae": "No-show prediction MAE (per booking)",
              "slot_noshow_count_mae": "No-show count per slot MAE (passengers)"}
    for k, (b, a) in res.items():
        rows.append({"metric": labels[k], "baseline_MAE": round(b, 3),
                     "AI_MAE": round(a, 3),
                     "improvement_pct": round((b - a) / b * 100, 1)})
    out = pd.DataFrame(rows)
    out.to_csv(f"{OUT}/mae_comparison.csv", index=False)
    out.to_json(f"{OUT}/mae_comparison.json", orient="records", indent=2)

    try:  # slide-ready chart
        import matplotlib
        matplotlib.use("Agg")
        import matplotlib.pyplot as plt
        fig, ax = plt.subplots(figsize=(8, 4.5))
        x = np.arange(len(out)); w = 0.35
        ax.bar(x - w / 2, out.baseline_MAE, w, label="Baseline", color="#9aa5b1")
        ax.bar(x + w / 2, out.AI_MAE, w, label="AI (Random Forest)", color="#2f6fed")
        ax.set_xticks(x)
        ax.set_xticklabels(["Delay\n(min)", "No-show\n(per booking)", "No-show\n(per slot)"])
        ax.set_ylabel("MAE (lower is better)")
        ax.set_title("Baseline vs AI: MAE comparison")
        for i, r in out.iterrows():
            ax.text(i + w / 2, r.AI_MAE, f"-{r.improvement_pct}%", ha="center", va="bottom", fontsize=9)
        ax.legend(); plt.tight_layout()
        plt.savefig(f"{OUT}/mae_comparison.png", dpi=200)
    except ImportError:
        pass
    return out


# ------------------------------------------------- 3. slot allocation
def allocate_slots(bookings, slots, clf, reg, max_overbook_risk=0.10, seed=SEED):
    """
    Assign bookings to shuttle slots.

    bookings : DataFrame with FEATURES + 'record_id' + 'preferred_slot'
    slots    : dict {slot_id: seat_capacity}
    clf, reg : trained no-show classifier / delay regressor

    Logic
      - p_no_show per booking from clf; delay per booking from reg.
      - Fill a slot until the expected number of passengers who actually show up
        reaches capacity, while P(show-ups > capacity) stays <= max_overbook_risk
        (Monte-Carlo estimate) -> controlled overbooking.
      - Bookings that do not fit go to the next slot (waitlist if none left).
      - 'buffer_min' = predicted slot delay (mean of passengers) rounded up,
        used to pad the departure window.
    Returns DataFrame: record_id, slot_id, p_no_show, pred_delay_min, status
    """
    rng = np.random.default_rng(seed)
    b = bookings.copy()
    b["p_no_show"] = clf.predict_proba(b[FEATURES])[:, 1]
    b["pred_delay_min"] = reg.predict(b[FEATURES])
    b = b.sort_values("p_no_show")            # reliable passengers first

    def overflow_risk(p_list, cap, sims=2000):
        if not p_list:
            return 0.0
        shows = (rng.random((sims, len(p_list))) > np.array(p_list)).sum(axis=1)
        return float((shows > cap).mean())

    slot_ids = list(slots)
    assigned = {s: [] for s in slot_ids}
    rows = []
    for _, r in b.iterrows():
        order = [r.preferred_slot] + [s for s in slot_ids if s != r.preferred_slot]
        placed = None
        for s in order:
            trial = [p for _, p in assigned[s]] + [r.p_no_show]
            if overflow_risk(trial, slots[s]) <= max_overbook_risk:
                assigned[s].append((r.record_id, r.p_no_show))
                placed = s
                break
        rows.append({"record_id": r.record_id, "slot_id": placed,
                     "p_no_show": round(r.p_no_show, 3),
                     "pred_delay_min": round(r.pred_delay_min, 1),
                     "status": "confirmed" if placed is not None else "waitlist"})
    return pd.DataFrame(rows)



# ------------------------------------------- 4. frontend predictions JSON
DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri"]
CAPACITY = 40
SLOTS = {  # direction -> list of (HH:MM, hour) every 20 min
    "to_campus": [(f"{h:02d}:{m:02d}", h) for h in range(7, 11) for m in (0, 20, 40)],
    "return_home": [(f"{h:02d}:{m:02d}", h) for h in range(15, 19) for m in (0, 20, 40)],
}


def export_predictions(clf, reg, df):
    """One prediction per (day, direction, slot) for the frontend (src/data/predictions.json)."""
    avg = df[["lead_time_days", "party_size", "prepaid", "past_no_show_rate"]].mean()
    rows = []
    for di, day in enumerate(DAYS):
        for direction, slots in SLOTS.items():
            for hhmm, hour in slots:
                peak = int(hour in (7, 8, 9, 17, 18, 19))
                out = {"day": day, "direction": direction, "slot": hhmm,
                       "capacity": CAPACITY}
                for tag, rain in (("dry", 0), ("rain", 1)):
                    x = pd.DataFrame([{
                        "route": 0, "hour": hour, "day_of_week": di, "is_peak": peak,
                        "rain": rain, "lead_time_days": avg.lead_time_days,
                        "party_size": avg.party_size, "prepaid": avg.prepaid,
                        "past_no_show_rate": avg.past_no_show_rate,
                        "traffic_index": min(1, 0.3 + 0.4 * peak + 0.15 * rain)}])[FEATURES]
                    out[f"noShowRate_{tag}"] = round(float(clf.predict_proba(x)[0, 1]), 3)
                    out[f"delayMin_{tag}"] = round(float(reg.predict(x)[0]), 1)
                rows.append(out)
    with open(f"{OUT}/predictions.json", "w") as f:
        json.dump(rows, f, indent=1)
    return rows


# ---------------------------------------------------------------- main
if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    df = generate_data()
    df.to_csv(f"{OUT}/shuttle_records.csv", index=False)
    print(f"Generated {len(df)} records | no-show rate {df.no_show.mean():.1%} "
          f"| mean delay {df.delay_min.mean():.1f} min")

    clf, reg, res, (Xte, _, _) = train_models(df)
    table = export_metrics(res)
    print("\n=== Baseline vs AI MAE ===")
    print(table.to_string(index=False))

    preds = export_predictions(clf, reg, df)
    print(f"\nExported {len(preds)} slot predictions -> {OUT}/predictions.json")

    # demo: allocate 40 bookings into 4 slots of 8 seats
    demo = Xte.head(40).copy()
    demo["record_id"] = np.arange(len(demo))
    demo["preferred_slot"] = np.arange(len(demo)) % 4
    alloc = allocate_slots(demo, {0: 8, 1: 8, 2: 8, 3: 8}, clf, reg)
    alloc.to_csv(f"{OUT}/allocation_demo.csv", index=False)
    print("\n=== Slot allocation demo (40 bookings, 4 slots x 8 seats) ===")
    print(alloc.groupby("slot_id", dropna=False).size().rename("bookings_assigned"))
    print("waitlist:", (alloc.status == "waitlist").sum())

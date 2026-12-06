import sqlite3
import tempfile
import unittest
from contextlib import closing
from pathlib import Path

from fastapi.testclient import TestClient

from backend.allocator import allocate_slot
from backend.main import create_app


class BackendApiTests(unittest.TestCase):
    def setUp(self) -> None:
        self.temporary_directory = tempfile.TemporaryDirectory()
        database_path = Path(self.temporary_directory.name) / "test.sqlite3"
        self.client = TestClient(create_app(database_path))
        self.database_path = database_path

    def tearDown(self) -> None:
        self.client.close()
        self.temporary_directory.cleanup()

    def test_seeded_login_schedule_and_four_table_schema(self) -> None:
        login = self.client.post(
            "/api/auth/login", json={"id": "s001", "password": "ignored"}
        )
        self.assertEqual(login.status_code, 200)
        self.assertEqual(login.json()["reliabilityScore"], 98)

        schedule = self.client.get("/api/schedule/S001")
        self.assertEqual(schedule.status_code, 200)
        self.assertEqual(schedule.json()["Mon"]["earliest"], "08:30 AM")

        with closing(sqlite3.connect(self.database_path)) as connection:
            table_names = {
                row[0]
                for row in connection.execute(
                    "SELECT name FROM sqlite_master "
                    "WHERE type = 'table' AND name NOT LIKE 'sqlite_%'"
                )
            }
        self.assertEqual(
            table_names,
            {"users", "schedules", "shuttles", "reservations", "carpool_splits"},
        )

    def test_confirm_custom_replace_and_release_keep_occupancy_consistent(self) -> None:
        confirmed = self.client.post(
            "/api/rsvp/confirm",
            json={"userId": "S001", "direction": "toCampus"},
        )
        self.assertEqual(confirmed.status_code, 200)
        self.assertEqual(confirmed.json()["assignedSlot"], "08:00 AM")

        custom = self.client.post(
            "/api/pass/custom",
            json={
                "userId": "S001",
                "direction": "toCampus",
                "newTime": "09:00 AM",
            },
        )
        self.assertEqual(custom.status_code, 200)
        self.assertEqual(custom.json()["seatStatus"], "standard")
        self.assertEqual(custom.json()["assignedSlot"], "09:00 AM")

        released = self.client.post(
            "/api/pass/release",
            json={"userId": "S001", "direction": "toCampus"},
        )
        self.assertEqual(released.status_code, 200)
        self.assertEqual(released.json()["status"], "released")

        state = self.client.get("/api/pass/S001").json()["toCampus"]
        self.assertEqual(state["status"], "released")
        with closing(sqlite3.connect(self.database_path)) as connection:
            old_slot_count = connection.execute(
                "SELECT booked_count FROM shuttles WHERE slot_time = '08:00 AM'"
            ).fetchone()[0]
            custom_slot_count = connection.execute(
                "SELECT booked_count FROM shuttles WHERE slot_time = '09:00 AM'"
            ).fetchone()[0]
        # S008 was Standby #1 on 08:00 AM and gets auto-promoted when S001 switches slots
        self.assertEqual(old_slot_count, 40)
        self.assertEqual(custom_slot_count, 0)

    def test_no_show_updates_reliability_once_and_checkin_is_authoritative(self) -> None:
        self.client.post(
            "/api/rsvp/confirm",
            json={"userId": "S001", "direction": "toCampus"},
        )
        payload = {"userId": "S001", "direction": "toCampus"}
        first = self.client.post("/api/checkin/noshow", json=payload)
        second = self.client.post("/api/checkin/noshow", json=payload)

        self.assertEqual(first.status_code, 200)
        self.assertEqual(first.json()["reliabilityScore"], 88)
        self.assertEqual(second.json()["reliabilityScore"], 88)
        live = self.client.get(
            "/api/shuttle/live/08:00%20AM",
            params={"studentId": "S001", "direction": "toCampus"},
        )
        self.assertEqual(live.json()["boardingStatus"], "no_show")

    def test_full_custom_slot_is_standby_and_cannot_board(self) -> None:
        with closing(sqlite3.connect(self.database_path)) as connection:
            with connection:
                connection.execute(
                    "UPDATE shuttles SET booked_count = capacity "
                    "WHERE slot_time = '07:40 AM'"
                )

        custom = self.client.post(
            "/api/pass/custom",
            json={
                "userId": "S001",
                "direction": "toCampus",
                "newTime": "07:40 AM",
            },
        )
        self.assertEqual(custom.status_code, 200)
        self.assertEqual(custom.json()["seatStatus"], "full_standby")

        tap = self.client.post(
            "/api/checkin/tap",
            json={"userId": "S001", "direction": "toCampus"},
        )
        self.assertEqual(tap.status_code, 409)

    def test_admin_dispatch_is_idempotent_and_registration_is_pending(self) -> None:
        initial = self.client.get("/api/admin/dashboard").json()
        dispatch = self.client.post("/api/admin/dispatch")
        self.assertEqual(dispatch.status_code, 200)
        self.client.post("/api/admin/dispatch")

        dashboard = self.client.get("/api/admin/dashboard").json()
        self.assertEqual(
            dashboard["kpis"]["totalSeats"],
            initial["kpis"]["totalSeats"] + 40,
        )
        self.assertEqual(
            sum(row["name"] == "Shuttle #04 Extra" for row in dashboard["fleetList"]),
            1,
        )

        registered = self.client.post(
            "/api/admin/students",
            json={"id": "tp1234", "name": "  New Student  "},
        )
        self.assertEqual(registered.status_code, 200)
        self.assertEqual(registered.json()["newStudent"]["portalStatus"], "pending")
        self.assertEqual(
            self.client.get("/api/schedule/TP1234").json()["Mon"]["earliest"],
            None,
        )
        blocked_rsvp = self.client.post(
            "/api/rsvp/confirm",
            json={"userId": "TP1234", "direction": "toCampus"},
        )
        self.assertEqual(blocked_rsvp.status_code, 409)

    def test_ai_slots_endpoint_returns_12_slots_with_peak_full_and_tight_capacity(self) -> None:
        slots_resp = self.client.get(
            "/api/shuttle/slots", params={"direction": "toCampus"}
        )
        self.assertEqual(slots_resp.status_code, 200)
        slots = slots_resp.json()
        self.assertEqual(len(slots), 12)
        by_time = {item["slotTime"]: item for item in slots}
        self.assertEqual(by_time["07:20 AM"]["seatsLeft"], 4)
        self.assertEqual(by_time["07:40 AM"]["seatsLeft"], 2)
        self.assertTrue(by_time["08:00 AM"]["isFull"])
        self.assertEqual(by_time["08:00 AM"]["seatsLeft"], 0)
        self.assertEqual(by_time["09:20 AM"]["seatsLeft"], 5)
        self.assertEqual(by_time["09:40 AM"]["seatsLeft"], 2)
        self.assertTrue(by_time["10:00 AM"]["isFull"])
        self.assertEqual(by_time["10:20 AM"]["seatsLeft"], 8)

        standby = self.client.post(
            "/api/pass/custom",
            json={"userId": "S002", "direction": "toCampus", "newTime": "10:00 AM"},
        )
        self.assertEqual(standby.status_code, 200)
        self.assertEqual(standby.json()["seatStatus"], "full_standby")
        self.assertIn("predicted no-show rate", standby.json()["aiReason"])

    def test_allocator_picks_latest_on_time_slot_for_1030_and_1000_classes(self) -> None:
        slot_1030 = allocate_slot("10:30 AM", "toCampus", 92, 0, day="Tue")
        self.assertEqual(slot_1030["assignedSlot"], "10:00 AM")

        slot_1000 = allocate_slot("10:00 AM", "toCampus", 92, 0, day="Mon")
        self.assertEqual(slot_1000["assignedSlot"], "09:20 AM")

        slot_0830 = allocate_slot("08:30 AM", "toCampus", 98, 0, day="Mon")
        self.assertEqual(slot_0830["assignedSlot"], "08:00 AM")

        fallback_0830 = allocate_slot(
            "08:30 AM", "toCampus", 98, 0, day="Mon", full_slots={"08:00 AM"}
        )
        self.assertEqual(fallback_0830["assignedSlot"], "07:40 AM")

    def test_rain_toggle_changes_predictions_and_admin_ai_metrics(self) -> None:
        dry_pass = self.client.get("/api/pass/S002", params={"rain": "false"}).json()["toCampus"]
        rain_pass = self.client.get("/api/pass/S002", params={"rain": "true"}).json()["toCampus"]
        self.assertNotEqual(dry_pass["predictedBoardingTime"], rain_pass["predictedBoardingTime"])
        self.assertIn("Rainy peak", rain_pass["aiReason"])
        self.assertNotEqual(dry_pass["aiReason"], rain_pass["aiReason"])

        dry_dash = self.client.get("/api/admin/dashboard", params={"rain": "false"}).json()
        rain_dash = self.client.get("/api/admin/dashboard", params={"rain": "true"}).json()
        self.assertEqual(dry_dash["aiMetrics"]["delayMaeReduction"], 55.3)
        self.assertEqual(dry_dash["aiMetrics"]["noShowMaeReduction"], 17.6)
        self.assertGreater(
            rain_dash["aiMetrics"]["peakNoShowPct"],
            dry_dash["aiMetrics"]["peakNoShowPct"],
        )
        self.assertGreater(
            rain_dash["aiMetrics"]["standbyBufferSeats"],
            dry_dash["aiMetrics"]["standbyBufferSeats"],
        )

    def test_carpool_split_join_dynamic_fare_and_auto_releases_bus_seat(self) -> None:
        splits_dry = self.client.get("/api/carpool/splits", params={"rain": "false"}).json()
        splits_rain = self.client.get("/api/carpool/splits", params={"rain": "true"}).json()
        self.assertEqual(len(splits_dry), 2)
        self.assertEqual(splits_dry[0]["currentPax"], 1)
        self.assertEqual(splits_dry[0]["minPax"], 2)
        self.assertEqual(splits_dry[0]["status"], "waiting")
        self.assertGreater(
            splits_rain[0]["estimatedTimeSavedMins"],
            splits_dry[0]["estimatedTimeSavedMins"],
        )

        # S001 confirms morning shuttle (08:00 AM, 36 -> 37), then joins Grab Split #1
        self.client.post("/api/rsvp/confirm", json={"userId": "S001", "direction": "toCampus"})
        joined = self.client.post(
            f"/api/carpool/splits/{splits_dry[0]['id']}/join",
            json={"userId": "S001", "rain": False},
        )
        self.assertEqual(joined.status_code, 200)
        body = joined.json()
        self.assertEqual(body["split"]["currentPax"], 2)
        self.assertEqual(body["split"]["status"], "ready")
        self.assertEqual(body["split"]["currentPerPax"], 5.0)
        self.assertEqual(body["autoReleasedSlot"], "08:00 AM")

        # Bus seat returned to 36 and reliability score stays 98 (0 penalty)
        pass_state = self.client.get("/api/pass/S001").json()["toCampus"]
        self.assertEqual(pass_state["status"], "released")
        login_after = self.client.post("/api/auth/login", json={"id": "S001"}).json()
        self.assertEqual(login_after["reliabilityScore"], 98)

        # Already in Split #1 -> cannot join Split #2 or start another split
        double_join = self.client.post(
            f"/api/carpool/splits/{splits_dry[1]['id']}/join",
            json={"userId": "S001", "rain": False},
        )
        self.assertEqual(double_join.status_code, 409)
        double_create = self.client.post(
            "/api/carpool/splits",
            json={"userId": "S001", "totalFare": 10.0, "minPax": 2},
        )
        self.assertEqual(double_create.status_code, 409)
        with closing(sqlite3.connect(self.database_path)) as connection:
            booked = connection.execute(
                "SELECT booked_count FROM shuttles WHERE slot_time = '08:00 AM'"
            ).fetchone()[0]
        # S008 (Standby #1 on 08:00 AM) auto-promoted when S001 joined Grab Split
        self.assertEqual(booked, 40)
        s008_pass = self.client.get("/api/pass/S008").json()["toCampus"]
        self.assertEqual(s008_pass["status"], "confirmed")
        self.assertNotEqual(s008_pass["seatStatus"], "full_standby")
        self.assertTrue(s008_pass["promotedFromStandby"])

        # Creating a new split works cleanly
        created = self.client.post(
            "/api/carpool/splits",
            json={
                "userId": "S002",
                "totalFare": 12.0,
                "minPax": 3,
                "leavingInMins": 5,
                "pickupPoint": "LRT Bukit Jalil Exit B",
            },
        )
        self.assertEqual(created.status_code, 200)
        created_split = created.json()["split"]
        self.assertEqual(created_split["fullPerPax"], 3.0)

        # Host cancelling their own split deletes it completely
        cancelled = self.client.post(
            f"/api/carpool/splits/{created_split['id']}/leave",
            json={"userId": "S002", "rain": False},
        )
        self.assertEqual(cancelled.status_code, 200)
        self.assertTrue(cancelled.json()["deleted"])
        remaining_ids = [
            item["id"] for item in self.client.get("/api/carpool/splits").json()
        ]
        self.assertNotIn(created_split["id"], remaining_ids)

    def test_carpool_ready_keeps_accepting_riders_until_depart_locks_fare_and_tracks_paid(self) -> None:
        splits = self.client.get("/api/carpool/splits").json()
        split_id = splits[0]["id"]  # S003 host, minPax=2

        # S001 joins -> 2/4 Ready to Go (RM 5.00/pax), still open for 3rd rider
        r2 = self.client.post(
            f"/api/carpool/splits/{split_id}/join", json={"userId": "S001"}
        ).json()["split"]
        self.assertEqual(r2["status"], "ready")
        self.assertEqual(r2["currentPerPax"], 5.0)

        # S002 joins -> 3/4 still Ready to Go, fare drops to RM 3.33/pax
        r3 = self.client.post(
            f"/api/carpool/splits/{split_id}/join", json={"userId": "S002"}
        ).json()["split"]
        self.assertEqual(r3["currentPax"], 3)
        self.assertEqual(r3["currentPerPax"], 3.33)

        # Non-host cannot depart (403)
        forbidden = self.client.post(
            f"/api/carpool/splits/{split_id}/depart", json={"userId": "S001"}
        )
        self.assertEqual(forbidden.status_code, 403)

        # Host (S003) marks departed -> locks fare at 3 pax, blocks 4th rider (409)
        departed = self.client.post(
            f"/api/carpool/splits/{split_id}/depart", json={"userId": "S003"}
        )
        self.assertEqual(departed.status_code, 200)
        self.assertEqual(departed.json()["split"]["status"], "departed")
        self.assertEqual(departed.json()["split"]["paidCount"], 0)
        self.assertEqual(departed.json()["split"]["coRiderCount"], 2)

        late_join = self.client.post(
            f"/api/carpool/splits/{split_id}/join", json={"userId": "S007"}
        )
        self.assertEqual(late_join.status_code, 409)

        # Co-rider cannot mark self paid or close a departed trip (403)
        rider_paid = self.client.post(
            f"/api/carpool/splits/{split_id}/toggle-paid",
            json={"userId": "S001", "targetUserId": "S001"},
        )
        self.assertEqual(rider_paid.status_code, 403)
        rider_leave = self.client.post(
            f"/api/carpool/splits/{split_id}/leave",
            json={"userId": "S001"},
        )
        self.assertEqual(rider_leave.status_code, 403)

        # Only host (S003) can confirm payments and complete/close the trip
        paid1 = self.client.post(
            f"/api/carpool/splits/{split_id}/toggle-paid",
            json={"userId": "S003", "targetUserId": "S001"},
        ).json()["split"]
        self.assertEqual(paid1["paidCount"], 1)

        paid2 = self.client.post(
            f"/api/carpool/splits/{split_id}/toggle-paid",
            json={"userId": "S003", "targetUserId": "S002"},
        ).json()["split"]
        self.assertEqual(paid2["paidCount"], 2)

        closed = self.client.post(
            f"/api/carpool/splits/{split_id}/leave",
            json={"userId": "S003"},
        )
        self.assertEqual(closed.status_code, 200)
        self.assertTrue(closed.json()["deleted"])

    def test_releasing_seat_auto_promotes_first_standby_rider(self) -> None:
        # Fill 07:40 AM (starts at 38/40): S001 and S002 take last 2 seats -> 40/40
        self.client.post(
            "/api/pass/custom",
            json={"userId": "S001", "direction": "toCampus", "newTime": "07:40 AM"},
        )
        self.client.post(
            "/api/pass/custom",
            json={"userId": "S002", "direction": "toCampus", "newTime": "07:40 AM"},
        )
        # S003 joins 07:40 AM -> full_standby
        standby_resp = self.client.post(
            "/api/pass/custom",
            json={"userId": "S003", "direction": "toCampus", "newTime": "07:40 AM"},
        )
        self.assertEqual(standby_resp.json()["seatStatus"], "full_standby")

        # S001 releases seat -> S003 auto-promoted to confirmed seat, bus stays 40/40
        self.client.post(
            "/api/pass/release",
            json={"userId": "S001", "direction": "toCampus"},
        )
        promoted = self.client.get("/api/pass/S003").json()["toCampus"]
        self.assertEqual(promoted["status"], "confirmed")
        self.assertNotEqual(promoted["seatStatus"], "full_standby")
        self.assertTrue(promoted["promotedFromStandby"])
        with closing(sqlite3.connect(self.database_path)) as connection:
            booked = connection.execute(
                "SELECT booked_count FROM shuttles WHERE slot_time = '07:40 AM'"
            ).fetchone()[0]
        self.assertEqual(booked, 40)

    def test_fast_forward_departure_upgrades_standby_to_next_slot_priority(self) -> None:
        # 10:30 group is pre-seeded: S009 (Priority) + S010 (Standby #1) on full 10:00 AM
        before_s010 = self.client.get("/api/pass/S010").json()["toCampus"]
        self.assertEqual(before_s010["assignedSlot"], "10:00 AM")
        self.assertEqual(before_s010["seatStatus"], "full_standby")

        # Trigger fast-forward departure on 10:00 AM -> upgrades S010 to 10:20 AM Priority
        ff = self.client.post(
            "/api/demo/fast-forward-departure",
            json={"slot": "10:00 AM", "direction": "toCampus"},
        )
        self.assertEqual(ff.status_code, 200)
        self.assertEqual(ff.json()["nextSlot"], "10:20 AM")
        self.assertEqual(ff.json()["promotedCount"], 1)

        upgraded = self.client.get("/api/pass/S010").json()["toCampus"]
        self.assertEqual(upgraded["status"], "confirmed")
        self.assertEqual(upgraded["assignedSlot"], "10:20 AM")
        self.assertEqual(upgraded["seatStatus"], "priority")
        self.assertTrue(upgraded["promotedFromStandby"])

        # 08:00 AM group (S008 Standby) remains untouched by 10:00 AM fast-forward
        s008_still_standby = self.client.get("/api/pass/S008").json()["toCampus"]
        self.assertEqual(s008_still_standby["assignedSlot"], "08:00 AM")
        self.assertEqual(s008_still_standby["seatStatus"], "full_standby")


if __name__ == "__main__":
    unittest.main()

from contextlib import contextmanager
from datetime import date, datetime, timedelta, timezone
import json
import os
from pathlib import Path
import sqlite3
from typing import Generator, Literal

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from .allocator import (
    allocate_custom_slot,
    allocate_slot,
    get_ai_metrics,
    get_direction_slots,
)


Direction = Literal["toCampus", "returnHome"]
WEEKDAYS = ("Mon", "Tue", "Wed", "Thu", "Fri")
TIME_FORMAT = "%I:%M %p"
DATABASE_PATH = Path(
    os.environ.get("JOMSHUTTLE_DATABASE", Path(__file__).with_name("jomshuttle.sqlite3"))
)

SEED_USERS = (
    ("S001", "Aiman Hakim", "student", 98, "synced", 0),
    ("S002", "Mei Ling Tan", "student", 92, "synced", 0),
    ("S003", "Nurul Izzah Azman", "student", 99, "synced", 0),
    ("S004", "Kavitha Subramaniam", "student", 95, "synced", 0),
    ("S005", "Jason Lim Wei Jie", "student", 82, "synced", 1),
    ("S006", "Muhammad Danial Haikal", "student", 64, "synced", 3),
    ("S007", "Priya Nair", "student", 100, "pending", 0),
    ("S008", "Farah Nadia", "student", 96, "synced", 0),
    ("S009", "Darren Tan", "student", 97, "synced", 0),
    ("S010", "Siti Aisyah", "student", 94, "synced", 0),
    ("ADMIN01", "University Transport Admin", "admin", 100, "synced", 0),
)
SEED_SCHEDULES = {
    "S001": {
        "Mon": ("08:30 AM", "04:30 PM"),
        "Tue": ("08:30 AM", "05:00 PM"),
        "Wed": ("09:00 AM", "03:30 PM"),
        "Thu": ("08:30 AM", "04:30 PM"),
        "Fri": ("08:30 AM", "01:00 PM"),
    },
    "S002": {
        "Mon": ("10:00 AM", "03:00 PM"),
        "Tue": ("10:30 AM", "04:00 PM"),
        "Wed": ("10:00 AM", "02:30 PM"),
        "Thu": ("11:00 AM", "04:30 PM"),
        "Fri": ("10:00 AM", "01:30 PM"),
    },
    "S003": {
        "Mon": ("08:30 AM", "04:30 PM"),
        "Tue": ("09:00 AM", "04:00 PM"),
        "Wed": ("08:30 AM", "03:30 PM"),
        "Thu": ("09:00 AM", "05:00 PM"),
        "Fri": ("08:30 AM", "12:30 PM"),
    },
    "S004": {
        "Mon": ("09:00 AM", "05:00 PM"),
        "Tue": ("09:30 AM", "04:30 PM"),
        "Wed": ("09:00 AM", "04:00 PM"),
        "Thu": ("10:00 AM", "05:00 PM"),
        "Fri": ("09:00 AM", "01:00 PM"),
    },
    "S005": {
        "Mon": ("10:00 AM", "04:00 PM"),
        "Tue": ("10:30 AM", "04:30 PM"),
        "Wed": ("10:00 AM", "03:00 PM"),
        "Thu": ("10:30 AM", "04:00 PM"),
        "Fri": ("10:00 AM", "01:30 PM"),
    },
    "S006": {
        "Mon": ("08:30 AM", "03:30 PM"),
        "Tue": ("08:30 AM", "04:00 PM"),
        "Wed": ("09:00 AM", "03:00 PM"),
        "Thu": ("08:30 AM", "04:30 PM"),
        "Fri": ("08:30 AM", "01:00 PM"),
    },
    "S008": {
        "Mon": ("08:30 AM", "04:30 PM"),
        "Tue": ("08:30 AM", "04:30 PM"),
        "Wed": ("08:30 AM", "04:30 PM"),
        "Thu": ("08:30 AM", "04:30 PM"),
        "Fri": ("08:30 AM", "01:00 PM"),
    },
    "S009": {
        "Mon": ("10:30 AM", "04:30 PM"),
        "Tue": ("10:30 AM", "04:30 PM"),
        "Wed": ("10:30 AM", "03:30 PM"),
        "Thu": ("10:30 AM", "04:30 PM"),
        "Fri": ("10:30 AM", "01:30 PM"),
    },
    "S010": {
        "Mon": ("10:30 AM", "04:30 PM"),
        "Tue": ("10:30 AM", "04:30 PM"),
        "Wed": ("10:30 AM", "03:30 PM"),
        "Thu": ("10:30 AM", "04:30 PM"),
        "Fri": ("10:30 AM", "01:30 PM"),
    },
}


class LoginInput(BaseModel):
    id: str
    password: str = ""


class RsvpInput(BaseModel):
    userId: str
    direction: Direction
    rain: bool = False


class CustomPassInput(RsvpInput):
    newTime: str


class RegisterStudentInput(BaseModel):
    id: str
    name: str


class CheckInInput(RsvpInput):
    pass


class CustomRideInput(BaseModel):
    userId: str
    direction: Literal["to_campus", "return_home"]
    requestedTime: str
    rain: bool = False


class CreateCarpoolSplitInput(BaseModel):
    userId: str
    totalFare: float = 10.0
    minPax: int = 2
    leavingInMins: int = 5
    pickupPoint: str = "LRT Bukit Jalil Exit B"
    rain: bool = False


class CarpoolMemberInput(BaseModel):
    userId: str
    rain: bool = False


class CarpoolTogglePaidInput(BaseModel):
    userId: str
    targetUserId: str
    rain: bool = False


class FastForwardDepartureInput(BaseModel):
    slot: str = "10:00 AM"
    direction: Direction = "toCampus"


@contextmanager
def database(path: Path) -> Generator[sqlite3.Connection, None, None]:
    path.parent.mkdir(parents=True, exist_ok=True)
    connection = sqlite3.connect(path, timeout=15)
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA foreign_keys = ON")
    try:
        yield connection
        connection.commit()
    except Exception:
        connection.rollback()
        raise
    finally:
        connection.close()


def _next_service_date(today: date | None = None) -> date:
    service_date = (today or date.today()) + timedelta(days=1)
    while service_date.weekday() > 4:
        service_date += timedelta(days=1)
    return service_date


def _day_name(service_date: date) -> str:
    return WEEKDAYS[service_date.weekday()]


def _format_time(value: datetime) -> str:
    return value.strftime(TIME_FORMAT)


def _parse_time(value: str) -> datetime:
    for time_format in (TIME_FORMAT, "%H:%M"):
        try:
            return datetime.strptime(value.strip().upper(), time_format)
        except ValueError:
            continue
    raise HTTPException(status_code=422, detail="Time must use HH:MM or HH:MM AM/PM.")


def _schema(connection: sqlite3.Connection) -> None:
    connection.executescript(
        """
        CREATE TABLE IF NOT EXISTS users (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            role TEXT NOT NULL CHECK (role IN ('student', 'admin')),
            reliability_score INTEGER NOT NULL DEFAULT 100,
            portal_status TEXT NOT NULL DEFAULT 'pending',
            no_show_count INTEGER NOT NULL DEFAULT 0
        );
        CREATE TABLE IF NOT EXISTS schedules (
            student_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            day_of_week TEXT NOT NULL CHECK (day_of_week IN ('Mon', 'Tue', 'Wed', 'Thu', 'Fri')),
            earliest_class TEXT,
            latest_class TEXT,
            PRIMARY KEY (student_id, day_of_week)
        );
        CREATE TABLE IF NOT EXISTS shuttles (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            direction TEXT NOT NULL CHECK (direction IN ('toCampus', 'returnHome')),
            slot_time TEXT NOT NULL,
            service_date TEXT NOT NULL,
            capacity INTEGER NOT NULL DEFAULT 40,
            booked_count INTEGER NOT NULL DEFAULT 0,
            boarded_count INTEGER NOT NULL DEFAULT 0,
            standby_released_count INTEGER NOT NULL DEFAULT 0,
            status TEXT NOT NULL DEFAULT 'Scheduled'
        );
        CREATE TABLE IF NOT EXISTS reservations (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            student_id TEXT NOT NULL REFERENCES users(id),
            direction TEXT NOT NULL CHECK (direction IN ('toCampus', 'returnHome')),
            service_date TEXT NOT NULL,
            booking_type TEXT NOT NULL CHECK (booking_type IN ('synced', 'custom')),
            assigned_slot TEXT NOT NULL,
            predicted_boarding_time TEXT NOT NULL,
            seat_status TEXT NOT NULL CHECK (seat_status IN ('priority', 'standard', 'full_standby')),
            boarding_status TEXT NOT NULL CHECK (
                boarding_status IN ('reserved', 'boarded', 'no_show', 'released', 'skipped')
            ),
            ai_reason TEXT NOT NULL,
            shuttle_id INTEGER REFERENCES shuttles(id),
            promoted_from_standby INTEGER NOT NULL DEFAULT 0,
            UNIQUE (student_id, direction, service_date)
        );
        CREATE TABLE IF NOT EXISTS carpool_splits (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            host_id TEXT NOT NULL,
            host_name TEXT NOT NULL,
            host_score INTEGER NOT NULL DEFAULT 98,
            route TEXT NOT NULL DEFAULT 'LRT Bukit Jalil → APU',
            pickup_point TEXT NOT NULL DEFAULT 'LRT Bukit Jalil Exit B',
            total_fare REAL NOT NULL DEFAULT 10.0,
            min_pax INTEGER NOT NULL DEFAULT 2 CHECK (min_pax BETWEEN 2 AND 4),
            max_pax INTEGER NOT NULL DEFAULT 4,
            leaving_in_mins INTEGER NOT NULL DEFAULT 5,
            member_ids TEXT NOT NULL DEFAULT '[]',
            departed INTEGER NOT NULL DEFAULT 0,
            paid_ids TEXT NOT NULL DEFAULT '[]',
            created_at TEXT NOT NULL
        );
        """
    )


def _seed(connection: sqlite3.Connection) -> None:
    connection.executemany(
        """
        INSERT OR IGNORE INTO users
            (id, name, role, reliability_score, portal_status, no_show_count)
        VALUES (?, ?, ?, ?, ?, ?)
        """,
        SEED_USERS,
    )

    for student_id, schedule in SEED_SCHEDULES.items():
        for day_name, (earliest, latest) in schedule.items():
            connection.execute(
                """
                INSERT OR IGNORE INTO schedules
                    (student_id, day_of_week, earliest_class, latest_class)
                VALUES (?, ?, ?, ?)
                """,
                (student_id, day_name, earliest, latest),
            )

    service_date = _next_service_date().isoformat()
    seed_fleet = (
        ("Shuttle #01", "toCampus", "07:20 AM", 40, 36, 36, "Boarding"),
        ("Shuttle #02", "toCampus", "07:40 AM", 40, 38, 38, "Boarding"),
        ("Shuttle #03", "toCampus", "08:00 AM", 40, 40, 0, "Full"),
        ("Shuttle #04", "toCampus", "09:20 AM", 40, 35, 0, "Scheduled"),
        ("Shuttle #05", "toCampus", "09:40 AM", 40, 38, 0, "Scheduled"),
        ("Shuttle #06", "toCampus", "10:00 AM", 40, 40, 0, "Full"),
        ("Shuttle #07", "toCampus", "10:20 AM", 40, 32, 0, "Scheduled"),
        ("Shuttle #08", "returnHome", "04:40 PM", 40, 0, 0, "Scheduled"),
    )
    for name, direction, slot, capacity, booked, boarded, status in seed_fleet:
        exists = connection.execute(
            """
            SELECT 1 FROM shuttles
            WHERE service_date = ? AND name = ? AND direction = ?
            """,
            (service_date, name, direction),
        ).fetchone()
        if exists is None:
            connection.execute(
                """
                INSERT INTO shuttles
                    (name, direction, slot_time, service_date, capacity,
                     booked_count, boarded_count, status)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (name, direction, slot, service_date, capacity, booked, boarded, status),
            )

    existing_reservations = connection.execute(
        "SELECT COUNT(*) AS count FROM reservations WHERE service_date = ?",
        (service_date,),
    ).fetchone()["count"]
    if existing_reservations == 0:
        shuttle_0800 = connection.execute(
            """
            SELECT id FROM shuttles
            WHERE service_date = ? AND direction = 'toCampus' AND slot_time = '08:00 AM'
            LIMIT 1
            """,
            (service_date,),
        ).fetchone()
        shuttle_1000 = connection.execute(
            """
            SELECT id FROM shuttles
            WHERE service_date = ? AND direction = 'toCampus' AND slot_time = '10:00 AM'
            LIMIT 1
            """,
            (service_date,),
        ).fetchone()
        shuttle_0800_id = shuttle_0800["id"] if shuttle_0800 is not None else None
        shuttle_1000_id = shuttle_1000["id"] if shuttle_1000 is not None else None
        connection.executemany(
            """
            INSERT OR IGNORE INTO reservations (
                student_id, direction, service_date, booking_type,
                assigned_slot, predicted_boarding_time, seat_status,
                boarding_status, ai_reason, shuttle_id, promoted_from_standby
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                (
                    "S001",
                    "toCampus",
                    service_date,
                    "synced",
                    "08:00 AM",
                    "08:05 AM",
                    "priority",
                    "reserved",
                    "Priority seat allocated for your 08:30 AM class on the 08:00 AM shuttle.",
                    shuttle_0800_id,
                    0,
                ),
                (
                    "S008",
                    "toCampus",
                    service_date,
                    "custom",
                    "08:00 AM",
                    "08:05 AM",
                    "full_standby",
                    "reserved",
                    "08:00 AM shuttle is full (40/40). You are Standby #1 and will auto-upgrade if a Priority rider releases a seat.",
                    shuttle_0800_id,
                    0,
                ),
                (
                    "S009",
                    "toCampus",
                    service_date,
                    "synced",
                    "10:00 AM",
                    "10:05 AM",
                    "priority",
                    "reserved",
                    "Priority seat allocated for your 10:30 AM class on the 10:00 AM shuttle.",
                    shuttle_1000_id,
                    0,
                ),
                (
                    "S010",
                    "toCampus",
                    service_date,
                    "custom",
                    "10:00 AM",
                    "10:05 AM",
                    "full_standby",
                    "reserved",
                    "10:00 AM shuttle is full (40/40). You are Standby #1 — if it departs full, you auto-upgrade to 10:20 AM Priority.",
                    shuttle_1000_id,
                    0,
                ),
            ),
        )

    existing_splits = connection.execute(
        "SELECT COUNT(*) AS count FROM carpool_splits"
    ).fetchone()["count"]
    if existing_splits == 0:
        now_iso = datetime.now(timezone.utc).isoformat()
        seed_splits = (
            (
                "S003",
                "Nurul Izzah Azman",
                99,
                "LRT Bukit Jalil → APU",
                "LRT Bukit Jalil Exit B",
                10.0,
                2,
                4,
                4,
                json.dumps(["S003"]),
                now_iso,
            ),
            (
                "S004",
                "Kavitha Subramaniam",
                95,
                "LRT Bukit Jalil → APU",
                "LRT Bukit Jalil Exit B",
                10.0,
                4,
                4,
                7,
                json.dumps(["S004", "S005", "S006"]),
                now_iso,
            ),
        )
        connection.executemany(
            """
            INSERT INTO carpool_splits
                (host_id, host_name, host_score, route, pickup_point,
                 total_fare, min_pax, max_pax, leaving_in_mins, member_ids, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            seed_splits,
        )


def _user_payload(row: sqlite3.Row) -> dict[str, object]:
    return {
        "id": row["id"],
        "name": row["name"],
        "role": row["role"],
        "reliabilityScore": row["reliability_score"],
        "portalStatus": row["portal_status"],
    }


def _get_user(connection: sqlite3.Connection, student_id: str) -> sqlite3.Row:
    row = connection.execute(
        "SELECT * FROM users WHERE id = ?", (student_id.strip().upper(),)
    ).fetchone()
    if row is None:
        raise HTTPException(status_code=404, detail="Student ID not found.")
    return row


def _schedule_for(
    connection: sqlite3.Connection, student_id: str, service_date: date
) -> sqlite3.Row | None:
    return connection.execute(
        """
        SELECT earliest_class, latest_class
        FROM schedules
        WHERE student_id = ? AND day_of_week = ?
        """,
        (student_id, _day_name(service_date)),
    ).fetchone()


def _default_state(
    connection: sqlite3.Connection,
    user: sqlite3.Row,
    direction: Direction,
    service_date: date,
    rain: bool = False,
) -> dict[str, object]:
    schedule = _schedule_for(connection, user["id"], service_date)
    fallback_class_time = "08:30 AM" if direction == "toCampus" else "04:30 PM"
    if schedule is None:
        class_time = fallback_class_time
    else:
        class_time = schedule["earliest_class"] if direction == "toCampus" else schedule["latest_class"]
        class_time = class_time or fallback_class_time

    allocation = allocate_slot(
        class_time,
        direction,
        user["reliability_score"],
        user["no_show_count"],
        day=_day_name(service_date),
        rain=rain,
    )
    return {
        "status": "unconfirmed",
        "bookingType": "synced",
        "assignedSlot": allocation["assignedSlot"],
        "predictedBoardingTime": allocation["predictedBoardingTime"],
        "seatStatus": "priority" if allocation["priorityEligible"] else "standard",
        "aiReason": allocation["aiReason"],
        "boardingStatus": "reserved",
        "promotedFromStandby": False,
    }


def _reservation_state(
    row: sqlite3.Row,
    service_date: date | None = None,
    rain: bool = False,
) -> dict[str, object]:
    status = (
        row["boarding_status"]
        if row["boarding_status"] in ("skipped", "released")
        else "confirmed"
    )
    predicted_boarding = row["predicted_boarding_time"]
    ai_reason = row["ai_reason"]
    if (
        service_date is not None
        and status == "confirmed"
        and row["boarding_status"] == "reserved"
    ):
        live_ai = allocate_custom_slot(
            row["assigned_slot"],
            row["direction"],
            day=_day_name(service_date),
            rain=rain,
        )
        predicted_boarding = live_ai["predictedBoardingTime"]
        ai_reason = live_ai["aiReason"]

    return {
        "status": status,
        "bookingType": row["booking_type"],
        "assignedSlot": row["assigned_slot"],
        "predictedBoardingTime": predicted_boarding,
        "seatStatus": row["seat_status"],
        "aiReason": ai_reason,
        "boardingStatus": row["boarding_status"]
        if row["boarding_status"] in ("reserved", "boarded", "no_show")
        else "reserved",
        "promotedFromStandby": bool(row["promoted_from_standby"]),
    }


def _rsvp_bundle(
    connection: sqlite3.Connection,
    student_id: str,
    service_date: date,
    rain: bool = False,
) -> dict[str, dict[str, object]]:
    user = _get_user(connection, student_id)
    result: dict[str, dict[str, object]] = {}
    for direction in ("toCampus", "returnHome"):
        row = connection.execute(
            """
            SELECT * FROM reservations
            WHERE student_id = ? AND direction = ? AND service_date = ?
            """,
            (user["id"], direction, service_date.isoformat()),
        ).fetchone()
        result[direction] = (
            _reservation_state(row, service_date=service_date, rain=rain)
            if row is not None
            else _default_state(connection, user, direction, service_date, rain=rain)
        )
    return result


def _ensure_shuttle(
    connection: sqlite3.Connection,
    direction: Direction,
    slot_time: str,
    service_date: date,
) -> sqlite3.Row:
    rows = connection.execute(
        """
        SELECT * FROM shuttles
        WHERE direction = ? AND slot_time = ? AND service_date = ?
        ORDER BY id
        """,
        (direction, slot_time, service_date.isoformat()),
    ).fetchall()
    for row in rows:
        if row["booked_count"] < row["capacity"]:
            return row
    if rows:
        return rows[0]

    existing_names = {
        row["name"]
        for row in connection.execute(
            "SELECT name FROM shuttles WHERE service_date = ?",
            (service_date.isoformat(),),
        ).fetchall()
    }
    shuttle_number = connection.execute(
        "SELECT COALESCE(MAX(id), 0) + 1 AS next_id FROM shuttles"
    ).fetchone()["next_id"]
    while f"Shuttle #{shuttle_number:02d}" in existing_names:
        shuttle_number += 1
    cursor = connection.execute(
        """
        INSERT INTO shuttles (name, direction, slot_time, service_date)
        VALUES (?, ?, ?, ?)
        """,
        (f"Shuttle #{shuttle_number:02d}", direction, slot_time, service_date.isoformat()),
    )
    return connection.execute(
        "SELECT * FROM shuttles WHERE id = ?", (cursor.lastrowid,)
    ).fetchone()


def _promote_next_standby(
    connection: sqlite3.Connection,
    direction: str,
    slot_time: str,
    service_date_iso: str,
) -> sqlite3.Row | None:
    standby = connection.execute(
        """
        SELECT * FROM reservations
        WHERE service_date = ? AND direction = ? AND assigned_slot = ?
          AND seat_status = 'full_standby' AND boarding_status = 'reserved'
        ORDER BY id ASC
        LIMIT 1
        """,
        (service_date_iso, direction, slot_time),
    ).fetchone()
    if standby is None:
        return None

    open_shuttle = connection.execute(
        """
        SELECT id FROM shuttles
        WHERE service_date = ? AND direction = ? AND slot_time = ?
          AND booked_count < capacity
        ORDER BY id ASC
        LIMIT 1
        """,
        (service_date_iso, direction, slot_time),
    ).fetchone()
    if open_shuttle is None:
        return None

    connection.execute(
        "UPDATE shuttles SET booked_count = booked_count + 1 WHERE id = ?",
        (open_shuttle["id"],),
    )
    promoted_seat = "priority" if standby["booking_type"] == "synced" else "standard"
    connection.execute(
        """
        UPDATE reservations
        SET seat_status = ?,
            promoted_from_standby = 1,
            shuttle_id = ?,
            ai_reason = ?
        WHERE id = ?
        """,
        (
            promoted_seat,
            open_shuttle["id"],
            f"Promoted from Standby #1 · Seat opened on {slot_time}",
            standby["id"],
        ),
    )
    return connection.execute(
        "SELECT * FROM reservations WHERE id = ?", (standby["id"],)
    ).fetchone()


def _release_count(connection: sqlite3.Connection, reservation: sqlite3.Row) -> None:
    if (
        reservation["boarding_status"] == "reserved"
        and reservation["seat_status"] != "full_standby"
        and reservation["shuttle_id"] is not None
    ):
        connection.execute(
            """
            UPDATE shuttles SET booked_count = MAX(0, booked_count - 1),
                standby_released_count = standby_released_count + 1
            WHERE id = ?
            """,
            (reservation["shuttle_id"],),
        )
        _promote_next_standby(
            connection,
            reservation["direction"],
            reservation["assigned_slot"],
            reservation["service_date"],
        )


def _reserve(
    connection: sqlite3.Connection,
    user: sqlite3.Row,
    direction: Direction,
    service_date: date,
    slot_time: str,
    booking_type: Literal["synced", "custom"],
    predicted_time: str,
    ai_reason: str,
) -> sqlite3.Row:
    existing = connection.execute(
        """
        SELECT * FROM reservations
        WHERE student_id = ? AND direction = ? AND service_date = ?
        """,
        (user["id"], direction, service_date.isoformat()),
    ).fetchone()

    if existing is not None:
        if existing["boarding_status"] == "boarded":
            raise HTTPException(status_code=409, detail="A boarded pass cannot be replaced.")
        if booking_type == "synced" and existing["boarding_status"] == "reserved":
            return existing
        _release_count(connection, existing)

    shuttle = _ensure_shuttle(connection, direction, slot_time, service_date)
    slot_counts = connection.execute(
        """
        SELECT COALESCE(SUM(booked_count), 0) AS booked,
               COALESCE(SUM(capacity), 0) AS capacity
        FROM shuttles
        WHERE direction = ? AND slot_time = ? AND service_date = ?
        """,
        (direction, slot_time, service_date.isoformat()),
    ).fetchone()
    has_seat = slot_counts["booked"] < slot_counts["capacity"]
    seat_status = (
        "full_standby"
        if not has_seat
        else "priority" if booking_type == "synced" and user["no_show_count"] < 3
        else "standard"
    )

    shuttle_id = shuttle["id"]
    if has_seat:
        available_shuttle = connection.execute(
            """
            SELECT id FROM shuttles
            WHERE direction = ? AND slot_time = ? AND service_date = ?
              AND booked_count < capacity
            ORDER BY id LIMIT 1
            """,
            (direction, slot_time, service_date.isoformat()),
        ).fetchone()
        shuttle_id = available_shuttle["id"]
        connection.execute(
            "UPDATE shuttles SET booked_count = booked_count + 1 WHERE id = ?",
            (shuttle_id,),
        )

    if existing is None:
        cursor = connection.execute(
            """
            INSERT INTO reservations
                (student_id, direction, service_date, booking_type, assigned_slot,
                 predicted_boarding_time, seat_status, boarding_status, ai_reason, shuttle_id)
            VALUES (?, ?, ?, ?, ?, ?, ?, 'reserved', ?, ?)
            """,
            (
                user["id"],
                direction,
                service_date.isoformat(),
                booking_type,
                slot_time,
                predicted_time,
                seat_status,
                ai_reason,
                shuttle_id,
            ),
        )
        reservation_id = cursor.lastrowid
    else:
        reservation_id = existing["id"]
        connection.execute(
            """
            UPDATE reservations
            SET booking_type = ?, assigned_slot = ?, predicted_boarding_time = ?,
                seat_status = ?, boarding_status = 'reserved', ai_reason = ?, shuttle_id = ?
            WHERE id = ?
            """,
            (
                booking_type,
                slot_time,
                predicted_time,
                seat_status,
                ai_reason,
                shuttle_id,
                reservation_id,
            ),
        )
    return connection.execute(
        "SELECT * FROM reservations WHERE id = ?", (reservation_id,)
    ).fetchone()


def _fleet_list(connection: sqlite3.Connection, service_date: date) -> list[dict[str, object]]:
    rows = connection.execute(
        """
        SELECT * FROM shuttles
        WHERE service_date = ?
        ORDER BY slot_time, direction, id
        """,
        (service_date.isoformat(),),
    ).fetchall()
    fleet: list[dict[str, object]] = []
    for row in rows:
        if row["booked_count"] >= row["capacity"]:
            status = "Full"
        elif row["boarded_count"] > 0:
            status = "Boarding"
        else:
            status = "Scheduled"
        fleet.append(
            {
                "name": row["name"],
                "slot": row["slot_time"],
                "direction": row["direction"],
                "occupied": row["booked_count"],
                "capacity": row["capacity"],
                "status": status,
            }
        )
    return fleet


def create_app(database_path: Path | str | None = None) -> FastAPI:
    app = FastAPI(title="JomShuttle API", version="0.1.0")
    app.add_middleware(
        CORSMiddleware,
        allow_origins=["*"],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )
    app.state.database_path = Path(database_path) if database_path else DATABASE_PATH
    with database(app.state.database_path) as connection:
        _schema(connection)
        _seed(connection)

    @app.post("/api/auth/login")
    def login(payload: LoginInput, request: Request) -> dict[str, object]:
        with database(request.app.state.database_path) as connection:
            user = _get_user(connection, payload.id)
            return _user_payload(user)

    @app.get("/api/schedule/{student_id}")
    def get_schedule(student_id: str, request: Request) -> dict[str, object]:
        with database(request.app.state.database_path) as connection:
            user = _get_user(connection, student_id)
            result: dict[str, object] = {}
            for day_name in WEEKDAYS:
                row = connection.execute(
                    """
                    SELECT earliest_class, latest_class FROM schedules
                    WHERE student_id = ? AND day_of_week = ?
                    """,
                    (user["id"], day_name),
                ).fetchone()
                result[day_name] = (
                    {"earliest": row["earliest_class"], "latest": row["latest_class"]}
                    if row is not None
                    else {"earliest": None, "latest": None}
                )
            return result

    @app.get("/api/pass/{student_id}")
    def get_passes(
        student_id: str, request: Request, rain: bool = False
    ) -> dict[str, object]:
        service_date = _next_service_date()
        with database(request.app.state.database_path) as connection:
            _get_user(connection, student_id)
            return _rsvp_bundle(connection, student_id, service_date, rain=rain)

    @app.post("/api/rsvp/confirm")
    def confirm_rsvp(payload: RsvpInput, request: Request) -> dict[str, object]:
        service_date = _next_service_date()
        with database(request.app.state.database_path) as connection:
            connection.execute("BEGIN IMMEDIATE")
            user = _get_user(connection, payload.userId)
            if user["role"] != "student":
                raise HTTPException(status_code=403, detail="Only students can reserve seats.")
            if user["portal_status"] != "synced":
                raise HTTPException(status_code=409, detail="Timetable sync is pending.")
            schedule = _schedule_for(connection, user["id"], service_date)
            class_time = (
                schedule["earliest_class"]
                if payload.direction == "toCampus"
                else schedule["latest_class"]
            ) if schedule is not None else None
            if not class_time:
                raise HTTPException(status_code=409, detail="No class schedule is available.")
            full_slots = {
                row["slot_time"]
                for row in connection.execute(
                    """
                    SELECT slot_time
                    FROM shuttles
                    WHERE service_date = ? AND direction = ?
                    GROUP BY slot_time
                    HAVING COALESCE(SUM(booked_count), 0) >= COALESCE(SUM(capacity), 0)
                    """,
                    (service_date.isoformat(), payload.direction),
                ).fetchall()
            }
            allocation = allocate_slot(
                class_time,
                payload.direction,
                user["reliability_score"],
                user["no_show_count"],
                day=_day_name(service_date),
                rain=payload.rain,
                full_slots=full_slots,
            )
            reservation = _reserve(
                connection,
                user,
                payload.direction,
                service_date,
                str(allocation["assignedSlot"]),
                "synced",
                str(allocation["predictedBoardingTime"]),
                str(allocation["aiReason"]),
            )
            return _reservation_state(reservation)

    @app.post("/api/rsvp/skip")
    def skip_rsvp(payload: RsvpInput, request: Request) -> dict[str, object]:
        service_date = _next_service_date()
        with database(request.app.state.database_path) as connection:
            connection.execute("BEGIN IMMEDIATE")
            user = _get_user(connection, payload.userId)
            existing = connection.execute(
                """
                SELECT * FROM reservations
                WHERE student_id = ? AND direction = ? AND service_date = ?
                """,
                (user["id"], payload.direction, service_date.isoformat()),
            ).fetchone()
            if existing is not None:
                if existing["boarding_status"] == "boarded":
                    raise HTTPException(status_code=409, detail="A boarded seat cannot be skipped.")
                _release_count(connection, existing)
                connection.execute(
                    "UPDATE reservations SET boarding_status = 'skipped' WHERE id = ?",
                    (existing["id"],),
                )
                reservation = connection.execute(
                    "SELECT * FROM reservations WHERE id = ?", (existing["id"],)
                ).fetchone()
            else:
                default = _default_state(connection, user, payload.direction, service_date)
                cursor = connection.execute(
                    """
                    INSERT INTO reservations
                        (student_id, direction, service_date, booking_type, assigned_slot,
                         predicted_boarding_time, seat_status, boarding_status, ai_reason)
                    VALUES (?, ?, ?, 'synced', ?, ?, ?, 'skipped', ?)
                    """,
                    (
                        user["id"],
                        payload.direction,
                        service_date.isoformat(),
                        default["assignedSlot"],
                        default["predictedBoardingTime"],
                        default["seatStatus"],
                        default["aiReason"],
                    ),
                )
                reservation = connection.execute(
                    "SELECT * FROM reservations WHERE id = ?", (cursor.lastrowid,)
                ).fetchone()
            return _reservation_state(reservation)

    @app.post("/api/pass/release")
    def release_pass(payload: RsvpInput, request: Request) -> dict[str, object]:
        service_date = _next_service_date()
        with database(request.app.state.database_path) as connection:
            connection.execute("BEGIN IMMEDIATE")
            user = _get_user(connection, payload.userId)
            reservation = connection.execute(
                """
                SELECT * FROM reservations
                WHERE student_id = ? AND direction = ? AND service_date = ?
                """,
                (user["id"], payload.direction, service_date.isoformat()),
            ).fetchone()
            if reservation is None or reservation["boarding_status"] in ("released", "skipped"):
                raise HTTPException(status_code=404, detail="No active reservation to release.")
            if reservation["boarding_status"] == "boarded":
                raise HTTPException(status_code=409, detail="A boarded seat cannot be released.")
            _release_count(connection, reservation)
            connection.execute(
                "UPDATE reservations SET boarding_status = 'released' WHERE id = ?",
                (reservation["id"],),
            )
            return {
                "status": "released",
                "reliabilityScore": user["reliability_score"],
            }

    @app.post("/api/pass/custom")
    def custom_pass(payload: CustomPassInput, request: Request) -> dict[str, object]:
        service_date = _next_service_date()
        slot = _format_time(_parse_time(payload.newTime))
        ai_custom = allocate_custom_slot(
            slot, payload.direction, day=_day_name(service_date), rain=payload.rain
        )
        with database(request.app.state.database_path) as connection:
            connection.execute("BEGIN IMMEDIATE")
            user = _get_user(connection, payload.userId)
            if user["role"] != "student":
                raise HTTPException(status_code=403, detail="Only students can reserve seats.")
            reservation = _reserve(
                connection,
                user,
                payload.direction,
                service_date,
                ai_custom["assignedSlot"],
                "custom",
                ai_custom["predictedBoardingTime"],
                ai_custom["aiReason"],
            )
            return _reservation_state(reservation)

    @app.get("/api/shuttle/slots")
    def get_shuttle_slots(
        request: Request,
        direction: Direction = "toCampus",
    ) -> list[dict[str, object]]:
        service_date = _next_service_date()
        default_slots = get_direction_slots(direction, day=_day_name(service_date))
        with database(request.app.state.database_path) as connection:
            rows = connection.execute(
                """
                SELECT slot_time,
                       COALESCE(SUM(booked_count), 0) AS booked,
                       COALESCE(SUM(capacity), 0) AS capacity
                FROM shuttles
                WHERE service_date = ? AND direction = ?
                GROUP BY slot_time
                """,
                (service_date.isoformat(), direction),
            ).fetchall()
            counts_by_slot = {
                row["slot_time"]: (int(row["booked"]), int(row["capacity"]))
                for row in rows
            }
            ordered_slots = list(default_slots)
            for slot_time in counts_by_slot:
                if slot_time not in ordered_slots:
                    ordered_slots.append(slot_time)
            ordered_slots.sort(key=lambda value: _parse_time(value))

            result: list[dict[str, object]] = []
            for slot_time in ordered_slots:
                booked, capacity = counts_by_slot.get(slot_time, (0, 40))
                seats_left = max(0, capacity - booked)
                result.append(
                    {
                        "slotTime": slot_time,
                        "booked": booked,
                        "capacity": capacity,
                        "seatsLeft": seats_left,
                        "isFull": seats_left == 0,
                    }
                )
            return result

    @app.get("/api/shuttle/live/{slot}")
    def get_live_shuttle(
        slot: str,
        request: Request,
        studentId: str,
        direction: Direction = "toCampus",
    ) -> dict[str, object]:
        service_date = _next_service_date()
        slot_time = _format_time(_parse_time(slot))
        with database(request.app.state.database_path) as connection:
            user = _get_user(connection, studentId)
            rows = connection.execute(
                """
                SELECT * FROM shuttles
                WHERE service_date = ? AND direction = ? AND slot_time = ?
                ORDER BY id
                """,
                (service_date.isoformat(), direction, slot_time),
            ).fetchall()
            if not rows:
                rows = [_ensure_shuttle(connection, direction, slot_time, service_date)]
            reservation = connection.execute(
                """
                SELECT boarding_status FROM reservations
                WHERE student_id = ? AND direction = ? AND service_date = ?
                """,
                (user["id"], direction, service_date.isoformat()),
            ).fetchone()
            return {
                "shuttleName": rows[0]["name"],
                "occupied": sum(row["boarded_count"] for row in rows),
                "capacity": sum(row["capacity"] for row in rows),
                "standbyReleased": sum(row["standby_released_count"] for row in rows),
                "boardingStatus": reservation["boarding_status"]
                if reservation is not None
                and reservation["boarding_status"] in ("reserved", "boarded", "no_show")
                else "reserved",
            }

    @app.post("/api/checkin/tap")
    def check_in_tap(payload: CheckInInput, request: Request) -> dict[str, object]:
        service_date = _next_service_date()
        with database(request.app.state.database_path) as connection:
            connection.execute("BEGIN IMMEDIATE")
            user = _get_user(connection, payload.userId)
            reservation = connection.execute(
                """
                SELECT * FROM reservations
                WHERE student_id = ? AND direction = ? AND service_date = ?
                """,
                (user["id"], payload.direction, service_date.isoformat()),
            ).fetchone()
            if reservation is None or reservation["boarding_status"] in ("released", "skipped"):
                raise HTTPException(status_code=409, detail="An active reservation is required.")
            if reservation["seat_status"] == "full_standby":
                raise HTTPException(status_code=409, detail="Standby passengers do not have a reserved seat.")
            if reservation["boarding_status"] == "no_show":
                raise HTTPException(status_code=409, detail="A no-show reservation cannot be boarded.")

            if reservation["boarding_status"] != "boarded":
                shuttle = connection.execute(
                    "SELECT * FROM shuttles WHERE id = ?", (reservation["shuttle_id"],)
                ).fetchone()
                if shuttle["boarded_count"] >= shuttle["capacity"]:
                    raise HTTPException(status_code=409, detail="The shuttle is at capacity.")
                connection.execute(
                    "UPDATE reservations SET boarding_status = 'boarded' WHERE id = ?",
                    (reservation["id"],),
                )
                connection.execute(
                    "UPDATE shuttles SET boarded_count = boarded_count + 1 WHERE id = ?",
                    (shuttle["id"],),
                )
                connection.execute(
                    "UPDATE users SET reliability_score = MIN(100, reliability_score + 1) WHERE id = ?",
                    (user["id"],),
                )
            updated_user = _get_user(connection, user["id"])
            shuttle = connection.execute(
                "SELECT * FROM shuttles WHERE id = ?", (reservation["shuttle_id"],)
            ).fetchone()
            return {
                "boardingStatus": "boarded",
                "occupied": shuttle["boarded_count"],
                "reliabilityScore": updated_user["reliability_score"],
            }

    @app.post("/api/checkin/noshow")
    def check_in_no_show(payload: CheckInInput, request: Request) -> dict[str, object]:
        service_date = _next_service_date()
        with database(request.app.state.database_path) as connection:
            connection.execute("BEGIN IMMEDIATE")
            user = _get_user(connection, payload.userId)
            reservation = connection.execute(
                """
                SELECT * FROM reservations
                WHERE student_id = ? AND direction = ? AND service_date = ?
                """,
                (user["id"], payload.direction, service_date.isoformat()),
            ).fetchone()
            if reservation is None or reservation["boarding_status"] in ("released", "skipped"):
                raise HTTPException(status_code=409, detail="An active reservation is required.")
            if reservation["boarding_status"] != "no_show":
                freed_seat = False
                if reservation["seat_status"] != "full_standby":
                    if reservation["boarding_status"] == "reserved":
                        connection.execute(
                            "UPDATE shuttles SET booked_count = MAX(0, booked_count - 1), "
                            "standby_released_count = standby_released_count + 1 WHERE id = ?",
                            (reservation["shuttle_id"],),
                        )
                        freed_seat = True
                    elif reservation["boarding_status"] == "boarded":
                        connection.execute(
                            "UPDATE shuttles SET booked_count = MAX(0, booked_count - 1), "
                            "boarded_count = MAX(0, boarded_count - 1), "
                            "standby_released_count = standby_released_count + 1 WHERE id = ?",
                            (reservation["shuttle_id"],),
                        )
                        freed_seat = True
                connection.execute(
                    "UPDATE reservations SET boarding_status = 'no_show' WHERE id = ?",
                    (reservation["id"],),
                )
                if freed_seat:
                    _promote_next_standby(
                        connection,
                        reservation["direction"],
                        reservation["assigned_slot"],
                        reservation["service_date"],
                    )
                connection.execute(
                    "UPDATE users SET reliability_score = MAX(0, reliability_score - 10), "
                    "no_show_count = no_show_count + 1 WHERE id = ?",
                    (user["id"],),
                )
            updated_user = _get_user(connection, user["id"])
            warning = (
                "Priority was downgraded after 3 no-shows."
                if updated_user["no_show_count"] >= 3
                else f"{3 - updated_user['no_show_count']} more no-show(s) before priority is downgraded."
            )
            return {
                "boardingStatus": "no_show",
                "reliabilityScore": updated_user["reliability_score"],
                "warningMsg": warning,
            }

    @app.post("/api/checkin/reset")
    def reset_check_in_demo(payload: CheckInInput, request: Request) -> dict[str, object]:
        service_date = _next_service_date()
        base_users = {row[0]: (row[3], row[5]) for row in SEED_USERS}
        with database(request.app.state.database_path) as connection:
            connection.execute("BEGIN IMMEDIATE")
            user = _get_user(connection, payload.userId)
            reservation = connection.execute(
                """
                SELECT * FROM reservations
                WHERE student_id = ? AND direction = ? AND service_date = ?
                """,
                (user["id"], payload.direction, service_date.isoformat()),
            ).fetchone()
            if reservation is not None and reservation["boarding_status"] in ("boarded", "no_show"):
                if reservation["seat_status"] != "full_standby":
                    if reservation["boarding_status"] == "boarded":
                        connection.execute(
                            "UPDATE shuttles SET boarded_count = MAX(0, boarded_count - 1) WHERE id = ?",
                            (reservation["shuttle_id"],),
                        )
                    elif reservation["boarding_status"] == "no_show":
                        connection.execute(
                            "UPDATE shuttles SET booked_count = MIN(capacity, booked_count + 1), "
                            "standby_released_count = MAX(0, standby_released_count - 1) WHERE id = ?",
                            (reservation["shuttle_id"],),
                        )
                connection.execute(
                    "UPDATE reservations SET boarding_status = 'reserved' WHERE id = ?",
                    (reservation["id"],),
                )
            base_score, base_no_shows = base_users.get(user["id"], (100, 0))
            connection.execute(
                "UPDATE users SET reliability_score = ?, no_show_count = ? WHERE id = ?",
                (base_score, base_no_shows, user["id"]),
            )
            updated_user = _get_user(connection, user["id"])
            return {
                "boardingStatus": "reserved",
                "reliabilityScore": updated_user["reliability_score"],
            }

    @app.get("/api/admin/dashboard")
    def admin_dashboard(request: Request, rain: bool = False) -> dict[str, object]:
        service_date = _next_service_date()
        ai_metrics = get_ai_metrics(rain=rain, day=_day_name(service_date))
        with database(request.app.state.database_path) as connection:
            fleet = _fleet_list(connection, service_date)
            totals = connection.execute(
                """
                SELECT COALESCE(SUM(capacity), 0) AS capacity,
                       COALESCE(SUM(booked_count), 0) AS bookings
                FROM shuttles WHERE service_date = ?
                """,
                (service_date.isoformat(),),
            ).fetchone()
            dispatched = connection.execute(
                """
                SELECT 1 FROM shuttles
                WHERE service_date = ? AND name = 'Shuttle #04 Extra'
                """,
                (service_date.isoformat(),),
            ).fetchone() is not None
            capacity = totals["capacity"]
            bookings = totals["bookings"]
            return {
                "kpis": {
                    "seatUtilizationRate": round(bookings * 100 / capacity, 1)
                    if capacity
                    else 0,
                    "predictedNoShowRate": ai_metrics["peakNoShowPct"],
                    "peakShortfall": 0 if dispatched else 28,
                    "totalSeats": capacity,
                    "bookings": bookings,
                },
                "aiRecommendation": (
                    "Extra 08:00 AM shuttle dispatched; the predicted peak shortfall is covered."
                    if dispatched
                    else "Deploy 1 extra shuttle at 08:00 AM tomorrow to absorb 28 overflow commuters."
                ),
                "aiMetrics": ai_metrics,
                "fleetList": fleet,
                "dispatched": dispatched,
            }

    @app.post("/api/admin/dispatch")
    def dispatch_extra_shuttle(request: Request) -> dict[str, object]:
        service_date = _next_service_date()
        with database(request.app.state.database_path) as connection:
            connection.execute("BEGIN IMMEDIATE")
            exists = connection.execute(
                """
                SELECT 1 FROM shuttles
                WHERE service_date = ? AND name = 'Shuttle #04 Extra'
                """,
                (service_date.isoformat(),),
            ).fetchone()
            if exists is None:
                connection.execute(
                    """
                    INSERT INTO shuttles
                        (name, direction, slot_time, service_date, capacity, status)
                    VALUES ('Shuttle #04 Extra', 'toCampus', '08:00 AM', ?, 40, 'Scheduled')
                    """,
                    (service_date.isoformat(),),
                )
            fleet = _fleet_list(connection, service_date)
            return {"dispatched": True, "updatedFleetList": fleet}

    @app.get("/api/admin/students")
    def admin_students(request: Request) -> list[dict[str, object]]:
        with database(request.app.state.database_path) as connection:
            rows = connection.execute(
                "SELECT * FROM users WHERE role = 'student' ORDER BY id"
            ).fetchall()
            return [_user_payload(row) for row in rows]

    @app.post("/api/admin/students")
    def register_student(
        payload: RegisterStudentInput, request: Request
    ) -> dict[str, object]:
        student_id = payload.id.strip().upper()
        name = " ".join(payload.name.split())
        if not student_id or not name:
            raise HTTPException(status_code=422, detail="Student ID and full name are required.")
        with database(request.app.state.database_path) as connection:
            try:
                connection.execute(
                    """
                    INSERT INTO users (id, name, role, reliability_score, portal_status)
                    VALUES (?, ?, 'student', 100, 'pending')
                    """,
                    (student_id, name),
                )
            except sqlite3.IntegrityError as exc:
                raise HTTPException(status_code=409, detail=f'ID "{student_id}" is already registered.') from exc
            created = _get_user(connection, student_id)
            all_students = connection.execute(
                "SELECT * FROM users WHERE role = 'student' ORDER BY id"
            ).fetchall()
            return {
                "newStudent": _user_payload(created),
                "allStudents": [_user_payload(row) for row in all_students],
            }

    @app.post("/api/rides/custom")
    def request_custom_ride(
        payload: CustomRideInput, request: Request
    ) -> dict[str, object]:
        direction: Direction = "toCampus" if payload.direction == "to_campus" else "returnHome"
        service_date = _next_service_date()
        slot = _format_time(_parse_time(payload.requestedTime))
        ai_custom = allocate_custom_slot(
            slot, direction, day=_day_name(service_date), rain=payload.rain
        )
        with database(request.app.state.database_path) as connection:
            connection.execute("BEGIN IMMEDIATE")
            user = _get_user(connection, payload.userId)
            reservation = _reserve(
                connection,
                user,
                direction,
                service_date,
                ai_custom["assignedSlot"],
                "custom",
                ai_custom["predictedBoardingTime"],
                ai_custom["aiReason"],
            )
            return {
                "id": f"CR-{reservation['id']}",
                "userId": user["id"],
                "direction": payload.direction,
                "requestedTime": slot,
                "priority": "standard",
                "createdAt": datetime.now(timezone.utc).isoformat(),
            }

    def _carpool_split_payload(
        connection: sqlite3.Connection,
        row: sqlite3.Row,
        rain: bool = False,
    ) -> dict[str, object]:
        try:
            members_raw = json.loads(row["member_ids"])
            member_ids = [str(m) for m in members_raw] if isinstance(members_raw, list) else []
        except ValueError:
            member_ids = []
        try:
            paid_raw = json.loads(row["paid_ids"])
            paid_ids = {str(p) for p in paid_raw} if isinstance(paid_raw, list) else set()
        except ValueError:
            paid_ids = set()

        name_map: dict[str, str] = {}
        if member_ids:
            placeholders = ",".join("?" for _ in member_ids)
            user_rows = connection.execute(
                f"SELECT id, name FROM users WHERE id IN ({placeholders})",
                tuple(member_ids),
            ).fetchall()
            name_map = {str(u["id"]): str(u["name"]) for u in user_rows}

        host_id = str(row["host_id"])
        member_details = [
            {
                "id": mid,
                "name": name_map.get(mid, row["host_name"] if mid == host_id else mid),
                "isHost": mid == host_id,
                "paid": mid == host_id or mid in paid_ids,
            }
            for mid in member_ids
        ]
        co_riders = [m for m in member_details if not m["isHost"]]
        paid_count = sum(1 for m in co_riders if m["paid"])

        current_pax = len(member_ids)
        max_pax = int(row["max_pax"])
        min_pax = int(row["min_pax"])
        total_fare = float(row["total_fare"])
        effective_pax = max(1, current_pax)
        next_pax = min(max_pax, current_pax + 1)
        is_departed = bool(row["departed"])
        status = (
            "departed"
            if is_departed
            else "ready" if current_pax >= min_pax
            else "waiting"
        )
        ai_delay_bonus = 22 if rain else 14
        return {
            "id": int(row["id"]),
            "hostId": host_id,
            "hostName": row["host_name"],
            "hostScore": int(row["host_score"]),
            "verified": True,
            "route": row["route"],
            "pickupPoint": row["pickup_point"],
            "totalFare": round(total_fare, 2),
            "minPax": min_pax,
            "maxPax": max_pax,
            "currentPax": current_pax,
            "memberIds": member_ids,
            "members": member_details,
            "paidCount": paid_count,
            "coRiderCount": len(co_riders),
            "departed": is_departed,
            "currentPerPax": round(total_fare / effective_pax, 2),
            "nextJoinPerPax": round(total_fare / max(1, next_pax), 2),
            "fullPerPax": round(total_fare / max(1, max_pax), 2),
            "status": status,
            "leavingInMins": int(row["leaving_in_mins"]),
            "estimatedTimeSavedMins": ai_delay_bonus,
        }

    def _auto_release_active_bus_seat(
        connection: sqlite3.Connection,
        user: sqlite3.Row,
        service_date: date,
    ) -> str | None:
        reservation = connection.execute(
            """
            SELECT * FROM reservations
            WHERE student_id = ? AND service_date = ? AND boarding_status = 'reserved'
            ORDER BY CASE direction WHEN 'toCampus' THEN 0 ELSE 1 END
            LIMIT 1
            """,
            (user["id"], service_date.isoformat()),
        ).fetchone()
        if reservation is None:
            return None
        _release_count(connection, reservation)
        connection.execute(
            "UPDATE reservations SET boarding_status = 'released' WHERE id = ?",
            (reservation["id"],),
        )
        return str(reservation["assigned_slot"])

    def _find_user_active_split(
        connection: sqlite3.Connection, user_id: str
    ) -> sqlite3.Row | None:
        rows = connection.execute("SELECT * FROM carpool_splits").fetchall()
        for row in rows:
            try:
                members = json.loads(row["member_ids"])
            except ValueError:
                members = []
            if isinstance(members, list) and user_id in members:
                return row
        return None

    @app.get("/api/carpool/splits")
    def list_carpool_splits(
        request: Request, rain: bool = False
    ) -> list[dict[str, object]]:
        with database(request.app.state.database_path) as connection:
            rows = connection.execute(
                "SELECT * FROM carpool_splits ORDER BY departed DESC, leaving_in_mins ASC, id ASC"
            ).fetchall()
            return [_carpool_split_payload(connection, row, rain=rain) for row in rows]

    @app.post("/api/carpool/splits")
    def create_carpool_split(
        payload: CreateCarpoolSplitInput, request: Request
    ) -> dict[str, object]:
        if payload.minPax not in (2, 3, 4):
            raise HTTPException(status_code=422, detail="minPax must be 2, 3, or 4.")
        if payload.totalFare <= 0 or payload.totalFare > 100:
            raise HTTPException(status_code=422, detail="totalFare must be between RM 1 and RM 100.")
        pickup = payload.pickupPoint.strip() or "LRT Bukit Jalil Exit B"
        leaving = max(1, min(30, int(payload.leavingInMins)))
        service_date = _next_service_date()
        with database(request.app.state.database_path) as connection:
            connection.execute("BEGIN IMMEDIATE")
            user = _get_user(connection, payload.userId)
            if _find_user_active_split(connection, user["id"]) is not None:
                raise HTTPException(
                    status_code=409,
                    detail="Leave or cancel your current Grab Split before starting a new one.",
                )
            cursor = connection.execute(
                """
                INSERT INTO carpool_splits
                    (host_id, host_name, host_score, route, pickup_point,
                     total_fare, min_pax, max_pax, leaving_in_mins, member_ids, created_at)
                VALUES (?, ?, ?, 'LRT Bukit Jalil → APU', ?, ?, ?, 4, ?, ?, ?)
                """,
                (
                    user["id"],
                    user["name"],
                    int(user["reliability_score"]),
                    pickup,
                    round(float(payload.totalFare), 2),
                    payload.minPax,
                    leaving,
                    json.dumps([user["id"]]),
                    datetime.now(timezone.utc).isoformat(),
                ),
            )
            created = connection.execute(
                "SELECT * FROM carpool_splits WHERE id = ?", (cursor.lastrowid,)
            ).fetchone()
            released_slot = _auto_release_active_bus_seat(connection, user, service_date)
            return {
                "split": _carpool_split_payload(connection, created, rain=payload.rain),
                "autoReleasedSlot": released_slot,
            }

    @app.post("/api/carpool/splits/{split_id}/join")
    def join_carpool_split(
        split_id: int, payload: CarpoolMemberInput, request: Request
    ) -> dict[str, object]:
        service_date = _next_service_date()
        with database(request.app.state.database_path) as connection:
            connection.execute("BEGIN IMMEDIATE")
            user = _get_user(connection, payload.userId)
            row = connection.execute(
                "SELECT * FROM carpool_splits WHERE id = ?", (split_id,)
            ).fetchone()
            if row is None:
                raise HTTPException(status_code=404, detail="Carpool split not found.")
            if bool(row["departed"]):
                raise HTTPException(
                    status_code=409,
                    detail="This Grab Split has already departed and locked its fare.",
                )
            existing_split = _find_user_active_split(connection, user["id"])
            if existing_split is not None and int(existing_split["id"]) != split_id:
                raise HTTPException(
                    status_code=409,
                    detail="You are already in an active Grab Split. Leave it first to switch.",
                )
            members: list[str] = json.loads(row["member_ids"])
            if user["id"] not in members:
                if len(members) >= int(row["max_pax"]):
                    raise HTTPException(status_code=409, detail="This Grab Split is already full (4/4).")
                members.append(user["id"])
                connection.execute(
                    "UPDATE carpool_splits SET member_ids = ? WHERE id = ?",
                    (json.dumps(members), split_id),
                )
            updated = connection.execute(
                "SELECT * FROM carpool_splits WHERE id = ?", (split_id,)
            ).fetchone()
            released_slot = _auto_release_active_bus_seat(connection, user, service_date)
            return {
                "split": _carpool_split_payload(connection, updated, rain=payload.rain),
                "autoReleasedSlot": released_slot,
            }

    @app.post("/api/carpool/splits/{split_id}/leave")
    def leave_carpool_split(
        split_id: int, payload: CarpoolMemberInput, request: Request
    ) -> dict[str, object]:
        with database(request.app.state.database_path) as connection:
            connection.execute("BEGIN IMMEDIATE")
            user = _get_user(connection, payload.userId)
            row = connection.execute(
                "SELECT * FROM carpool_splits WHERE id = ?", (split_id,)
            ).fetchone()
            if row is None:
                raise HTTPException(status_code=404, detail="Carpool split not found.")
            if bool(row["departed"]) and user["id"] != row["host_id"]:
                raise HTTPException(
                    status_code=403,
                    detail="Only the split host can close a departed trip.",
                )
            members: list[str] = json.loads(row["member_ids"])
            remaining = [m for m in members if m != user["id"]]
            if user["id"] == row["host_id"] or len(remaining) == 0:
                connection.execute(
                    "DELETE FROM carpool_splits WHERE id = ?", (split_id,)
                )
                return {
                    "deleted": True,
                    "splitId": split_id,
                    "split": None,
                }
            paid_ids: list[str] = [
                p for p in json.loads(row["paid_ids"]) if p != user["id"]
            ]
            connection.execute(
                "UPDATE carpool_splits SET member_ids = ?, paid_ids = ? WHERE id = ?",
                (json.dumps(remaining), json.dumps(paid_ids), split_id),
            )
            updated = connection.execute(
                "SELECT * FROM carpool_splits WHERE id = ?", (split_id,)
            ).fetchone()
            return {
                "deleted": False,
                "splitId": split_id,
                "split": _carpool_split_payload(connection, updated, rain=payload.rain),
            }

    @app.post("/api/carpool/splits/{split_id}/depart")
    def depart_carpool_split(
        split_id: int, payload: CarpoolMemberInput, request: Request
    ) -> dict[str, object]:
        with database(request.app.state.database_path) as connection:
            connection.execute("BEGIN IMMEDIATE")
            user = _get_user(connection, payload.userId)
            row = connection.execute(
                "SELECT * FROM carpool_splits WHERE id = ?", (split_id,)
            ).fetchone()
            if row is None:
                raise HTTPException(status_code=404, detail="Carpool split not found.")
            if user["id"] != row["host_id"]:
                raise HTTPException(
                    status_code=403,
                    detail="Only the split host can mark the Grab as departed.",
                )
            members: list[str] = json.loads(row["member_ids"])
            if len(members) < int(row["min_pax"]):
                raise HTTPException(
                    status_code=409,
                    detail=f"Need at least {row['min_pax']} pax to depart.",
                )
            connection.execute(
                "UPDATE carpool_splits SET departed = 1 WHERE id = ?", (split_id,)
            )
            updated = connection.execute(
                "SELECT * FROM carpool_splits WHERE id = ?", (split_id,)
            ).fetchone()
            return {
                "split": _carpool_split_payload(connection, updated, rain=payload.rain)
            }

    @app.post("/api/carpool/splits/{split_id}/toggle-paid")
    def toggle_carpool_paid(
        split_id: int, payload: CarpoolTogglePaidInput, request: Request
    ) -> dict[str, object]:
        with database(request.app.state.database_path) as connection:
            connection.execute("BEGIN IMMEDIATE")
            actor = _get_user(connection, payload.userId)
            target_id = payload.targetUserId.strip().upper()
            row = connection.execute(
                "SELECT * FROM carpool_splits WHERE id = ?", (split_id,)
            ).fetchone()
            if row is None:
                raise HTTPException(status_code=404, detail="Carpool split not found.")
            members: list[str] = json.loads(row["member_ids"])
            if target_id not in members:
                raise HTTPException(status_code=404, detail="Member not in this split.")
            if target_id == row["host_id"]:
                raise HTTPException(status_code=409, detail="Host already fronted the Grab fare.")
            if actor["id"] != row["host_id"]:
                raise HTTPException(
                    status_code=403,
                    detail="Only the split host can confirm payments.",
                )
            paid_ids: list[str] = json.loads(row["paid_ids"])
            if target_id in paid_ids:
                paid_ids = [p for p in paid_ids if p != target_id]
            else:
                paid_ids.append(target_id)
            connection.execute(
                "UPDATE carpool_splits SET paid_ids = ? WHERE id = ?",
                (json.dumps(paid_ids), split_id),
            )
            updated = connection.execute(
                "SELECT * FROM carpool_splits WHERE id = ?", (split_id,)
            ).fetchone()
            return {
                "split": _carpool_split_payload(connection, updated, rain=payload.rain)
            }

    @app.post("/api/demo/fast-forward-departure")
    def fast_forward_departure(
        payload: FastForwardDepartureInput, request: Request
    ) -> dict[str, object]:
        service_date = _next_service_date()
        departed_slot = _format_time(_parse_time(payload.slot))
        next_slot = _format_time(_parse_time(departed_slot) + timedelta(minutes=20))
        next_predicted = _format_time(_parse_time(next_slot) + timedelta(minutes=5))
        with database(request.app.state.database_path) as connection:
            connection.execute("BEGIN IMMEDIATE")
            connection.execute(
                """
                UPDATE shuttles
                SET status = 'Departed'
                WHERE service_date = ? AND direction = ? AND slot_time = ?
                """,
                (service_date.isoformat(), payload.direction, departed_slot),
            )
            standby_rows = connection.execute(
                """
                SELECT * FROM reservations
                WHERE service_date = ? AND direction = ? AND assigned_slot = ?
                  AND seat_status = 'full_standby' AND boarding_status = 'reserved'
                ORDER BY id ASC
                """,
                (service_date.isoformat(), payload.direction, departed_slot),
            ).fetchall()

            promoted_count = 0
            for row in standby_rows:
                next_shuttle = _ensure_shuttle(
                    connection, payload.direction, next_slot, service_date
                )
                connection.execute(
                    "UPDATE shuttles SET booked_count = MIN(capacity, booked_count + 1) WHERE id = ?",
                    (next_shuttle["id"],),
                )
                connection.execute(
                    """
                    UPDATE reservations
                    SET assigned_slot = ?,
                        predicted_boarding_time = ?,
                        seat_status = 'priority',
                        promoted_from_standby = 1,
                        shuttle_id = ?,
                        ai_reason = ?
                    WHERE id = ?
                    """,
                    (
                        next_slot,
                        next_predicted,
                        next_shuttle["id"],
                        f"{departed_slot} departed full · Auto-upgraded to Priority Seat on {next_slot}",
                        row["id"],
                    ),
                )
                promoted_count += 1

            return {
                "departedSlot": departed_slot,
                "nextSlot": next_slot,
                "promotedCount": promoted_count,
            }

    dist_dir = Path(__file__).resolve().parent.parent / "dist"
    if dist_dir.is_dir():
        assets_dir = dist_dir / "assets"
        if assets_dir.is_dir():
            app.mount("/assets", StaticFiles(directory=assets_dir), name="assets")

        @app.get("/{full_path:path}", include_in_schema=False)
        def serve_spa(full_path: str) -> FileResponse:
            if full_path.startswith("api/"):
                raise HTTPException(status_code=404, detail="Not found")
            candidate = (dist_dir / full_path).resolve()
            if (
                full_path
                and candidate.is_file()
                and dist_dir.resolve() in candidate.parents
            ):
                return FileResponse(candidate)
            return FileResponse(dist_dir / "index.html")

    return app


app = create_app()

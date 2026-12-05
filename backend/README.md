# JomShuttle backend

The MVP API uses FastAPI and SQLite. It creates `jomshuttle.sqlite3` in this
folder on first start and seeds demo users, weekday schedules, and a sample
fleet. The database is local runtime data and is not committed.

## Run locally

From the project root:

```powershell
python -m venv backend\.venv
backend\.venv\Scripts\Activate.ps1
pip install -r backend\requirements.txt
uvicorn backend.main:app --reload
```

In another terminal, run the frontend from the project root with `npm run dev`.
Vite proxies `/api` requests to `http://localhost:8000`.

Demo sign-ins are `S001`, `S002`, and `ADMIN01`. Passwords are accepted but not
validated for this MVP. Newly registered students have pending timetable sync
and cannot use synced RSVP until a schedule is added.

Open `http://localhost:8000/docs` to inspect the API. The allocator in
`allocator.py` is a deterministic placeholder because no teammate
`allocate_slot()` implementation is present in this repository.

Run the API tests with the development dependencies:

```powershell
pip install -r backend\requirements-dev.txt
python -m unittest discover -s backend\tests
```

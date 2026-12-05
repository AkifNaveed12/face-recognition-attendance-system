# Rollcall

Rollcall takes attendance by face at a shared kiosk by the door. People walk up and blink: the blink proves a live person is there, and then the server matches the face. They're stamped in.

It has two kinds of workspace:

- **Office:** check-in on arrival and check-out on leaving, with hours on site.
- **School:** one morning check-in that is marked present, late or absent.

Live app: https://face-recognition-attendance-system-jet.vercel.app  ·  API: https://face-recognition-attendance-system-i12q.onrender.com

## What's in it

- **Workspaces (multi-tenant):** sign up to create a workspace. People join with an invite code, and an admin approves them. Roles are owner, admin and member.
- **Kiosk:** an admin starts a kiosk on any laptop or tablet. It gets its own revocable token and can't reach admin pages. Liveness (a blink) runs in the browser with MediaPipe. Matching runs on the API with OpenCV YuNet + SFace (ONNX, about 40 MB of RAM).
- **Admin:**
  - an overview with today, the trend, arrival times, weekdays, departments, and who needs attention;
  - the day register with manual marks;
  - people CRUD with face enrollment;
  - department heatmaps;
  - reports with CSV export;
  - settings for hours, grace period, working days, match strictness, the invite code and kiosk sign-out.
- **Members:** a personal attendance card with a GitHub-style year heatmap, a streak, usual arrival time and hours; plus account settings.
- **Privacy:** faces are stored as 128-number embeddings. Enrollment photos are never saved.

## Stack

| Part | Tech | Hosting |
|---|---|---|
| Web | React 19, Vite, Tailwind v4, TanStack Query, Recharts, MediaPipe Tasks | Vercel |
| API | FastAPI, SQLAlchemy 2, OpenCV DNN (YuNet + SFace), JWT | Render (free) |
| Database | Postgres | Neon |

## Run locally

```bash
# API (SQLite by default; set DATABASE_URL for Postgres)
pip install -r requirements-backend.txt
python -m backend_api.face          # downloads the two ONNX models once
uvicorn backend_api.main:app --reload

# Web
cd frontend && npm install && npm run dev   # http://localhost:5173
```

Copy `.env.example` to `.env` to set `DATABASE_URL`, `JWT_SECRET_KEY` and `FRONTEND_URL`. Tests: `pytest tests`.

## Deploy

- **API:** `render.yaml` builds with `pip install -r requirements-backend.txt && python -m backend_api.face`. Set `DATABASE_URL` (Neon) and `FRONTEND_URL` in Render; `JWT_SECRET_KEY` is generated.
- **Web:** Vercel with root `frontend/`. `VITE_API_URL` comes from `frontend/.env.production`.

## Known limits

- The free Render tier sleeps after 15 idle minutes. The web app shows a "waking up" notice, and an open kiosk pings the API every 8 minutes to keep it awake.
- Liveness runs on the kiosk device, so the server trusts the kiosk token. Revoke a lost kiosk from Settings.
- The database schema is created with `create_all` and there are no migrations yet. Add Alembic before changing columns.
- The rate limiting is in-memory and per instance.

# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Organization admins**: office managers, HR staff, school administrators. They set up a workspace, add and approve people, enroll faces, watch who is in today, chase absences and export reports. They use it at a desk on a laptop, a few minutes at a time, several times a day.
- **Members**: employees (Office workspaces) or students (School workspaces). They check in at a shared kiosk, then occasionally open their own profile to see their attendance record, streaks and history, and to manage their password.
- **The kiosk**: a shared tablet or laptop at the entrance, opened by an admin and left running. The people using it are walking past, have a couple of seconds, may be in poor lighting, and read nothing longer than a word or two.

## Product Purpose

Rollcall marks attendance by face. A person walks up to the kiosk, blinks, and is checked in (and, in Office workspaces, checked out). There are no cards, no PINs and no sign-in sheet. Admins get an accurate, live record and the analytics to act on it. Success means attendance takes seconds per person, buddy-punching with a photo doesn't work, and an admin can answer "who's missing today, and who is chronically late" without exporting a spreadsheet.

## Positioning

Face match plus liveness (a blink challenge) at a shared kiosk, running on the organization's own workspace. It needs no hardware beyond a device with a camera. The same product adapts to two attendance models: Office (check-in and check-out, hours worked, late arrivals) and School (one morning check-in, present/late/absent).

## Operating Context

- Workspace sign-up creates an organization and its owner admin, and picks the sector (Office or School), working days, start time, late threshold and timezone.
- Members join with an invite code, then an admin approves them and enrolls their face from a photo or a live capture.
- The kiosk runs all day on one device; the backend is on a free tier that sleeps when idle, so cold starts of up to about a minute are a real condition the UI must handle honestly.
- Admins export CSV reports by date range, department and person.

## Capabilities and Constraints

- Face detection and recognition: OpenCV YuNet + SFace (ONNX) on the backend; liveness (blink) in the browser with MediaPipe.
- Backend: FastAPI. Database: Postgres (Neon) in production, SQLite locally.
- Frontend: React 19, Vite, Tailwind v4, deployed on Vercel.
- Roles: owner/admin, member. Data is isolated per organization.
- Terminology is sector-aware: "Employees / Departments" in Office, "Students / Classes" in School.

## Evidence on Hand

No customers, testimonials, logos, usage numbers, accuracy benchmarks or pricing exist. Marketing surfaces must not invent any of them. Claims are limited to what the product mechanically does.

## Product Principles

1. **Seconds at the door.** The kiosk is judged by how fast and certain a walk-up check-in feels.
2. **Honest data.** Show real numbers or a clear empty state; never placeholder figures.
3. **Admins answer questions, not read tables.** Every analytics view should answer a concrete question (who's absent, who's late, which department is slipping).
4. **One product, two sectors.** Office and School differ in rules and words, not in quality.

## Accessibility & Inclusion

WCAG 2.2 AA for admin and member surfaces. The kiosk must be readable at arm's length and must not rely on color alone for success or failure.

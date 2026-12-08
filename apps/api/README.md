# MessFlow API

## Endpoints
- `POST /api/auth/register-mess` — create a contractor workspace and manager.
- `POST /api/auth/login` — obtain a JWT using mess slug, email and password.
- `POST /api/meals` / `GET /api/meals` — record and list meal attendance.
- `GET /api/students` — list active students in the authenticated mess.
- `POST /api/students` — manually add one student.
- `POST /api/students/import` — import reviewed student rows from an uploaded roster extraction.
- `PUT /api/students/:id` — edit a student.
- `GET /api/auth/payment-method/:messSlug` — retrieve public payment instructions.
- `PUT /api/auth/payment-method` — update the manager's mess-specific collection method.

All student-management routes require a manager/staff JWT. Tenant ID is taken from the verified JWT, never the request body. Import is capped at 1,000 rows, normalizes email addresses, skips duplicates within the mess, and writes an audit record.

## Roster extraction
The web app extracts CSV/XLS/XLSX, digital/scanned PDFs and image files in the browser. The contractor reviews and edits extracted rows before submitting them. OCR is currently English-only and uncertain fields must be checked manually.

## Local development
Configure `DATABASE_URL` and `JWT_SECRET` in `apps/api/.env`, then run Prisma generate/migrate and `pnpm dev`.

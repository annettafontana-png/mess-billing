# MessFlow — Mess Billing SaaS

Multi-tenant college mess attendance, billing and inventory platform.

## Workflow
1. Contractor/staff selects students and confirms breakfast, lunch or dinner.
2. Every confirmation creates an auditable meal-ledger record.
3. Student receives a notification record and can review/dispute the entry.
4. Add-ons (paneer, curd, etc.) save the item name and price snapshot at the time of service.
5. Monthly bills are generated from confirmed meals and add-ons.
6. Students follow the payment instructions configured by their mess (for example, scan its UPI QR or use SBI Collect). Automated gateway reconciliation will be added after per-mess provider selection.
7. Contractors maintain student rosters and stock levels.

## Stack
- Next.js App Router + TypeScript PWA
- NestJS + TypeScript API
- PostgreSQL (Neon recommended) + Prisma
- Per-mess payment collection setup (UPI QR, SBI Collect, other manual methods); payment-gateway adapters are deferred until each mess selects a provider
- Redis + BullMQ for notification and billing jobs (planned)
- Web Push / VAPID (planned)
- PDF extraction plus human review before student import (planned)
- Cloudflare R2 for uploaded documents (planned)

## Local setup
Requires Node.js 20+, pnpm 9+, Docker.

```sh
cp apps/api/.env.example apps/api/.env
docker compose up -d
pnpm install
pnpm --filter @mess/api prisma:generate
pnpm --filter @mess/api prisma:migrate
pnpm dev
```

Web: http://localhost:3000 · API: http://localhost:4000/api

Set DATABASE_URL and JWT_SECRET privately in your environment. Never commit secrets.

## Contractor onboarding and payment collection

- `POST /api/auth/register-mess` creates the mess, its manager account and its payment collection setup in one database operation.
- `GET /api/auth/payment-method/:messSlug` returns the public payment instructions for a mess.
- `PUT /api/auth/payment-method` lets the authenticated mess manager change the method and instructions.
- Supported setup choices: `UPI_QR`, `SBI_COLLECT`, `OTHER_MANUAL`, and `GATEWAY_LATER`.
- UPI setup can store a UPI ID, QR image URL and instructions. QR file upload/storage is a follow-up; the current signup accepts a hosted image URL.
- SBI Collect setup stores the educational institution name and the instructions students should follow in the SBI Collect portal. MessFlow does not log into SBI Collect or claim automatic payment verification.
- Gateway credentials are not requested during signup. A later gateway adapter will be configured per mess, so one contractor's provider will not be imposed on another.
- The previous platform-wide Razorpay payment-link creation endpoint is deliberately disabled until tenant-specific gateway selection and credentials are implemented. The old webhook handler is retained for development, but no new Razorpay links can be created through the app.


## Tenant security
Every operational row is scoped by messId. Tenant scope comes from the verified JWT, never a client-provided mess ID. Students may only read their own meals and bills. Staff actions should be role-checked and corrections audited.

## Credential warning
The removed legacy Django source remains available in earlier Git commits. If any real database/API credential was ever committed there, rotate it immediately; deleting a file from the latest commit does not remove it from Git history.

## Status
MVP foundation. Implemented: PWA shell, NestJS API, tenant-aware schema, JWT login, contractor signup with manager creation, per-mess payment collection setup and public payment-instructions endpoint, meal record/list endpoints. Payment gateway automation is intentionally deferred. Still pending: student/staff onboarding, QR file upload/storage, PDF roster import/review, add-on administration, actual web-push delivery, disputes, inventory CRUD, monthly bill generation, student payment UI, automated tests, migrations and deployment automation. Not production-ready until migrations and tests are completed.

# MessFlow — Mess Billing SaaS

Multi-tenant college mess attendance, billing and inventory platform.

## Workflow
1. Contractor/staff selects students and confirms breakfast, lunch or dinner.
2. Every confirmation creates an auditable meal-ledger record.
3. Student receives a notification record and can review/dispute the entry.
4. Add-ons (paneer, curd, etc.) save the item name and price snapshot at the time of service.
5. Monthly bills are generated from confirmed meals and add-ons.
6. Students pay issued bills online; verified payment-provider webhooks mark bills as paid.
7. Contractors maintain student rosters and stock levels.

## Stack
- Next.js App Router + TypeScript PWA
- NestJS + TypeScript API
- PostgreSQL (Neon recommended) + Prisma
- Razorpay Payment Links for UPI/card checkout and server-verified webhook reconciliation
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

## Online payments (Razorpay)
1. Create and activate a Razorpay merchant account and complete its business KYC.
2. Add RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET and RAZORPAY_WEBHOOK_SECRET to the API deployment environment. Use test-mode keys first.
3. Configure a Razorpay webhook URL: `https://YOUR_API_HOST/api/payments/webhook/razorpay`.
4. Subscribe to the `payment_link.paid` event and use the exact webhook secret configured in the API environment.
5. Run the Prisma migration after pulling the changes, then test a payment in Razorpay test mode before enabling live mode.

API:
- `POST /api/payments/bills/:billId/link` — authenticated student or mess staff creates a payment link for an issued bill.
- `POST /api/payments/webhook/razorpay` — public provider webhook; HMAC signature is verified against the raw request body before any bill is marked paid.

Only a verified `payment_link.paid` webhook with the full bill amount paid changes the bill to `PAID`. A browser redirect, screenshot, or client-side "I paid" action is never treated as proof of payment. Static personal UPI QR codes cannot provide reliable bill-level automatic reconciliation.

## Tenant security
Every operational row is scoped by messId. Tenant scope comes from the verified JWT, never a client-provided mess ID. Students may only read their own meals and bills. Staff actions should be role-checked and corrections audited.

## Credential warning
The removed legacy Django source remains available in earlier Git commits. If any real database/API credential was ever committed there, rotate it immediately; deleting a file from the latest commit does not remove it from Git history.

## Status
MVP foundation plus initial payment integration. Implemented: PWA shell, NestJS API, tenant-aware schema, JWT login, meal record/list endpoints, Razorpay Payment Link creation, signature-verified payment webhook, and bill paid reconciliation. Still pending: tenant/user onboarding, PDF roster import/review, add-on administration, actual web-push delivery, disputes, inventory CRUD, monthly bill generation, frontend API wiring/payment UI, automated tests, migrations and deployment automation. Not production-ready until migrations, tests and end-to-end payment verification are completed.

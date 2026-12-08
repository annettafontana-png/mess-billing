# MessFlow — Mess Billing SaaS

Multi-tenant college mess attendance, billing and inventory platform.

## Workflow
1. Contractor/staff selects students and confirms breakfast, lunch or dinner.
2. Every confirmation creates an auditable meal-ledger record.
3. Student receives a notification and can review/dispute the entry.
4. Add-ons (paneer, curd, etc.) save the item name and price snapshot at the time of service.
5. Monthly bills are generated from confirmed meals and add-ons.
6. Contractors maintain student rosters and stock levels.

## Stack
- Next.js App Router + TypeScript PWA
- NestJS + TypeScript API
- PostgreSQL (Neon recommended) + Prisma
- Redis + BullMQ for notification and billing jobs
- Web Push / VAPID
- PDF extraction plus human review before student import
- Cloudflare R2 for uploaded documents

## Local setup
Requires Node.js 20+, pnpm 9+, Docker.

```sh
cp .env.example .env
docker compose up -d
pnpm install
pnpm --filter @mess/api prisma:generate
pnpm --filter @mess/api prisma:migrate
pnpm dev
```

Web: http://localhost:3000 · API: http://localhost:4000/api

Set DATABASE_URL and JWT_SECRET privately in .env. Never commit secrets.

## Tenant security
Every operational row is scoped by messId. Tenant scope comes from the verified JWT, never a client-provided mess ID. Students may only read their own meals and bills. Staff actions should be role-checked and corrections audited.

## Credential warning
The removed legacy Django source remains available in earlier Git commits. If any real database/API credential was ever committed there, rotate it immediately; deleting a file from the latest commit does not remove it from Git history.

## Status
MVP foundation only: PWA shell, NestJS API, tenant-aware schema, JWT login and meal record/list endpoints. Student onboarding, PDF import review, add-on administration, push delivery worker, disputes, inventory CRUD, monthly bill generation, payments, tests and deployment automation remain to be implemented and tested. Not production-ready yet.

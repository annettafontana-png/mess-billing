# Mess Billing

Multi-tenant mess operations platform.

## Stack
- Next.js App Router PWA
- NestJS + TypeScript API
- PostgreSQL + Prisma
- Redis + BullMQ background jobs
- Web Push notifications

## Local development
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

## Product flows
Contractor records meals; student receives a push alert and can dispute an individual meal. Add-ons retain price snapshots. Monthly bills aggregate meal and add-on ledger entries. Mess managers maintain student rosters and inventory.

## Security
Never commit secrets. Tenant scope must come from the authenticated identity, not client-supplied mess IDs. Rotate the Supabase credential exposed in the legacy Django ZIP; this rebuild does not use it.

## Status
This is an initial architecture scaffold, not production-ready. Authentication onboarding, complete dispute workflows, push delivery jobs, student import, stock CRUD, bill generation, QR scanning, payment integration, tests and deployment automation remain to be implemented and verified.
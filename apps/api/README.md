# MessFlow API

## Endpoints currently scaffolded
- `POST /api/auth/login` — login with mess slug, email and password.
- `POST /api/meals` — staff records one student meal. Add-ons snapshot the active catalog price.
- `GET /api/meals` — staff lists meals for their mess; students only see their own. Optional `serviceDate=YYYY-MM-DD`.

Meal endpoints require `Authorization: Bearer <JWT>`. Tenant ID comes from the verified JWT, never the request body.

Run Prisma generation and migrations after configuring `DATABASE_URL`.
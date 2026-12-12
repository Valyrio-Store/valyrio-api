# Valyrio API

REST API for the Valyrio store: catalog, cart, PayPal checkout, orders, invoices, users and sales reports.

Node 20+, Express, TypeScript (strict), Prisma + PostgreSQL, Supabase Storage, PayPal.

## Run it

```bash
npm install
cp .env.example .env        # fill in the values
npx prisma migrate deploy   # apply migrations
npm run prisma:seed         # roles: 1 = admin, 2 = customer
npm run dev                 # http://localhost:3000
```

| Script | What it does |
|---|---|
| `npm run dev` | Dev server with reload |
| `npm run build` / `npm start` | Compile to `dist/` and run it |
| `npm run typecheck` | Type-check without emitting |
| `npm test` | Unit and HTTP tests (no database needed) |

The app refuses to start when a required variable is missing or invalid (see `src/config/env.ts`).

Interactive docs: `http://localhost:3000/api/docs`. The source of truth is [`docs/openapi.yaml`](docs/openapi.yaml). Health check: `GET /health`.

## Architecture

Clean Architecture, split by module. Dependencies only point inwards: `presentation → application → domain`, and `infrastructure` implements the interfaces (ports) that `domain` and `application` define.

```
src/
  main.ts                  Starts the server
  app.ts                   Express setup (security headers, CORS, JSON, error handling)
  container.ts             Composition root: the only place that picks implementations
  config/env.ts            Validated environment variables
  shared/
    domain/                AppError subclasses, roles, authenticated user
    application/           Ports shared by modules (file storage), access rules
    http/                  validate, authenticate/authorize, upload, error handler
    infrastructure/        Prisma client, Supabase file storage
  modules/<name>/
    domain/                Entities and repository interfaces (no framework imports)
    application/           Use cases (services) and ports to external systems
    infrastructure/        Prisma repositories, PayPal, Google, bcrypt, JWT, mailer
    presentation/          Routes, controllers and zod schemas
```

Modules: `auth`, `users`, `products`, `cart`, `payments`, `orders`, `invoices`, `reports`.

Business rules live in `application/` and are tested with in-memory fakes, so they run without a database or network.

## Conventions

- **URLs:** `/api/v1`, plural kebab-case nouns, no verbs, HTTP method carries the action.
- **Status codes:** `200` read/update, `201` create (with `Location` when a resource is created), `204` no body, `400` invalid request, `401` not authenticated, `403` not allowed, `404` not found, `409` conflict, `422` business rule broken (stock, empty cart), `502` PayPal failed.
- **Responses:** `{ "data": ... }`. Errors: `{ "error": { "code", "message", "details?" } }`. Unexpected errors never expose internals.
- **Auth:** `Authorization: Bearer <token>`. Admin-only routes use `authorize(Role.ADMIN)`. A customer only reaches their own data; other people's resources answer `403`/`404`.
- **Validation:** every body, query and path parameter goes through zod.
- **Fields:** English camelCase in the API. Database table and column names are unchanged (Prisma `@@map`/`@map`).

## Endpoints

| Method | Path | Access |
|---|---|---|
| POST | `/auth/register`, `/auth/login`, `/auth/google` | public |
| POST | `/auth/forgot-password`, `/auth/reset-password` | public |
| GET | `/users` | admin |
| GET, PATCH | `/users/{userId}` | owner or admin |
| PATCH | `/users/{userId}/status` | admin |
| GET | `/users/{userId}/orders`, `/users/{userId}/invoices` | owner or admin |
| GET | `/products`, `/products/{id}` | public |
| POST, PUT, DELETE | `/products`, `/products/{id}` | admin |
| GET | `/products/inventory-summary` | admin |
| GET | `/cart` | customer |
| POST, PATCH, DELETE | `/cart/items`, `/cart/items/{itemId}` | customer |
| POST | `/payments`, `/payments/{paypalOrderId}/capture` | customer |
| GET | `/orders` | admin |
| GET | `/invoices/{id}` | owner or admin |
| GET | `/reports/sales-summary` | admin |
| POST | `/reports/biweekly` | admin |

## Migrating from the old API (breaking)

| Before | Now |
|---|---|
| `/api/auth/*` | `/api/v1/auth/*` (`/auth/reset-password/:token` → body `{ token, newPassword }`) |
| `GET /api/user/profile/:id` | `GET /api/v1/users/{userId}` |
| `PUT /api/user/updateuserdata/:id` | `PATCH /api/v1/users/{userId}` (file field `avatar`) |
| `GET /api/user/AllUsers/` | `GET /api/v1/users` |
| `PUT /api/user/State/` | `PATCH /api/v1/users/{userId}/status` with `{ status: "active" \| "inactive" }` |
| `GET /api/products/resumenInventario` | `GET /api/v1/products/inventory-summary` |
| `GET /api/products/carrito/:userId` | `GET /api/v1/cart` (user comes from the token) |
| `POST /api/products/carrito` | `POST /api/v1/cart/items` |
| `PUT /api/products/updateProductItem/:id` | `PATCH /api/v1/cart/items/{itemId}` |
| `DELETE /api/products/carrito/:cartId/item/:itemId` | `DELETE /api/v1/cart/items/{itemId}` |
| `GET /api/orders/all/:userId` | `GET /api/v1/users/{userId}/orders` |
| `GET /api/orders/all/` | `GET /api/v1/orders` |
| `GET /api/invoices/all/:userId` | `GET /api/v1/users/{userId}/invoices` |
| `GET /api/invoices/factura/:id` | `GET /api/v1/invoices/{id}` (single object, not an array) |
| `POST /api/payments/orders` | `POST /api/v1/payments` |
| `POST /api/payments/orders/:id/capture` | `POST /api/v1/payments/{paypalOrderId}/capture` |
| `GET /api/stats/ventas-mensuales` | `GET /api/v1/reports/sales-summary` |
| `POST /api/stats/generarReporteQuincenal` | `POST /api/v1/reports/biweekly` |

Request and response bodies also changed: every success is wrapped in `data`, fields are in English, and the user id is no longer sent in the body (it comes from the token).

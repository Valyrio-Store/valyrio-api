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

## Deploying (Render + Supabase)

`render.yaml` is a Render Blueprint. In Render choose **New → Blueprint**, pick this repository and fill in the
environment variables it asks for (see `.env.example` for what each one is). Every start of the service runs
`prisma migrate deploy`, then the idempotent seed (roles and the first admin from `SEED_ADMIN_*`), then the API.

- **Back up the database first.** Migrations drop the unused legacy tables (`INVENTARIO`, `MATERIAL`, `PRO_SERIGRAFIADO`,
  `PRO_POSTERS`, `PRO_IMPRESION`) and restructure orders. If the database holds real data, take a Supabase backup
  (or `pg_dump`) before the first deploy.
- `DATABASE_URL` is the Supabase transaction pooler (port 6543, with `?pgbouncer=true`); `DIRECT_URL` is the
  session pooler (port 5432), which migrations use.
- `CORS_ORIGINS` and `FRONTEND_URL` must be the web's public address.
- The abandoned-cart reminder is a separate job (`npm run jobs:abandoned-carts`); a commented cron service is in `render.yaml`.
- Health check: `GET /health`.
- **Free plan sleeps.** A free Render instance spins down after 15 minutes without traffic and takes up to a minute to wake
  (every start also runs the migrations and the seed). To keep it awake for a demo, point an uptime monitor (for example
  UptimeRobot) at `https://<your-service>.onrender.com/health` every 5 minutes: 750 free hours a month cover one service
  running all month. For real customers move to a paid plan by changing `plan: free` to `plan: starter` in `render.yaml`.
- A free Supabase project can also pause after a period of inactivity: check the project's plan and status before relying on it.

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

## How buying works

Anyone can browse products. Adding to the cart and buying need an account (email and password, or Google).
Customers in Nicaragua often prefer to pay through the store's WhatsApp, so both ways are supported:

| | PayPal | WhatsApp |
|---|---|---|
| Start | `POST /payments/paypal` (freezes cart, prices and delivery data) | `POST /orders` with `paymentMethod: "whatsapp"` |
| Then | The client approves in PayPal, then `POST /payments/paypal/{id}/capture` | Open the returned `whatsappUrl`; an admin confirms the payment |
| Order starts as | `confirmed` (paid), invoice issued | `pending_payment`, stock reserved |
| Currency | Charged in USD, stored with the exchange rate used | Córdobas |

PayPal safety: the capture only works for the user who started the payment, the amount PayPal charged must equal the
frozen one, and repeating or retrying a capture returns the same order (it never records a sale twice).

### Order tracking

```
pending_payment ─► confirmed ─► preparing ─► out_for_delivery ─► delivered
        └──────────────┴────────────┴─────────────┴──► cancelled
```

Orders only move forward. An admin moves them with `PATCH /orders/{id}/status` (optional `note`, e.g. the courier's
name). Every change is saved in the order's `timeline`, which the customer sees in `GET /orders/{id}`.
Confirming an order issues its invoice. Cancelling returns the stock; a cancelled PayPal order is flagged
`refundPending` and must be refunded by hand in PayPal. A customer can cancel their own order only while it is
`pending_payment`. Reports count only paid, non-cancelled orders, in córdobas.

### Couriers

A courier is an account with role 3. An admin creates it with `POST /users` (`role: "courier"`) and gives each order
a courier with `PATCH /orders/{id}/courier` (`{ "courierId": 7 }`, or `null` to remove it). The customer sees who is
bringing the order in the timeline. The courier works from `GET /me/deliveries` (their paid, undelivered orders, with the
address and phone) and can only mark an order `out_for_delivery` or `delivered`. Everything else stays with admins.

### Emails to customers

The store writes to customers at these moments (no code change needed for any of them):

| When | Email |
|---|---|
| Account created (email or Google) | Welcome, "descubre más" |
| Product added to the cart | The product as it is in the cart |
| Order placed | WhatsApp: asks to send the order. PayPal: payment received |
| Status changes to confirmed, preparing, out for delivery, delivered, cancelled | Status update (out for delivery names the courier) |
| Cart idle for 3 days | One reminder with the cart contents |

Design: black and gold on ivory, the colors of the storefront, with the Valyrio logo (`assets/email/logo.png`, sent inside
each email so it shows even when the client blocks images), a progress bar for order status, and the store's Instagram,
WhatsApp and address in the footer. Those details come from `STORE_NAME`, `STORE_TAGLINE`, `STORE_INSTAGRAM`, `STORE_ADDRESS`,
`STORE_CITY`, `STORE_FREE_SHIPPING_FROM` and `STORE_WHATSAPP_NUMBER`. `STORE_LOGO_URL` replaces the bundled logo. Links go to `FRONTEND_URL`.
The password recovery email uses the same design.
Admins can change the words of every email, the store name, tagline, footer and logo, switch emails off and send themselves a test, without touching code (see below).
Sending uses the Gmail account in `MAIL_USER`/`MAIL_PASS`. A failed email is logged and never fails the request that caused it.

The abandoned-cart reminder is not triggered by a request, so it needs a daily scheduler that runs:

```
npm run jobs:abandoned-carts
```

Each cart gets at most one reminder; a change to the cart re-arms it. Any scheduler works (a cron job on the hosting platform, or GitHub Actions on a schedule).

### Editing the emails (admin)

The structure of each email (logo band, tracker, product list, delivery cards) is fixed; the admin edits the words around it.
For each email: subject, small heading (`eyebrow`), title, intro, message, closing line and button label. Texts can use
`{{variables}}` (each email lists its own: `{{firstName}}`, `{{storeName}}`, `{{orderCode}}`, `{{productName}}`, `{{courierName}}`),
`**bold**`, and blank lines for new paragraphs. Using a variable an email does not offer is rejected on save. Anything left
unedited keeps the text that ships with the API, so shipped improvements reach emails the admin never touched.

- `GET /email-templates`: every email, with its current text, the shipped text, what was customized and its variables.
- `PUT /email-templates/{key}`: `{ "copy": { "title": "..." }, "enabled": true }`. A field set to `null` goes back to the shipped text.
- `DELETE /email-templates/{key}`: restore the whole email and switch it on.
- `POST /email-templates/{key}/preview`: renders it with sample data (accepts an unsaved `copy` draft) for a live preview.
- `POST /email-templates/{key}/test`: sends the sample to the signed-in admin's own address.
- `GET`/`PUT /email-settings` and `POST /email-settings/logo`: store name, tagline, footer note and logo for all emails. The logo is stored in `SUPABASE_BRANDING_BUCKET` (default `products`).

The password recovery email can be edited but not switched off.

## Admins

Customers register themselves. Admins and couriers are created by an admin with `POST /users` (`role: "admin"` or `"courier"`).
The very first one comes from the seed: set `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD` and run `npm run prisma:seed`.

## Endpoints

| Method | Path | Access |
|---|---|---|
| POST | `/auth/register`, `/auth/login`, `/auth/google` | public |
| POST | `/auth/forgot-password`, `/auth/reset-password` | public |
| GET, PATCH | `/me` | signed in |
| GET | `/me/orders`, `/me/invoices` | signed in |
| GET | `/me/deliveries` | courier |
| GET, POST | `/users` (filters: `status`, `role`, `search`; POST creates an admin or courier) | admin |
| GET | `/users/{userId}` (with purchase totals) | admin |
| PATCH | `/users/{userId}/status` | admin |
| GET | `/products`, `/products/{id}` | public |
| POST, PUT, DELETE | `/products`, `/products/{id}` (DELETE archives) | admin |
| GET | `/products/inventory-summary` | admin |
| GET | `/cart` | customer |
| POST, PATCH, DELETE | `/cart/items`, `/cart/items/{itemId}` | customer |
| POST | `/payments/paypal`, `/payments/paypal/{paypalOrderId}/capture` | customer |
| POST | `/orders` (WhatsApp checkout) | customer |
| GET | `/orders` (filters: `status`, `paymentMethod`, `userId`, `courierId`, `from`, `to`), `/orders/counts` | admin |
| GET | `/orders/{id}` | owner, assigned courier or admin |
| PATCH | `/orders/{id}/status` | admin (customer: cancel own unpaid order; courier: out for delivery / delivered) |
| PATCH | `/orders/{id}/courier` | admin |
| GET | `/invoices/{id}` | owner or admin |
| GET | `/reports/sales-summary` | admin |
| POST | `/reports/biweekly` | admin |

Lists are paginated: `?page=1&limit=20`, answered as `{ data, meta: { page, limit, total } }`.

## Upgrading from the previous version (breaking)

| Before | Now |
|---|---|
| `GET, PATCH /users/{userId}` (own profile) | `GET, PATCH /me` |
| `GET /users/{userId}/orders` | `GET /me/orders` (admin: `GET /orders?userId=`) |
| `GET /users/{userId}/invoices` | `GET /me/invoices` |
| `POST /payments` | `POST /payments/paypal` with `{ delivery }` |
| `POST /payments/{id}/capture` | `POST /payments/paypal/{id}/capture` (returns the full order) |
| `GET /orders` (array) | `GET /orders` (paginated, filters) |
| `DELETE /products/{id}` marked the product sold out | archives it (`status: "archived"`) |
| Sales reports in USD | Córdobas, paid orders only, store time zone |

New required setting: `STORE_WHATSAPP_NUMBER`. `JWT_EXPIRES_IN` now defaults to `15m`: sessions expire 15 minutes after login and the web app signs the user out when the API answers 401.
The migration turns every existing order into a `delivered` PayPal order in USD, with its total in córdobas
estimated at 36.5 per dollar.

## Migrating from the old API (breaking)

| Before | Now |
|---|---|
| `/api/auth/*` | `/api/v1/auth/*` (`/auth/reset-password/:token` → body `{ token, newPassword }`) |
| `GET /api/user/profile/:id` | `GET /api/v1/me` |
| `PUT /api/user/updateuserdata/:id` | `PATCH /api/v1/me` (file field `avatar`) |
| `GET /api/user/AllUsers/` | `GET /api/v1/users` |
| `PUT /api/user/State/` | `PATCH /api/v1/users/{userId}/status` with `{ status: "active" \| "inactive" }` |
| `GET /api/products/resumenInventario` | `GET /api/v1/products/inventory-summary` |
| `GET /api/products/carrito/:userId` | `GET /api/v1/cart` (user comes from the token) |
| `POST /api/products/carrito` | `POST /api/v1/cart/items` |
| `PUT /api/products/updateProductItem/:id` | `PATCH /api/v1/cart/items/{itemId}` |
| `DELETE /api/products/carrito/:cartId/item/:itemId` | `DELETE /api/v1/cart/items/{itemId}` |
| `GET /api/orders/all/:userId` | `GET /api/v1/me/orders` |
| `GET /api/orders/all/` | `GET /api/v1/orders` |
| `GET /api/invoices/all/:userId` | `GET /api/v1/me/invoices` |
| `GET /api/invoices/factura/:id` | `GET /api/v1/invoices/{id}` (single object, not an array) |
| `POST /api/payments/orders` | `POST /api/v1/payments/paypal` |
| `POST /api/payments/orders/:id/capture` | `POST /api/v1/payments/paypal/{paypalOrderId}/capture` |
| `GET /api/stats/ventas-mensuales` | `GET /api/v1/reports/sales-summary` |
| `POST /api/stats/generarReporteQuincenal` | `POST /api/v1/reports/biweekly` |

Request and response bodies also changed: every success is wrapped in `data`, fields are in English, and the user id is no longer sent in the body (it comes from the token).

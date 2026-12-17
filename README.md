# Mazaya Al-Shamel (مزايا الشامل) API

NestJS 11 + TypeORM + PostgreSQL. A catalog, and orders that need nothing but a
Saudi mobile number: the customer collects and pays at the branch. Customers
have no accounts; the only accounts are the store's admins.

## Run it

```bash
cp .env.example .env     # fill in the database login and the secrets
npm install
npm run db:create        # creates DB_NAME (tables come from the first boot)
npm run start:dev        # http://localhost:3008, creates the first admin
npm run db:seed          # 13 categories and 31 products (API must be running)
```

| Command | What it does |
| --- | --- |
| `npm run build` / `npm run start:prod` | Production build and start |
| `npm test` | Unit tests |
| `npm run test:e2e` | End-to-end tests on their own database (`mazaya_e2e`, created and wiped automatically) |
| `npm run lint` | ESLint + Prettier |
| `npm run db:seed` | Adds the starting catalog; existing products are never changed |
| `npm run admin:password -- <email> <new password>` | For a forgotten admin password |

## How it works

- **Orders** (`modules/orders`): `POST /orders` takes a mobile and product ids.
  Prices, stock and limits are computed inside one transaction that locks the
  products in id order, so totals cannot be forged and the last piece is never
  sold twice. Inside a transaction every query uses its `manager`: asking the
  pool for a second connection can freeze the API under load.
- **Retries**: an `idempotencyKey` makes a repeated request return the first
  order (double click, lost connection).
- **Fake orders** are the price of asking only for a number. Guards: at most 3
  uncollected orders per mobile, bounded quantities (`cart/cart-lines.ts`),
  per-IP limits and a hidden field for bots. The minimum order and an
  "accepting orders" switch are in the settings.
- **Order link**: the customer gets a private token (an HMAC of the order id)
  to follow the order and to cancel it while it is still new. It works for 90
  days. Number + mobile also finds an order, but cannot cancel it.
- **Statuses**: `new -> preparing -> ready -> completed`, or `cancelled`, which
  returns the pieces to the shelf once and is final. Any other step can be
  corrected.
- **Settings** (one row): the branch, contact details, opening hours and legal
  numbers. Empty fields are never shown to customers.
- **Home page** builds itself: discounted products, then a row per category
  marked "show on home".
- **Sessions**: one row per signed-in device, so the branch PC and a phone can
  share an account. A password change signs the other devices out.
- **Phones** accept any spelling (`05…`, `5…`, `+966…`, Arabic digits) and are
  stored as `+9665XXXXXXXX`.
- **Days** follow `Asia/Riyadh`, whatever the server's clock says.
- **Rate limits** count the visitor, not the storefront server: during SSR the
  storefront sends the visitor's IP along with `SSR_SECRET`.

## Before going live

- Set new secrets, `NODE_ENV=production`, `CORS_ORIGINS`, `UPLOAD_BASE_URL`,
  and the same `SSR_SECRET` on the storefront (`NUXT_API_SSR_SECRET`).
- Remove `ADMIN_PASSWORD` from the environment once the admin exists.
- Back up the database and the `uploads/` folder (it is not in git).
- The photos in `scripts/catalog-seed/images` belong to the products' maker
  (Cady Clean): get permission to publish them, or replace them.

## Endpoints

| Area | Routes |
| --- | --- |
| Store | `GET /settings`, `GET /home`, `GET /categories`, `GET /categories/:slug`, `GET /products`, `/products/suggest`, `/products/detail/:slug`, `/products/:id/similar` |
| Ordering | `POST /cart/quote`, `POST /orders`, `/orders/track`, `/orders/lookup`, `/orders/cancel` |
| Admin | `/auth/*`, `/dashboard/stats`, `/orders/admin/*`, `/products/admin/all`, `POST/PATCH/DELETE /products`, `/categories`, `/banners`, `PATCH /settings`, `/media/*` |

Every route needs an admin token unless it is marked `@Public()`.

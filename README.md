# Felah Market (ፈላህ ማርኬት)

Mobile-first general-market e-commerce and local delivery platform: groceries, home & kitchen, electronics, fashion, beauty, stationery, baby & toys and hardware — React + TypeScript storefront and admin, Node/Express API, Google Sheets as the data store, Cloudinary images, Amharic + English, manual bank-transfer payments verified by an administrator.

This is the **Felah Market edition**: dark navy + gold theme, market-stall branding, a generalized demo catalog and generic-city wording. All platform features are unchanged from the original codebase.

```
client/   React + Vite + Tailwind storefront and admin (lazy-loaded admin, PWA shell)
server/   Express API (/api/v1), services, repository layer (Google Sheets / in-memory), tests
shared/   Zod schemas, types, order-status rules, phone normalisation (used by both sides)
docs/     SETUP, SCHEMA, SECURITY, DEPLOYMENT, OPERATIONS, LEGAL_CHECKLIST
```

---

## 1. Requirements

| Tool | Version | Check with |
|---|---|---|
| Node.js | **18.18 or newer** | `node -v` |
| npm | 9+ (ships with Node) | `npm -v` |

You do **not** need any external account to run the store locally: by default data is kept in memory (optionally a JSON file) and product images are stored on local disk.

---

## 2. Quick start (5 minutes, local only)

```bash
# 1. install all three workspaces (shared, server, client)
npm install

# 2. create the server environment file from the template
cp .env.example server/.env
#    default template values are fine: memory storage + local disk uploads
#    (recommended in development: set DEV_DATA_FILE=.data/dev-data.json for a persistent local database)

# 3. load the demo catalog (8 categories, 33 demo products, 3 demo delivery zones, demo settings)
#    and create your administrator account
ADMIN_BOOTSTRAP_PHONE=0911000000 ADMIN_BOOTSTRAP_PASSWORD='ChangeMe123' npm run seed

# 4. run it
npm run dev
```

| What | Where |
|---|---|
| Storefront | <http://localhost:5173> |
| Admin dashboard | <http://localhost:5173/admin> |
| API | <http://localhost:4000/api/v1> |
| API docs (OpenAPI) | <http://localhost:4000/api/docs> |

Sign in to the admin with the phone + password you set in the seed command above (or use `npm run create-admin` later — there is no public admin registration).

> The seed loads **demo** products, **demo** zones and **fictional** bank details. Replace everything in *Admin > Settings* and *Admin > Delivery* before going live.

---

## 3. Connecting your NEW accounts (Google Sheet, Cloudinary, email)

All credentials live in **`server/.env`** (copied from `.env.example`). Never commit or share this file. The placeholders you must replace are marked with `PASTE_..._HERE`.

### 3.1 New Google Sheet (production data store)

1. Go to <https://console.cloud.google.com>, create (or open) a project and enable the **Google Sheets API**.
2. *IAM & Admin > Service accounts > Create service account*. Then open it, *Keys > Add key > JSON* and download the JSON file.
3. Create the **new empty Google Sheet** for Felah Market in your business account.
4. In the Sheet, *Share* it with the **service account email** (the `client_email` inside the JSON) as **Editor**. Share with nobody else — the sheet holds customer phones, addresses and password hashes.
5. Copy the sheet ID from its URL: `https://docs.google.com/spreadsheets/d/<THIS_IS_THE_ID>/edit`.
6. Fill these lines in `server/.env`:

   ```env
   STORAGE_DRIVER=sheets
   GOOGLE_SHEET_ID=<the sheet ID from step 5>
   GOOGLE_SERVICE_ACCOUNT_EMAIL=<client_email from the JSON — this is the "new email">
   GOOGLE_PRIVATE_KEY="<private_key from the JSON, keep the \n escapes on one line>"
   ```

7. Start the server (`npm run dev` or `npm start`): it creates all worksheets and headers automatically (see `docs/SCHEMA.md`). Then run `npm run seed` (optional demo data) and `npm run create-admin`.

**Business email for customers** (the "new email" shown in the store): set *Admin > Settings > Support email* — it is displayed to customers and is separate from the service-account email above.

Operating limits and backup/rotation procedures for Sheets: `docs/SETUP.md` §2. In short: run exactly one API instance, do not hand-edit the sheet while the store is open, take weekly backups, and rotate the service-account key yearly.

### 3.2 New Cloudinary (product images + private receipts)

1. Create/log in to the new Cloudinary account, open the **Dashboard** and copy *Cloud name*, *API key*, *API secret*.
2. Fill these lines in `server/.env`:

   ```env
   CLOUDINARY_CLOUD_NAME=<cloud name>
   CLOUDINARY_API_KEY=<api key>
   CLOUDINARY_API_SECRET=<api secret>
   CLOUDINARY_FOLDER=felah-market
   ```

3. Behaviour: uploads go **through the backend** (JPEG/PNG/WebP verified by magic bytes, 5 MB limit, auto-optimised WebP/AVIF delivery), payment receipts are stored **private** (no public URL, staff-only signed links), and removed images are destroyed in Cloudinary.
4. Leave the three values empty to keep using local disk storage (fine for development).

### 3.3 Where the "new email" goes

| Purpose | Variable / field |
|---|---|
| Google service account (API access to the Sheet) | `GOOGLE_SERVICE_ACCOUNT_EMAIL` in `server/.env` |
| Customer-facing support email | *Admin > Settings > Support email* |
| Both can be the same address if you want | — |

### 3.4 Other required production settings

- `JWT_SECRET`: at least 32 random characters (`openssl rand -hex 32`) — the server refuses to start in production without it.
- `CLIENT_ORIGIN`: your storefront URL(s), comma separated (CORS + CSRF origin check).
- Admin > Settings: real bank details, minimum order, delivery fees per zone, policies, business hours, support phone.
- Launch checklist: `docs/DEPLOYMENT.md`. Security notes: `docs/SECURITY.md`.

---

## 4. Commands

| Command | Purpose |
|---|---|
| `npm run dev` | API + Vite dev server (concurrently) |
| `npm run build` | Production client build → `client/dist` |
| `npm start` | API in production mode (`SERVE_CLIENT=true` also serves `client/dist`) |
| `npm run seed` | Demo data — only fills an **empty** store |
| `npm run create-admin -- --phone 09XXXXXXXX --name "Owner"` | Create admin (prompts for password); add `--role staff` for limited staff |
| `npm test` | 47 server + 12 client tests |
| `npm run typecheck` | TypeScript checks for both workspaces |
| `npm run test:e2e -w client` | Playwright customer journey (`npx playwright install chromium` first) |

## 5. Branding & theming (Felah Market)

- Theme tokens live in **`client/tailwind.config.js`**: `brand` = navy ramp (600 `#19376d` primary, 700 `#0B2447` hero/header), `accent` = gold `#d9961a`, `cream` = cool off-white page background, `ink` = navy-tinted text. Component classes (`btn-primary`, `card`, `input`, …) are in `client/src/index.css`.
- Logo and illustrations: `client/src/components/Logo.tsx` (market-stall mark), `client/public/icon.svg` (favicon/PWA icon), `client/public/fallback.svg` (product-image placeholder).
- Store name, default language, support email, policies: *Admin > Settings* (they override the built-in defaults at runtime).
- City wording: storefront taglines are generic ("Your city"); change them in `client/src/locales/en.json` / `am.json` if you want your city name shown.
- PWA name/colors: `client/public/manifest.webmanifest`; browser theme color: `client/index.html`; service-worker cache version: `client/public/sw.js` (bump `CACHE` when you change the shell).

## 6. What is implemented

- **Customers**: phone + password registration (Ethiopian formats normalised to `+251...`, unique), login/logout, profile and language preference, admin-assisted password recovery, saved delivery addresses (zone, sub-area, landmark, optional GPS), home sections, catalogue with search/filter/sort/pagination, product pages (gallery, related, reviews), server-priced cart (saved for signed-in users), idempotent checkout, order tracking and timeline, cancel while unpaid, in-app notifications, bank-transfer payment submission (reference + private receipt).
- **Payments**: configurable bank instructions and deadline; never auto-confirmed; admin approve/reject/clarify; duplicate approval and duplicate reference prevention; manual refund workflow; unpaid orders expire and release stock.
- **Admin** (`/admin`, role-protected): dashboard (orders, payments, revenue vs refunds vs net, stock alerts, best sellers, daily/monthly), products, categories, orders (filters, payment review, fulfilment, couriers, cancel, refund), customers (search, suspend/reactivate with reason, reset codes), delivery zones/fees/free-delivery/ETA/pause, couriers, promotions, settings (bank, minimum order, hours, policies, maintenance), audit log. Staff role sees a reduced set.
- **Platform**: repository layer (swap Sheets for PostgreSQL/MongoDB), Cloudinary or local media, OpenAPI docs, helmet/CORS/rate limits/CSRF origin check/structured logs with request IDs, offline-safe UI, accessible mobile-first design.

## 7. Tests

`npm test` runs 47 server tests (auth, authorization, products, stock, cart and delivery-fee maths, orders, idempotency, concurrency, payments, duplicate approval, transitions, cancel/refund, expiry, private receipts, upload validation, Google Sheets repository against a fake API including failures) and 12 client tests (cart logic, translation parity, formatting, mobile navigation, language switch). `client/e2e` holds a Playwright customer journey (needs `npx playwright install chromium`; not executed in the build environment).

## 8. Honest limitations

Single API instance only (Sheets is not transactional); phone ownership is not verified (no SMS provider); no cash on delivery; no map-pin picker; Latin digits only; Ethiopian phone format and ETB currency are baked in. Full list in `docs/SECURITY.md`. Seed zones, fees, prices and bank details are **demo values** to replace before launch.

## 9. Troubleshooting

| Symptom | Fix |
|---|---|
| `npm run seed` says "Data already present" | The store is not empty — seeding is intentionally skipped. Delete `DEV_DATA_FILE` or clear the sheet to start fresh. |
| Google Sheets: `401/403` on startup | Sheet is not shared with the service-account email as **Editor**, or the Sheets API is not enabled in the project. |
| Private key errors on startup | `GOOGLE_PRIVATE_KEY` must be the full key on **one line** with `\n` escapes preserved, wrapped in quotes. |
| Images upload but never appear | Cloudinary credentials empty → uploads fall back to local disk; on ephemeral hosts set the three Cloudinary variables. |
| Login works but every request is 403/CSRF | `CLIENT_ORIGIN` does not match the storefront URL. |
| Admin can't log in / forgot password | Recreate: `npm run create-admin -- --phone 09XXXXXXXX`. |

More documentation: `docs/SETUP.md` (accounts in depth), `docs/SCHEMA.md` (Sheet layout), `docs/OPERATIONS.md` (day-2 operations), `docs/SECURITY.md`, `docs/DEPLOYMENT.md`, `docs/LEGAL_CHECKLIST.md`.

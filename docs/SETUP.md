# Setup guide

## 1. Local development (no accounts needed)
```bash
npm install
cp .env.example server/.env        # defaults work: in-memory storage + local image uploads
# for a persistent local database add DEV_DATA_FILE=.data/dev.json to server/.env, then:
ADMIN_BOOTSTRAP_PHONE=0911000000 ADMIN_BOOTSTRAP_PASSWORD='ChangeMe123' npm run seed
npm run dev                        # API http://localhost:4000, app http://localhost:5173
```
`npm run seed` loads demo categories, products, three **demo** delivery zones and **fictional** bank details. Replace all of it in *Admin > Settings / Delivery* before launch.

Create administrators only with the CLI (there is no public admin registration):
```bash
npm run create-admin -- --phone 09XXXXXXXX --name "Owner"       # admin (prompts for password)
npm run create-admin -- --phone 09XXXXXXXX --role staff         # staff: orders/payments/products; no settings/refunds
```

## 2. Google Sheets (production data store)
1. In <https://console.cloud.google.com> create a project and enable the **Google Sheets API**.
2. *IAM & Admin > Service accounts > Create*, then *Keys > Add key > JSON*. Download the file.
3. Create a **new empty Google Sheet** owned by the business.
4. *Share* it with the service account e-mail as **Editor**. Share with nobody else except named auditors: it holds customer phones, addresses and password hashes.
5. Copy the sheet ID from the URL (`https://docs.google.com/spreadsheets/d/<ID>/edit`).
6. Set in the **server** environment only:
   ```
   STORAGE_DRIVER=sheets
   GOOGLE_SHEET_ID=<ID>
   GOOGLE_SERVICE_ACCOUNT_EMAIL=<client_email from the JSON>
   GOOGLE_PRIVATE_KEY="<private_key from the JSON, keep the \n escapes>"
   ```
7. Start the server: it creates all worksheets and headers (see `SCHEMA.md`). Then `npm run seed` (optional) and `npm run create-admin`.

### Operating limits
Sheets is an MVP store, not a transactional database. Order/stock/payment changes are serialised **inside one server process** and rows are re-read before each write, but there are no database transactions. Therefore:
- Run **exactly one API instance**.
- Do not edit the sheet by hand while the store is open.
- Sheets quotas apply (~60 reads/min/user); reads are cached ~10 s. Heavy traffic needs a real database: implement `Repo` (`server/src/repo/base.ts`) for PostgreSQL/MongoDB and swap it in `server/src/repo/index.ts`; services and routes stay unchanged.
- Reads and in-place updates are retried with backoff on 429/5xx; row appends are **not** retried (to avoid duplicates). Customers see a clean "store is busy" message.

### Backup, recovery, access
- Weekly and before every change: *File > Make a copy* (or download .xlsx) and keep it in a second location. *File > Version history* can restore earlier states.
- Restore: share the restored copy with the service account and change `GOOGLE_SHEET_ID`.
- Review the sharing list monthly; rotate the service-account key at least yearly or when someone with access leaves (create new key, deploy, delete the old one).

## 3. Cloudinary
1. Create an account at <https://cloudinary.com>; copy *Cloud name*, *API key*, *API secret*.
2. Set `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` (server only), optionally `CLOUDINARY_FOLDER`.
3. Behaviour:
   - Product images are uploaded **through the backend** (`POST /api/v1/admin/uploads`): real type check (JPEG/PNG/WebP by magic bytes), 5 MB limit, downscale to 1600 px with automatic quality. The storefront asks for `f_auto,q_auto` variants (320-960 px) so browsers get WebP/AVIF where supported.
   - Payment receipts use Cloudinary delivery type **private**: no public URL; staff open `GET /api/v1/admin/payments/:id/receipt`, which redirects to a 5-minute signed link.
   - Images removed from a product (or from a deleted product) are destroyed in Cloudinary.
4. Without credentials, images go to `server/uploads/public` (served at `/uploads`) and receipts to `server/uploads/private` (never served). Fine for development; use Cloudinary on hosts with ephemeral disks.

## 4. Scripts
| Command | Purpose |
|---|---|
| `npm run dev` | API + Vite dev server |
| `npm run build` | Production client build (`client/dist`) |
| `npm start` | API in production mode (`SERVE_CLIENT=true` also serves `client/dist`) |
| `npm run seed` | Demo data (only if the store is empty) |
| `npm run create-admin -- --phone ...` | Create/update admin or staff |
| `npm test` / `npm run typecheck` | Tests / TypeScript checks |
| `npm run test:e2e -w client` | Playwright journey (run `npx playwright install chromium` first) |

API docs: `/api/docs` (OpenAPI JSON at `/api/openapi.json`; off in production unless `DOCS_ENABLED=true`). Variables: see `.env.example` (placeholders only); `JWT_SECRET` (>= 32 chars) is mandatory in production.

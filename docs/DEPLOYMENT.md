# Deployment

## Single-service deployment (recommended for the MVP)
The API can serve the built client, so one Node process on one small server (VPS, Render, Railway, Fly.io with **1 instance**) is enough.
```bash
npm ci && npm run build            # builds client/dist
# NODE_ENV=production JWT_SECRET=... STORAGE_DRIVER=sheets GOOGLE_* CLOUDINARY_*
# CLIENT_ORIGIN=https://your-domain SERVE_CLIENT=true TRUST_PROXY=true
npm start
```
Serve over HTTPS (platform TLS or Caddy/nginx). `TRUST_PROXY=true` lets rate limiting see the real client IP behind one proxy. Health check: `GET /healthz`. If the client is hosted separately, proxy `/api` and `/uploads` on the **same domain** (simplest for cookies) or set `CLIENT_ORIGIN` to the client origin.

## Production checklist
- [ ] `NODE_ENV=production`, `JWT_SECRET` >= 32 random chars, HTTPS, `CLIENT_ORIGIN` = exact public origin(s)
- [ ] Exactly **one** API instance (Sheets limitation) with a restart policy
- [ ] Google Sheet shared only with the service account (+ named auditors); backups scheduled
- [ ] Cloudinary configured (otherwise uploads are lost on ephemeral disks)
- [ ] Demo data removed: real zones and fees for your city, real products and prices, fictional bank details replaced and **double-checked by the account owner**
- [ ] Admin accounts created with `create-admin`; `ADMIN_BOOTSTRAP_*` variables removed; strong unique passwords
- [ ] Support phone, hours, minimum order, payment deadline and policy texts (Amharic + English) entered and professionally reviewed (`LEGAL_CHECKLIST.md`)
- [ ] One real end-to-end test order with a small transfer: approved, delivered, then refunded
- [ ] `DOCS_ENABLED` off (or protected)
- [ ] Logs watched for `storage_unavailable` (Google quota/outage)
- [ ] Staff trained on payment review and refunds (`OPERATIONS.md`)

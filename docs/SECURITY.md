# Security notes

| Area | Implemented |
|---|---|
| Passwords | bcrypt (cost 12); min 8 chars with letter + digit; unknown phones get a dummy hash compare (no user enumeration) |
| Sessions | JWT in an **HTTP-only, SameSite=Lax, Secure (prod)** cookie; user status and `tokenVersion` checked on every request; logout revokes the token id; password change/reset/suspension invalidate sessions |
| Authorization | Role checks (`customer`, `staff`, `admin`) on every `/admin` route; ownership checks on orders/addresses (others get 404) |
| CSRF | SameSite cookies + rejection of writes whose `Origin` is not in `CLIENT_ORIGIN` |
| Abuse | Login/reset limit 10 per 15 min per IP+phone, sign-up limit, global per-IP limit; 100 KB JSON limit; 5 MB upload limit |
| Injection / XSS | Zod validation on all input; React escapes output; Sheets writes use `RAW` (so `=FORMULA` stays text); helmet CSP (`script-src 'self'`) |
| Uploads | Magic-byte type detection, size limits, random names, receipts private |
| Secrets | Server env only; logs redact cookies/passwords/account numbers; production refuses to boot without a strong `JWT_SECRET` |
| Payments | A reference never confirms anything; approval needs an admin to attest the exact amount is in the real bank account; double processing blocked; amount computed server-side; one reference cannot serve two orders; every decision audited with actor/time |
| Audit log | Price/stock changes, payment decisions, refunds, cancellations, suspensions, bank/settings changes, admin logins, zones/categories/promotions |
| PWA | Service worker caches only the static shell and public images, never `/api`, account, checkout or payment pages |

## Known limitations
- **Phone numbers are not verified** (no SMS provider). Accounts are labelled "unverified"; password recovery is admin-assisted (store verifies the customer by phone, issues a one-time code). Never describe this as OTP verification.
- The logout revocation list and rate limiters are in memory (per instance; fine for the required single instance). Password changes and suspensions are durable via `tokenVersion`.
- Cash on delivery is not implemented (optional in the specification).
- No map-pin picker (optional; needs a mapping service). Optional GPS coordinates and a written address are supported.
- Ethiopic numerals are not rendered: Latin digits in both languages (`ETB 250.00` / `250.00 ብር`).
- Google Sheets is not a transactional database (see `SETUP.md`).

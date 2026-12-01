# Authentication (Phase 4, Checkpoints 1–6)

Checkpoints 1–3 implement password handling, login/logout, token issuance, hashed refresh-session persistence, rotation, reuse detection, and session revocation. Checkpoint 4 implements access-token authentication middleware. Checkpoint 5 implements reusable role authorization for explicitly configured role-test permissions. Checkpoint 6 consolidates security coverage and documentation. Business expense workflows and business endpoint authorization policies remain deferred.

## Password handling

`backend/src/services/password.service.js` exposes asynchronous `hashPassword()` and `verifyPassword()` helpers using bcrypt with 12 rounds. Passwords must be non-empty and no more than bcrypt's 72-byte input limit. Store only the resulting hash in `User.passwordHash`; the User model excludes that field from default selection and serialization.

## Token configuration

Use separate `ACCESS_TOKEN_SECRET` and `REFRESH_TOKEN_SECRET` values. Each secret must be at least 32 UTF-8 bytes, non-placeholder, and different from the other. Expiry values use a positive integer and one of `s`, `m`, `h`, or `d`; the example values are 15 minutes and 7 days. Login requires the complete validated settings. Access tokens are returned in login JSON; refresh tokens are set only in an HttpOnly cookie. Both use HS256 and contain the user ID (`sub`), role, token type, and standard timestamps (`iat`, `exp`). Refresh tokens also have a unique standard `jti` so separate sessions and rotations cannot produce the same token within one timestamp second.

## Environment variables

The backend loads variables from `backend/.env`; keep that file local and untracked. Required server values are `PORT`, `NODE_ENV`, `FRONTEND_ORIGIN`, and `MONGODB_URI`. Authentication requires all four of `ACCESS_TOKEN_SECRET`, `REFRESH_TOKEN_SECRET`, `ACCESS_TOKEN_EXPIRES_IN`, and `REFRESH_TOKEN_EXPIRES_IN` once any auth setting is enabled. Secrets must be unique and at least 32 UTF-8 bytes; expiry formats are positive integers suffixed with `s`, `m`, `h`, or `d`.

Development seeding additionally requires `DEV_SEED_ENABLED=true` and the four role-specific `DEV_SEED_*_PASSWORD` variables. Leave seeding disabled except when intentionally creating local development users. `.env.example` has placeholders only; do not use its placeholder secrets as runtime secrets.

## Login and logout endpoints

- `POST /api/auth/login` accepts email and password. Unknown email, incorrect password, and non-active accounts share the same 401 `INVALID_CREDENTIALS` response. A successful response contains an access token and safe user fields (`id`, `name`, `email`, `role`); the refresh token is never included in JSON.
- `POST /api/auth/refresh` verifies the refresh cookie, active session and user, rotates the token, then returns a new access token and safe user fields. Reusing a rotated token revokes its session family and returns a safe 401.
- `POST /api/auth/logout` revokes the matching refresh-session family when a cookie is available, clears the cookie, and returns a success message. It does not revoke an already-issued access token.

## Password reset

- `POST /api/auth/forgot-password` accepts an email address and returns the same `202` message for known and unknown accounts. Active accounts receive a 256-bit, one-time link that expires after 15 minutes. Only the SHA-256 digest is stored. The token is placed in the URL fragment so it is not sent in the HTTP request URL, and the reset page removes it from browser history after reading it.
- `POST /api/auth/reset-password` accepts the reset token and new password. A conditional token claim prevents reuse; the password update, token consumption, and revocation of the user's active refresh sessions run in one MongoDB transaction. Users must sign in again after resetting. Existing access JWTs remain valid until their short expiry.
- SMTP delivery uses Nodemailer. Configure `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`, and `SMTP_FROM` in the ignored `backend/.env`. These settings are optional at server startup, but reset requests return a safe `503` until all are configured. Keep real SMTP credentials out of frontend configuration and source control.
- Reset email delivery failures are recorded only as a generic server log message; the API preserves the account-neutral response. Configure and monitor SMTP delivery before relying on password recovery.

## Admin account provisioning

`POST /api/users` requires a valid access token and the database-backed `ADMIN` role. It creates an active account with one of the configured application roles, hashes the supplied initial password with the shared bcrypt service, rejects duplicate email addresses, and records a minimal `USER_CREATED` audit event in the same MongoDB transaction. The response omits password hashes. There is no public signup, user listing, editing, or deactivation API. Admins must share initial passwords through an approved secure channel; the system does not force a password change at first sign-in.

The refresh cookie is named `expenseflow_refresh`, scoped to `/api/auth`, `SameSite=Lax`, and `Secure` in production. It is HttpOnly and its max age matches the token's remaining expiry. `Secure` is disabled in local HTTP development. CORS allows credentials only for the exact configured `FRONTEND_ORIGIN`; refresh and logout requests with an `Origin` header are also restricted to that origin. Logout clears the cookie with matching path and security attributes, including when revocation fails.

## Refresh sessions

`RefreshSession` stores one record per login session family. The current refresh token is stored as a SHA-256 hash; rotated token hashes and replacement hashes are retained for reuse detection. The record tracks the user, family ID, creation/expiry times, and revocation state. A TTL index cleans up expired families; the refresh service also checks expiry before use. Rotation uses a conditional single-document update, so concurrent requests cannot both consume the same token. A replay of a rotated token revokes the family and clears the cookie. The family expires at the original login refresh-token expiry; rotation does not extend that lifetime. No multi-document transaction is required.

## Access-token authentication

`authenticate` reads only `Authorization: Bearer <access-token>`, verifies the signature with the access-token secret, enforces HS256, access token type and required claims, then loads the active user. The request receives a safe `{ id, name, email, role }` object. Invalid or missing credentials return the same 401 response. Query-string tokens are not accepted.

`GET /api/auth/_test/protected` is a development/testing verification endpoint. It is mounted only when `NODE_ENV` is not `production`, requires authentication, and returns only `{ authenticated: true }`. The `GET /api/auth/_test/roles/{employee|manager|finance|admin|multi}` routes similarly test role authorization and return only `{ authorized: true }`. All test routes are omitted in production and are not permanent product APIs.

The centralized role-permission configuration currently grants only non-production role-test permissions: employee and manager can access the multi-role test route, and each role can access its matching single-role route. It does not define or imply permissions for future expense, reimbursement, reporting, or administrative business endpoints. `authorizeRoles(...)` accepts configured role names, returns 401 when authentication is absent, and 403 when the authenticated database-backed user role is not allowed.

## Development testing

From `backend/`, run `npm test` for isolated authentication, session, authorization, error-handling, and health tests. `npm start` starts the API only after MongoDB connects. In non-production environments, a development user with an active account can log in at `POST /api/auth/login`, then use the returned access token as `Authorization: Bearer <token>` with the protected verification routes. The role-test routes return no identity or session data and are omitted when `NODE_ENV=production`.

To intentionally create development users, first confirm the URI targets `expenseflow_dev`, configure four distinct local passwords, and explicitly set `DEV_SEED_ENABLED=true`. The seeder inserts missing users and leaves matching existing users unchanged. Do not point it at production data.

## Known limitations and deferred work

- Logout revokes refresh sessions only. Issued access tokens remain valid until they expire.
- Refresh-session lifetime is fixed from login; refresh rotation does not extend it.
- There is no public self-registration or authentication rate limiting. Admin account provisioning is available through the restricted API. Password reset relies on high-entropy one-time tokens and SMTP configuration but does not yet include request throttling.
- Role authorization is demonstrated only by non-production test routes. No business APIs or business permission matrix exist yet; manager-team scoping is deferred.
- Live authentication verification requires development users to exist in the configured database. Automated tests mock user/session dependencies and do not require a database or run the seeder.

Generate each secret locally, for example by running this command twice and storing the two outputs directly in the ignored `backend/.env` file:

```powershell
node --input-type=module -e "import { randomBytes } from 'node:crypto'; console.log(randomBytes(48).toString('hex'))"
```

Do not paste generated values into source files, documentation, chat, or committed logs. `.env.example` contains placeholders only. Authentication configuration is optional while auth is not enabled; if any token setting is supplied, startup validation requires and validates the complete set.

## Development role accounts

The seed script defines these local-only identities:

| Role | Email | Password variable |
|---|---|---|
| EMPLOYEE | `employee@expenseflow.test` | `DEV_SEED_EMPLOYEE_PASSWORD` |
| MANAGER | `manager@expenseflow.test` | `DEV_SEED_MANAGER_PASSWORD` |
| FINANCE | `finance@expenseflow.test` | `DEV_SEED_FINANCE_PASSWORD` |
| ADMIN | `admin@expenseflow.test` | `DEV_SEED_ADMIN_PASSWORD` |

Choose four different development passwords (12 to 72 UTF-8 bytes) and store them only in `backend/.env`. The script hashes them with the password service and never prints them. Existing seed identities are left unchanged on reruns, including their existing password hashes.

Seeding requires all of the following guards:

- `NODE_ENV=development`
- `DEV_SEED_ENABLED=true`
- `MONGODB_URI` targets a database named exactly `expenseflow_dev`
- All four distinct development password variables are present

Create a separate development database/URI before running:

```powershell
Set-Location backend
npm run seed:dev
```

The seed command does not drop collections, delete users, or modify existing identities. It upserts each email only when absent. Never point it at a production database; the explicit environment and database-name checks are designed to refuse that configuration.

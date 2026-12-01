# Expense Management API contract

## Status and conventions

The Expense schema/domain foundation was updated in Phase 6 Checkpoint 2. Phase 6 Checkpoints 3–5 implement draft CRUD, submission/review, cancellation, and Finance processing/payment routes. The backend also implements health and authentication routes; see `initial-api-endpoints.md` and `authentication-foundation.md`.

## Checkpoint 6 integration verification status

Live integration testing was **not run** because the only configured backend URI points to `expenseflow_dev` with `NODE_ENV=development`; it is not a dedicated test database. No connection or database writes were attempted. MongoDB deployment type, transaction support, commit/rollback behavior, and database-backed concurrency behavior therefore remain unverified. Provision a separate test database URI, for example a database ending in `_test`, then set `NODE_ENV=test` before running destructive/transaction integration fixtures. Never point integration tests at development or production data.

The existing mocked/unit backend suite was run during Checkpoint 6: 94 passed, 0 failed. Syntax checks passed for 50 JavaScript files. These results do not constitute MongoDB integration or transaction tests.

**Transaction limitation:** CRUD writes and workflow transitions group Expense, Approval, and AuditLog writes in `withTransaction`. Automated tests inject a transaction runner and do not verify MongoDB rollback or transaction support. The target deployment must be a transaction-capable replica set or sharded cluster; its topology has not been verified. On an unsupported deployment, these writes fail without committing, but the error may map to generic 500 until verified there.

The backend uses Express routes/controllers/services, Zod request validation, database-backed authentication, role middleware, and centralized errors. Existing error format:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Request validation failed.",
    "details": [{ "path": "body.amountMinor", "message": "Invalid value." }]
  }
}
```

Existing mappings include 400 validation/invalid identifier, 401 unauthenticated, 403 forbidden, 404 not found, 409 duplicate/conflict, 503 unavailable, and safe generic 500. Existing successful health/auth responses are direct objects; there is no business-resource response convention. The approved contract uses direct expense resources and `{ data, pagination }` for lists.

All protected requests use `Authorization: Bearer <access-token>`. Derive actor, owner, manager, and role only from authenticated `request.user`; never trust client-supplied identities or roles. Business permissions and scopes below are proposed, not currently configured.

## Expense representations

Safe Expense resource (fields omitted when absent):

```json
{
  "id": "<expense ObjectId>",
  "employee": { "id": "<user ObjectId>", "name": "<safe display name>" },
  "assignedManager": { "id": "<user ObjectId>", "name": "<safe display name>" },
  "category": { "id": "<category ObjectId>", "name": "<category name>", "code": "<category code>" },
  "title": "<expense title>",
  "description": "<description>",
  "amountMinor": 1299,
  "currency": "USD",
  "expenseDate": "2026-04-10T00:00:00.000Z",
  "merchant": "<merchant>",
  "receipts": [],
  "status": "DRAFT",
  "createdAt": "<ISO timestamp>",
  "updatedAt": "<ISO timestamp>"
}
```

Never return `passwordHash`, refresh tokens, credentials, internal storage credentials/URLs, or unapproved user fields. Do not expose receipt `storageKey`; a future trusted upload/download contract must define safe receipt access. `submittedAt`, `paidAt`, `paidBy`, and bounded optional `paymentReference` are now model fields; no workflow currently populates them.

Proposed list response:

```json
{
  "data": [{ "id": "<id>", "status": "DRAFT" }],
  "pagination": { "page": 1, "limit": 20, "total": 0, "pages": 0 }
}
```

Commands return an updated safe Expense resource. Do not expose internal Approval/AuditLog metadata without a separately authorized history contract.

## Expense CRUD endpoints (implemented in Checkpoint 3)

## Category endpoint (implemented in Phase 7 Checkpoint 4)

### List active categories — `GET /api/categories`

- **Authentication:** Required Bearer access token. All configured application roles may read the selector data.
- **Query:** None. Unknown query parameters are rejected.
- **Behavior:** Returns active categories only, stably sorted by name and then ID. Category writes are not exposed.
- **Success:** `200 { "data": [{ "id": "<id>", "name": "Travel", "code": "TRAVEL", "description": "..." }] }`. `description` is omitted when not set.
- **Safe fields:** Only ID, name, code, and optional description are serialized.
- **Errors:** 400 for unsupported query fields; 401 for missing/invalid authentication; safe 500/503 through existing error handling.

The frontend loads this endpoint for the employee expense category selector. It does not embed category values.

### Create draft — `POST /api/expenses`

- **Role:** EMPLOYEE.
- **Body allowlist:** `category`, `title`, `description?`, `amountMinor`, `currency`, `expenseDate`, `merchant?`.
- Owner comes from `request.user.id`; status is server-set to DRAFT. Reject client fields for status, owner, manager, timestamps, review/payment state, or audit actor. Omit receipt metadata until a trusted upload flow exists; never accept client-selected `storageKey`.
- **Success:** 201 safe Expense resource. Creation and AuditLog insertion run in one Mongoose transaction.
- **Errors:** 400 `VALIDATION_ERROR`/`INVALID_IDENTIFIER` for invalid or missing category; 401; 403; 503.

### List — `GET /api/expenses?page=1&limit=20&status=&categoryId=&from=&to=&employeeId=`

- **Roles:** EMPLOYEE, MANAGER, FINANCE, ADMIN. EMPLOYEE is limited to own expenses; MANAGER to assigned expenses; FINANCE and ADMIN can read all. ADMIN is read-only for expense access.
- **Query:** positive `page`, bounded `limit` (proposed max 100), known status, valid category ObjectId, ISO date range, and optional employee ID as a narrowing filter only.
- EMPLOYEE is always scoped to own ID; MANAGER to `assignedManager=request.user.id`; FINANCE/ADMIN use all-expense read scope. An `employeeId` query is an additional intersection filter and cannot widen scope.
- **Success:** 200 list envelope with stable newest-first sorting and pagination metadata.
- **Errors:** 400 validation; 401; 403 if role lacks permission; 503.

### Get by ID — `GET /api/expenses/:id`

- **Roles:** EMPLOYEE for own, MANAGER for assigned scope, FINANCE and ADMIN for all expenses.
- Validate `id` using the existing 24-hex ObjectId convention. Apply employee/manager/finance/admin scope in the database query.
- **Success:** 200 safe Expense resource.
- **Errors:** 400 `INVALID_IDENTIFIER`; 401; 403 if role lacks read permission; 404 `NOT_FOUND` for missing or out-of-scope item; 503.

### Update draft — `PATCH /api/expenses/:id`

- **Role:** EMPLOYEE owner only.
- **Body allowlist:** `category?`, `title?`, `description?`, `amountMinor?`, `currency?`, `expenseDate?`, `merchant?`. Strictly reject protected/unknown fields. Receipts require a future trusted upload API.
- **State:** DRAFT only; the owner may edit a rejected expense after its approved return to DRAFT.
- **Success:** 200 updated safe resource. The update is conditional on authenticated owner and `DRAFT` status; AuditLog insertion shares its Mongoose transaction.
- **Errors:** 400 validation/identifier; 401; 403 if role is not permitted; 404 for missing or out-of-scope records; 409 `INVALID_STATUS_TRANSITION` when not editable; 503.

## Workflow endpoints (implemented in Checkpoints 4–5)

### Submit — `POST /api/expenses/:id/submit`

- **Role:** EMPLOYEE owner only; empty body, reject lifecycle/identity fields.
- Require complete submission data and approved category/receipt rules. Resolve manager on server; snapshot assignment and set proposed `submittedAt`.
- **Transition:** `DRAFT → SUBMITTED`; rejected resubmission uses the same record through `REJECTED → DRAFT → SUBMITTED`. Resolve the current active manager server-side; fail when missing/inactive. Keep assignment stable during an active review cycle.
- **Success:** 200 updated safe resource.
- **Errors:** 400 validation/identifier; 401; 403 if role is not permitted; 404 for missing or out-of-scope records; 409 `INVALID_STATUS_TRANSITION`/`CONFLICT` for repeat submission or missing assignment; 503.

### Return rejected expense to draft — `POST /api/expenses/:id/return-to-draft`

- **Role:** EMPLOYEE owner only; empty body.
- **State:** `REJECTED → DRAFT`. Clears `assignedManager` and `submittedAt` for the next cycle; retains all prior Approval history and appends a transition/audit entry.
- **Success:** 200 updated safe Expense resource.
- **Errors:** 401; 404 for missing/out-of-scope record; 409 `INVALID_STATUS_TRANSITION`; 503.

### Cancel — `POST /api/expenses/:id/cancel`

- **Role:** EMPLOYEE owner only.
- **Body:** optional `reason` (1–1,000 characters).
- Eligible only in DRAFT or SUBMITTED, before manager review begins. Set terminal `CANCELLED`; never reuse REJECTED to mean cancelled.
- **Success:** 200 updated safe resource/event.
- **Errors:** 400 validation/identifier; 401; 403 if role is not permitted; 404 for missing or out-of-scope records; 409 `INVALID_STATUS_TRANSITION`; 503.

### Pending manager approvals — `GET /api/approvals/pending?page=1&limit=20&from=&to=`

- **Role:** MANAGER.
- Only assigned expenses in SUBMITTED/UNDER_REVIEW are returned. Scope cannot be widened by employee/manager query fields.
- **Query:** `page` (default 1), `limit` (default 20, maximum 100), optional ISO `from`/`to` dates filtering the expense date. Unknown query fields are rejected.
- **Success:** 200 `{ data, pagination }`; each safe summary includes employee name, category name/code, title, merchant, amount/currency, expense date, status and timestamps. Sensitive user and receipt storage fields are excluded.
- **Errors:** 400 invalid filters; 401 missing/invalid authentication; 403 authenticated non-manager; 503 database unavailable.
- **Implementation:** Implemented. Results use stable submitted/newest-first ordering and the assigned manager ID from the authenticated database-backed user.

Approval history is not currently exposed through an authorized read API. The manager workspace therefore does not display historical Approval records; the endpoint must be designed and approved before history is exposed.

### Admin audit log list — `GET /api/audit-logs?page=1&limit=20&entityType=&action=&from=&to=`

- **Role:** ADMIN only. Authentication is required; Employee, Manager, and Finance receive 403.
- **Query:** `page` (default 1), `limit` (default 20, maximum 100), optional entity type (`User`, `Expense`, `Category`, `Approval`), exact action, and ISO `from`/`to` timestamps. Unknown fields and invalid or reversed date ranges are rejected.
- **Success:** 200 `{ data, pagination }`, newest first. Entries include timestamp, actor ID/name/role (when the actor still exists), action, entity type/ID, and allowlisted metadata (`status`, transition statuses, and approved changed-field names).
- Sensitive actor fields and unapproved metadata are omitted. Audit records are read-only; no mutation endpoint is exposed.
- **Errors:** 400 invalid filters; 401 missing/invalid authentication; 403 authenticated non-admin; 503 database unavailable.
- **Implementation:** Implemented for the Admin workspace. This API does not provide user management, category writes, or report aggregation.

### Approve — `POST /api/expenses/:id/approve`

- **Role:** assigned MANAGER.
- **Body:** optional bounded `comments`; no actor/status/role fields.
- Proposed state accepts SUBMITTED or UNDER_REVIEW, records APPROVED plus append-only Approval history. Prevent self-approval by comparing persisted owner with authenticated ID.
- **Success:** 200 updated safe resource.
- **Errors:** 400 validation/identifier; 401; 403 if role is not permitted; 404 for missing or out-of-scope records; 409 `INVALID_STATUS_TRANSITION`; 503.

### Reject — `POST /api/expenses/:id/reject`

- **Role:** assigned MANAGER.
- **Body:** required `comments` (1–1,000 characters), used as the rejection reason.
- Proposed state accepts SUBMITTED or UNDER_REVIEW, sets REJECTED, and appends immutable Approval history. Prevent self-review; preserve prior decisions.
- **Success:** 200 updated safe resource.
- **Errors:** 400 validation/identifier; 401; 403 if role is not permitted; 404 for missing or out-of-scope records; 409 `INVALID_STATUS_TRANSITION`; 503.

### Process approved expense — `POST /api/expenses/:id/process`

- **Role:** FINANCE only.
- **Body:** optional `paymentReference` up to 100 characters. Server sets actor/status; never accept paid time. An omitted value preserves an existing reference.
- **Transition:** `APPROVED → PROCESSING`.
- **Success:** 200 updated safe resource.
- **Errors:** 400 validation/identifier; 401; 403; 404; 409 invalid transition/conflict; 503.

### Mark paid — `POST /api/expenses/:id/paid`

- **Role:** FINANCE only.
- **Body:** empty. Reject client payment reference, actor/status, or `paidAt`/`paidBy`; server sets payment time and actor while preserving the reference.
- **Transition:** `PROCESSING → PAID`; append transition and audit records.
- **Success:** 200 updated safe resource.
- **Errors:** 400 validation/identifier; 401; 403; 404; 409 invalid transition/conflict; 503.

## Validation and safeguards

- Reuse Zod's existing 24-hex ObjectId validation for params/references. The Expense model validates supported ISO currency codes against runtime ICU data; `parseMajorAmountToMinorUnits()` enforces currency-specific minor-unit precision without rounding. Validate amount as a positive safe integer in minor units.
- Validate ISO 8601 dates and ranges; the model rejects future expense dates. Model limits are title 120, description 2,000, merchant 120, payment reference 100; rejection reason/comments are limited to 1,000 in the approved domain contract. Trim text and reject empty required fields.
- Define receipt MIME/count/size restrictions and verify storage keys against trusted upload records. Do not accept arbitrary paths, URLs, file contents, or client-selected keys.
- Use strict schemas and explicit field allowlists. Never pass request bodies to model updates. Set status, owner, manager, actor, and timestamps in services.
- Enforce ownership and manager scope in DB predicates. Validate category status and manager assignment at the approved lifecycle points.
- Use conditional atomic writes on ID, expected status, and scope. Define idempotency for safely retried create/command requests; otherwise return 409 for stale repeats.
- Persist status and Approval/AuditLog history transactionally if deployment supports it; otherwise approve an explicit recovery strategy.
- Audit state changes and important edits. Keep logs, errors, and audit metadata free of tokens, password hashes, cookies, credentials, receipt contents, payment credentials, and unnecessary personal data. Keep receipt storage keys private.

## Error summary

| Condition | Proposed HTTP | Response |
|---|---:|---|
| Malformed JSON / invalid field | 400 | Existing `MALFORMED_JSON` / `VALIDATION_ERROR` |
| Invalid ObjectId | 400 | Existing `INVALID_IDENTIFIER` or Zod validation |
| Missing/invalid access token | 401 | Existing `AUTHENTICATION_REQUIRED` |
| Authenticated but role disallowed | 403 | Existing `FORBIDDEN` |
| Missing or concealed out-of-scope record | 404 | Existing `NOT_FOUND` |
| Duplicate/stale transition | 409 | Existing duplicate mapping; propose `INVALID_STATUS_TRANSITION`/`CONFLICT` |
| Database unavailable | 503 | Existing `SERVICE_UNAVAILABLE` |
| Unexpected failure | 500 | Existing safe `INTERNAL_ERROR` |

Expense CRUD and workflow mappings described above are implemented; mappings for endpoints still proposed below remain unimplemented.

## Testing strategy

- Valid/invalid create, fields, amount/currency/date, category references, mass assignment.
- Owner-only update/submit/cancel; cross-owner denials; post-submit immutability.
- Manager assigned-scope list/detail/decision; forged filters, inactive/unassigned manager, self-approval.
- Explicit Finance/Admin permissions and denials.
- All valid and invalid transitions; rejection reason; approved resubmission while preserving old Approval records.
- Concurrent duplicate commands, idempotency replay, and status/history atomicity.
- Pagination/filter limits, stable sorting, invalid date ranges, role scope preserved under filters.
- Actor derived from authenticated request; append-only Approval; required AuditLog; sensitive metadata rejection; safe serialization excludes password hashes, storage keys, tokens, cookies, and unauthorized user fields.

## Open Decisions

The listed business decisions are approved and recorded in `docs/architecture/expense-domain-design.md`. Remaining implementation choices are receipt MIME/count/size limits, deployed Node/ICU currency data expectations, idempotency mechanics, and transaction fallback/recovery behavior. No additional product decision is needed for the items above.

## Existing versus proposed

- **Existing after Checkpoint 2:** Expense schema includes CANCELLED, approved text limits, submitted/payment fields, supported runtime ISO currency validation, future-date validation, and minor-unit conversion utility.
- **Existing after Checkpoint 3:** `POST/GET /api/expenses`, `GET /api/expenses/:id`, and `PATCH /api/expenses/:id`, with Zod validation, role scope, safe resource serialization, conditional draft writes, and transactional create/update audit records.
- **Existing after Checkpoint 4:** submit, start-review, approve, reject, and return-to-draft routes with owner/manager scope and Approval/AuditLog history.
- **Existing after Checkpoint 5:** cancel, process, and paid routes with EMPLOYEE/FINANCE enforcement, status conditions, and transition history.
- **Proposed only:** idempotency beyond atomic status conditions and receipt upload.
- **Excluded:** receipt upload/Cloudinary, authentication changes, frontend work, and expense workflow implementation.

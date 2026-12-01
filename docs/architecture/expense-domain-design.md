# Expense domain design

## Purpose and status

This document began as the Phase 6 Checkpoint 1 plan. Phase 6 Checkpoints 2–5 implemented Expense schema/domain foundation, draft CRUD, submission/review, cancellation, and Finance processing/payment. Receipt uploads remain unimplemented.

## Existing implementation

The backend is a separate JavaScript ES module application using Express 5, Mongoose, Zod, and Node's test runner. Its MVC/service structure separates `routes/`, `controllers/`, `services/`, `models/`, `middleware/`, `validators/`, and `tests/`.

Existing model fields and constraints:

- **Expense:** `employee` (required User ref), `assignedManager` (optional User ref, defaults null), `category` (required Category ref), `title` (required trimmed string, max 120), `description` (optional trimmed string, max 2,000), `amountMinor` (positive safe integer), `currency` (supported runtime ISO currency code), `expenseDate` (required Date, not future), `merchant` (optional trimmed string, max 120), `receipts[]` (`originalName`, `mimeType`, positive safe integer `sizeBytes`, `storageKey`, `uploadedAt`), `status` (known status, defaults `DRAFT`), `submittedAt`, `paidAt`, `paidBy` (optional User ref), optional trimmed `paymentReference` (max 100), and Mongoose `createdAt`/`updatedAt`. Indexes support employee/status/creation time and assigned-manager/status/creation time.
- **User:** `name`, normalized `email`, `passwordHash` (hidden by default and removed from serialization), `employeeId`, optional `department`/`designation`, `role`, optional `manager` self-reference, `accountStatus`, timestamps. Roles: `EMPLOYEE`, `MANAGER`, `FINANCE`, `ADMIN`. Self-management is rejected, but a manager ref is not checked for MANAGER role.
- **Category:** `name`, unique normalized `code`, optional `description`, `isActive`, timestamps.
- **Approval:** `expense`, `actor`, `action` (required string, not enum), optional `previousStatus`, `newStatus`, optional trimmed `comments` (max 1,000), timestamps. Model middleware makes records append-only.
- **AuditLog:** `actor`, `action`, `entityType`, `entityId`, `metadata`, timestamps. Entity types: User, Expense, Category, Approval. Nested metadata keys matching password, token, secret, credential, authorization, or cookie are rejected.
- Status constants: `DRAFT`, `SUBMITTED`, `UNDER_REVIEW`, `APPROVED`, `REJECTED`, `PROCESSING`, `PAID`, `CANCELLED`. The schema enum does not enforce transitions.

Authentication middleware verifies Bearer access tokens, loads an active database user, then attaches only `{ id, name, email, role }` as `request.user`. `authorizeRoles(...)` uses that DB-backed role and returns 401 unauthenticated or 403 forbidden. Current `ROLE_PERMISSIONS` only defines non-production test-route permissions. Expense CRUD routes now apply explicit role middleware and database scope; no submission/review/payment workflows or general business permission configuration exist.

Zod validation is applied through `validateRequest()`, which places parsed data in `request.validated`; shared ObjectId validation uses 24 hexadecimal characters. Errors use `{ "error": { "code", "message", "details?" } }`; current mappings include 400 validation/identifier, 401 authentication, 403 forbidden, 404 not found, 409 duplicate, 503 unavailable, and safe generic 500 responses.

## Domain shape and proposed workflow

The Expense schema holds the core spend and ownership details. Checkpoint 2 implemented approved schema and domain constraints; workflow enforcement remains unimplemented.

### Expense record

- Keep owner/routing (`employee`, `assignedManager`) on Expense. At submission, resolve the employee's current `User.manager`, verify that account is active and has role `MANAGER`, and snapshot it into `assignedManager`. Never accept these IDs from the client. Approved rule: a missing or inactive manager blocks submission.
- Keep spend details (`category`, `title`, `description`, `merchant`, `expenseDate`) and amount (`amountMinor`, `currency`) on Expense.
- Continue representing money as a positive safe integer in minor units. Parse decimal input without binary floating-point rounding. Currency membership and minor-unit precision are now validated using Node/ICU runtime currency data.
- Keep receipt reference metadata on Expense, but accept only references produced by a future trusted upload flow. Never allow client-selected `storageKey`. Upload/storage is outside this checkpoint.
- Mongoose `createdAt`/`updatedAt`, `submittedAt`, `paidAt`, `paidBy`, and optional `paymentReference` (max 100) are now schema fields. Review decision time remains in `Approval.createdAt`; no redundant review timestamp or rejection reason was added to Expense.
- Currency validation uses Node's runtime ICU `Intl.supportedValuesOf('currency')` membership and `Intl.NumberFormat` currency fraction digits. `parseMajorAmountToMinorUnits()` accepts an exact decimal string, rejects excess fractional digits rather than rounding, and returns a positive safe integer. No hardcoded currency table was added. Currency data follows the deployed Node/ICU version.
- Expense dates are rejected when later than validation time. Text limits now match the approved title/description/merchant/payment-reference values.

Category activity at submission and payment-reference optionality are finalized decisions; category/workflow enforcement and payment-reference requirements at a workflow stage remain unimplemented.

### Approval and audit history

Use append-only Approval records for business decision/transition history: expense, authenticated actor, action, previous/new status, comments (max 1,000 characters), timestamp. Approved rule: rejection reason uses `Approval.comments`; review history time comes from Approval timestamps. No redundant review field is added to Expense.

Use AuditLog for broader security/administrative events: creation/update, submission, cancellation, review decisions, processing, payment, and any required access event. Include actor/entity/action/time and minimal safe metadata such as changed field names/status. Never include passwords, tokens, cookies, authorization headers, bank details, receipt contents, or unnecessary personal data. Approval is decision history; AuditLog is the broader audit trail. Avoid full document snapshots.

## Proposed lifecycle and permissions

The agreed vocabulary is `DRAFT → SUBMITTED → UNDER_REVIEW → APPROVED / REJECTED`, then approved expenses may proceed `APPROVED → PROCESSING → PAID`. Constants exist, but no transition is enforced today.

Approved lifecycle decisions (submission, review, cancellation, and payment transitions are implemented):

1. `∅ → DRAFT`: authenticated EMPLOYEE; owner comes from `request.user.id`.
2. `DRAFT → SUBMITTED`: owner submits; server resolves manager, snapshots assignment, records submission time/history.
3. `SUBMITTED → UNDER_REVIEW`: assigned MANAGER; may be recorded atomically as part of the decision if no separate review-start command is needed.
4. `UNDER_REVIEW → APPROVED` or `REJECTED`: assigned MANAGER with decision history; rejection requires a reason. A manager may not decide their own expense.
5. `APPROVED → PROCESSING → PAID`: FINANCE, with actor/time and approved payment metadata.
6. The owner may cancel only while DRAFT or SUBMITTED, before manager review begins. `CANCELLED` is now a terminal schema status.

**Approved rejected resubmission:** retain the same Expense ID and immutable Approval history. The owner calls `POST /api/expenses/:id/return-to-draft`, clearing current-cycle assignment/submission metadata while retaining prior approvals. The owner can edit and resubmit; the service resolves the current active manager again. Assignment stays stable during an active review cycle.

Backend authorization proposal (frontend visibility is not a security boundary):

- **EMPLOYEE:** create drafts; list/read own expenses only; edit own eligible drafts; submit/cancel only eligible records. No approval/payment actions.
- **MANAGER:** read/list only where `assignedManager` is the authenticated ID; decide only eligible expenses in that scope; cannot decide an expense owned by them. Never rely on query/body role or owner values. Keep assignment stable during a review cycle.
- **FINANCE:** all-expense read and, in a later workflow checkpoint, processing/payment permissions; no manager decision permission.
- **ADMIN:** all-expense and audit read only; no approval, rejection, processing, or payment permission. Do not grant wildcard access or infer Finance permissions.

For a record outside the caller's scope, use a consistent 404 (conceal existence) or 403 policy; decide before implementation.

## Mutation, validation, and security rules

- Only DRAFT fields are editable. After submission, owner, manager, category, amount, currency, date, merchant, title, description, and receipts are immutable during review/payment. Rejected records can be returned to DRAFT under the approved resubmission flow; transition behavior is not implemented.
- Use strict Zod schemas and allowlisted fields; never spread request JSON into a Mongoose update. Derive status, owner, manager, actor, and timestamps in services.
- Validate path/reference IDs using the existing 24-hex ObjectId rule; amount as positive safe integer; currency using runtime ISO currency validation/minor-unit precision; dates as valid ISO 8601 and not future.
- Bound title (120), description (2,000), merchant (120), payment reference (100), and Approval comments (1,000); trim input.
- Validate receipt MIME/type/size/count limits and verify storage keys against trusted upload records. Never accept arbitrary paths, URLs, contents, or client-chosen storage keys.
- Enforce ownership and manager scope in database query predicates. Verify manager role/status at assignment and action as appropriate. Check category existence and active status at an approved point.
- Use conditional atomic writes on ID + expected status + scope. Prevent duplicate submission/decision races. Define an idempotency key for safe client retries or return 409 for stale duplicate commands.
- Write status changes and Approval/AuditLog entries in a transaction when the deployment supports it. If not, approve a recovery/consistency strategy before implementation.
- Do not log request bodies, credentials, receipt contents, or internal database errors.

## Future testing strategy

Use isolated tests, mocks, and an isolated test database/replica set where transactions are needed; never use production Atlas data.

- Create: valid draft; missing/invalid category; malformed ObjectId/date/currency; zero, negative, fractional, unsafe amount; excessive text; inactive category at submission; mass-assignment attempts.
- Edit: owner success; other employee/role denied; non-DRAFT immutable; approved rejected-resubmission policy preserves previous approvals.
- Scope: employee own-only, manager assigned-only, query spoofing cannot widen results, consistent out-of-scope ID behavior.
- Review: assigned manager succeeds; unassigned manager fails; self-approval prevented; employee/Finance/Admin denied unless explicitly approved; rejection reason required.
- Finance/Admin: exact approved permission matrix; no wildcard/inherited permissions without approval.
- Workflow: every valid/invalid transition, duplicate/concurrent submit/decision, idempotency replay and status/history consistency.
- Listing: pagination bounds, stable order, status/category/date filters, invalid ranges, role scope retained under filters.
- Audit/security: append-only approvals; actor from request; required audit events; sensitive metadata rejected; no secrets, hashes, cookies, storage keys, or unapproved user fields serialized.

## Open Decisions

Approved decisions: same-record rejected resubmission; `CANCELLED` terminal status and cancellation cutoff; missing/inactive manager blocks submission; manager is resolved server-side and refreshed on resubmission but stable during review; ADMIN is read/audit only and has no automatic decision/payment permissions; out-of-scope records return 404; rejection reason uses `Approval.comments`; Approval timestamps are authoritative; payment reference is optional and max 100; text limits title 120, description 2,000, merchant 120, rejection/comments 1,000; currency is ISO 4217 with correct minor-unit precision; future expense dates are disallowed; category must be active at submission; single-resource success is direct and lists use `{ data, pagination }`; state/history changes should use conditional updates and transactions where supported, with stale transitions returning 409.

Remaining implementation choices: receipt MIME/count/size restrictions; exact ISO/ICU currency data expectations at deployment; idempotency key mechanics; and the transaction fallback/recovery behavior if the target MongoDB deployment does not support transactions.

## Checkpoint 2 implementation status

**Implemented in this checkpoint:** `CANCELLED` constant; `submittedAt`, `paidAt`, `paidBy`, and optional bounded `paymentReference`; approved text limits; ISO currency membership and precision conversion utility; future-date model validation; model/domain tests.

**Implemented in Checkpoint 3:** authenticated `POST/GET /api/expenses`, `GET /api/expenses/:id`, and `PATCH /api/expenses/:id`, strict Zod request validation, role-scoped reads, owner/draft conditional updates, safe serialization, and audit records in the same transaction as create/update.

**Implemented in Checkpoint 4:** submit, start-review, approve, reject, and return-rejected-to-draft transitions.

**Implemented in Checkpoint 5:** cancel DRAFT/SUBMITTED; process APPROVED as FINANCE; mark PROCESSING paid as FINANCE, recording server-side `paidAt`/authenticated `paidBy` and preserving the payment reference.

**Still unimplemented:** idempotency beyond atomic status conditions and receipt upload. Transactions are used for transitions but support has not been verified against the target MongoDB deployment.

## Architecture conflicts and boundaries

No architecture conflict was found. CRUD routes/controllers/service now exist, but role permissions still cover only test routes and expense scope is applied in route wiring/service queries rather than a centralized business permission map. Workflow validators/transitions do not exist; receipt `storageKey` exists without trusted upload; idempotency is future work. Transactions are used for create/update audit behavior, but support has not been verified against the target deployment. Currency recognition uses deployed Node/ICU data rather than a committed table, so runtime parity should be checked. Approval append-only behavior and AuditLog sensitive-key validation align with the design.

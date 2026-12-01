# Frontend Expense API and State

## Scope

The expense feature currently provides API communication, Redux state, and hooks only. It does not provide expense screens or business rules. Requests follow the contracts in `docs/api/expense-management-api.md`; role authorization and ownership enforcement remain backend responsibilities.

## API module

`frontend/src/features/expenses/expenseApi.js` centralizes the documented CRUD and workflow calls. List methods pass pagination and filters as query parameters. Mutations pass only the endpoint body specified by the API contract. The service returns the backend response as received: direct objects for one expense and `{ data, pagination }` for lists.

Protected requests use `apiRequest` with the access token supplied by Redux thunk state. The client adds `Authorization: Bearer ...` and rejects a missing token locally with a normalized 401 `AUTHENTICATION_REQUIRED` error. It does not import the Redux store, avoiding an API/store dependency cycle. The Axios client continues to include browser credentials for the backend's HttpOnly refresh cookie, but JavaScript never reads that cookie. Authentication errors are rejected normally; no request is silently accepted and no automatic refresh interceptor is installed.

## Redux feature structure

`frontend/src/features/expenses/expenseSlice.js` registers the `expenses` reducer alongside `auth` in `frontend/src/app/store.js`. It contains:

- `items` and `pagination` for the current expense list.
- `currentExpense` for the selected resource.
- `pendingApprovals` and its pagination metadata.
- List filters and approval query parameters.
- Separate list, detail, and approvals loading/error states.
- Per-operation mutation loading/error states for creation, editing, and workflow actions.

The slice stores API expense resources and safe error fields only. It does not store credentials or access tokens; thunks read the access token from the existing in-memory auth state when a request starts. Expense data is not persisted to browser storage. List and detail results are held in separate view state to support both use cases without introducing a second entity cache.

## Hooks

`frontend/src/features/expenses/useExpenses.js` exposes small hooks:

- `useExpenses()` for list state, filtering, creation, draft updates and employee actions.
- `useExpense(id)` for loading a single expense.
- `usePendingApprovals()` for manager approvals and pagination.
- `useExpenseActions()` for manager and finance workflow mutations.

Hooks do not enforce role permissions. Components should only present actions suitable for the signed-in user, while the backend remains the security boundary.

## Workflow call coverage

The service includes the documented calls for create/list/get/update; submit/return-to-draft/cancel; pending approvals/start-review/approve/reject; and process/paid. Optional action bodies default to `{}` only for endpoints whose contract permits an empty body. API validation remains on the backend.

## Integration limitation

The API contract documents `GET /api/approvals/pending`, but the inspected current backend `createApiRouter` mounts health and expense routers only. The frontend method is ready for the documented path, but that endpoint cannot be confirmed against the current backend until its route is available. No backend files were changed in this checkpoint.

## Employee create/edit forms

The employee workspace now routes to create and draft-edit forms. Amount entry is converted to integer minor units using the runtime's ISO currency fraction digits, without rounding. Dates, required values, and approved text limits are checked before API calls. Draft edits use the existing detail and PATCH APIs, and non-DRAFT records are not editable.

The authenticated `GET /api/categories` endpoint now supplies active categories for creation. Categories are not hardcoded or inferred from existing claims. Empty and failed category responses keep creation safely disabled and offer a retry. Editing preserves the current category; the edit form does not change it.

## Employee lifecycle actions

Expense details expose only status-appropriate employee actions: submit for DRAFT, return to draft for REJECTED, and cancel for DRAFT/SUBMITTED. Submit and cancel require browser confirmation; actions become disabled while pending. On success the returned resource is followed by a detail refetch. The API remains authoritative for permissions and transitions. Rejection reason is displayed only if the expense response explicitly includes a safe rejection-reason field; the frontend does not infer or fetch Approval history.

## Verification boundaries

API and Redux tests use mocked Axios adapters and mocked response data. They verify paths, methods, request bodies, query parameters, Bearer attachment, missing-token failure, error propagation, pagination, state transitions, and workflow mutation state. They do not call MongoDB or represent live backend integration tests.

# Backend architecture

## Scope today

The backend is a separate JavaScript ES module application using Node.js, Express 5, and Mongoose. It currently provides two health endpoints and shared backend infrastructure. Authentication, business APIs, and expense workflows are not implemented.

## Source layout

```text
backend/src/
  config/
    database.js             # Mongoose connection lifecycle and connection state
    env.js                  # dotenv loading and startup environment validation
  controllers/
    health.controller.js    # HTTP request and response handling for health
  middleware/
    errorHandler.js         # Maps errors to safe API responses
    notFoundHandler.js      # Converts unmatched routes to 404 errors
    validateRequest.js      # Reusable Zod parsing for body, params, and query
  models/
    Approval.js
    AuditLog.js
    Category.js
    Expense.js
    User.js
    constants.js            # Shared role, status, and audit entity enums
  routes/
    api.routes.js           # Versionless API route composition under /api
    health.routes.js
  services/
    health.service.js       # Database-aware health status
  tests/                    # Node test runner and Supertest tests
  utils/
    ApiError.js             # Safe application error type
  validators/
    common.validators.js    # Reusable ObjectId validation schema
  app.js                    # Express app construction; safe to import in tests
  server.js                 # Validates configuration, connects to MongoDB, then listens
```

Routes map HTTP paths to controllers. Controllers translate requests into responses. Services contain reusable application logic. Models define persisted structures. Middleware handles parsing, validation, 404s, and error responses. `app.js` constructs Express without starting a listener; `server.js` performs startup.

## Request lifecycle and errors

1. `server.js` imports the validated backend environment and awaits the Mongoose connection before calling `listen()`.
2. Express applies Helmet, the configured frontend CORS origin, and JSON parsing (1 MB limit).
3. `/api` routes handle known requests. Reusable `validateRequest()` uses Zod schemas and puts parsed values on `request.validated`.
4. `notFoundHandler` turns unmatched routes into `NOT_FOUND` errors.
5. `errorHandler` returns a consistent JSON envelope. It maps malformed JSON, Zod/Mongoose validation errors, invalid identifiers, duplicate keys, and database availability errors to appropriate statuses. Internal error messages and stack traces are not returned or logged.

Response format:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Request validation failed.",
    "details": [{ "path": "params.id", "message": "Expected a valid ObjectId." }]
  }
}
```

`details` is omitted when there are no safe validation details. Internal errors use a generic message. Database error messages, stack traces, and connection strings are not included.

## Environment and local operation

Create `backend/.env` from `backend/.env.example`, then replace the MongoDB URI placeholder with the Atlas connection string for the development database. The URI belongs only in the backend environment file; `.env` files are ignored by Git. URL-encode special characters in database usernames and passwords. Configure Atlas Network Access for the machine that runs the backend.

Example shape (placeholders only):

```env
PORT=4000
NODE_ENV=development
FRONTEND_ORIGIN=http://127.0.0.1:5173
MONGODB_URI=mongodb+srv://<database-user>:<encoded-password>@<cluster-host>/expenseflow?retryWrites=true&w=majority
```

From PowerShell at the repository root:

```powershell
Copy-Item backend/.env.example backend/.env
Set-Location backend
npm ci
npm run dev
```

The development server does not listen until MongoDB connects. Run the backend test suite with `npm test`; run a one-time server with `npm start`.

## Current boundaries

Phase 4 Checkpoint 1 prepares bcrypt password hashing, optional token configuration validation, and a guarded development seeder. It does not implement login, logout, JWT issuance, refresh-token cookies or rotation, authentication middleware, or role authorization. Expense CRUD, approval processing, reimbursement processing, file upload, and production deployment are also not implemented. Future routes should be added as focused modules; frontend role visibility is not backend authorization.

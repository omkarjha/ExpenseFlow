# Initial API endpoints

This document records the initial health contract. Authentication, expense, category, manager approval, Finance payment, and Admin audit APIs have since been added; see `authentication-foundation.md` and `expense-management-api.md` for their current contracts.

## Implemented

| Method and path | Behavior | Success | Failure |
|---|---|---|---|
| `GET /api/health` | Reports that the API process responds. Preserves the original response body. | `200` — `{"status":"ok","service":"expenseflow-api"}` | — |
| `GET /api/health/db` | Reads Mongoose's actual connection state. | `200` — `{"status":"ok","service":"expenseflow-api","database":{"status":"connected"}}` | `503` with `database.status` set to `disconnected` if the connection drops after startup. |

The Admin-only audit list is `GET /api/audit-logs`; its pagination, filters, safe serialization, and role behavior are documented in `expense-management-api.md`.

`POST /api/users` is available to authenticated ADMIN users to provision an active account. It accepts `name`, `email`, `employeeId`, `role`, `password`, and optional `department`, `designation`, and employee `managerId`. The server hashes the password, rejects duplicate emails, records a `USER_CREATED` audit event, and returns a safe user object. There is no public self-registration, user listing, editing, or deactivation endpoint.

Startup waits for MongoDB before opening the HTTP listener. If the initial connection fails, the process exits and these endpoints are not available until the backend is restarted successfully.

## API errors

Errors use this envelope:

```json
{
  "error": {
    "code": "NOT_FOUND",
    "message": "Route not found."
  }
}
```

Validation errors can include a `details` array containing safe field paths and messages. Current mappings include:

| HTTP status | Error code | Example condition |
|---:|---|---|
| 400 | `MALFORMED_JSON` | Invalid JSON request body |
| 400 | `VALIDATION_ERROR` | Zod or Mongoose validation failure |
| 400 | `INVALID_IDENTIFIER` | Mongoose identifier cast failure |
| 404 | `NOT_FOUND` | No route matches the request |
| 409 | `DUPLICATE_RESOURCE` | MongoDB duplicate-key error |
| 413 | `PAYLOAD_TOO_LARGE` | JSON body exceeds the 1 MB limit |
| 503 | `SERVICE_UNAVAILABLE` | MongoDB server selection or network error |
| 500 | `INTERNAL_ERROR` | Unexpected server error |

Responses do not include stack traces, database error messages, or connection details.

## Admin capabilities not implemented

User listing, user editing/deactivation, category writes, report aggregation, and persisted settings are not implemented. Their paths and permissions must be designed before exposure. Current category access is authenticated and read-only; only active categories are returned. Protected business APIs require authentication; no unauthenticated employee or expense data endpoints are exposed.

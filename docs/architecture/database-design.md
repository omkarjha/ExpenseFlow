# Database design

## Collections and references

The models use Mongoose ObjectId references and timestamps. Unless an explicit collection name is configured, Mongoose uses its pluralized collection name.

```mermaid
erDiagram
  USER ||--o{ USER : manager
  USER ||--o{ EXPENSE : employee
  USER o|--o{ EXPENSE : assignedManager
  CATEGORY ||--o{ EXPENSE : category
  EXPENSE ||--o{ APPROVAL : history
  USER ||--o{ APPROVAL : actor
  USER ||--o{ AUDIT_LOG : actor
  USER ||--o{ AUDIT_LOG : affectedEntity
  EXPENSE ||--o{ AUDIT_LOG : affectedEntity
  CATEGORY ||--o{ AUDIT_LOG : affectedEntity
  APPROVAL ||--o{ AUDIT_LOG : affectedEntity
```

`AuditLog.entityType` and `entityId` use a Mongoose `refPath` for the affected core entity. References are not automatically populated; callers should populate only the fields needed for a response.

## Model fields and constraints

### User (`users`)

- `name`, `email`, `passwordHash`, `employeeId`, `role`, and `accountStatus` are required.
- `department`, `designation`, and `manager` are optional; `manager` references another `User` and cannot reference the same user.
- Roles are `EMPLOYEE`, `MANAGER`, `FINANCE`, and `ADMIN`.
- Email is trimmed, lowercased, format-checked, and protected by a unique index.
- `passwordHash` is `select: false` and removed from `toJSON()` and `toObject()` output.
- `accountStatus` is a required string because the approved specification does not define its allowed values.

### Expense (`expenses`)

- `employee` (User), `category` (Category), `title`, `amountMinor`, `currency`, `expenseDate`, and `status` are required.
- `assignedManager` references User and is optional so a draft can exist before assignment.
- `description`, `merchant`, and `receipts` are optional. Receipt records contain only `originalName`, `mimeType`, `sizeBytes`, `storageKey`, and `uploadedAt`; file contents are not stored in this schema.
- `amountMinor` must be a positive safe integer. Fractional minor units and floating-point amounts are rejected.
- Currency is normalized to uppercase and must contain three letters.
- Status values are `DRAFT`, `SUBMITTED`, `UNDER_REVIEW`, `APPROVED`, `REJECTED`, `PROCESSING`, and `PAID`; new records default to `DRAFT`.

### Category (`categories`)

- `name` and `code` are required; `description` is optional; `isActive` defaults to true.
- `code` is trimmed, uppercased, and protected by a unique index.

### Approval (`approvals`)

- `expense` references Expense, `actor` references User, and `action` and `newStatus` are required.
- `previousStatus` is optional for an initial transition; `previousStatus` and `newStatus` use the Expense status enum. `comments` is optional.
- Mongoose query updates, replacements, deletes, bulk writes, and saves of existing records are blocked by model middleware to preserve append-only history in application code.
- `action` remains a required string because the specification does not define an action enum.

### AuditLog (`auditlogs`)

- `actor` references User. `action`, `entityType`, and `entityId` are required. `entityId` uses `refPath: 'entityType'`.
- `entityType` is limited to `User`, `Expense`, `Category`, and `Approval`.
- `metadata` defaults to an object and rejects nested keys matching password, token, secret, credential, authorization, or cookie.

All five schemas enable `createdAt` and `updatedAt` timestamps.

## Indexes

| Model | Index | Purpose |
|---|---|---|
| User | unique `email` | Normalized user lookup and duplicate prevention |
| User | `manager` | Find reports for a manager |
| Expense | `employee`, `status`, `createdAt` descending | Employee expense lists |
| Expense | `assignedManager`, `status`, `createdAt` descending | Manager review lists |
| Category | unique `code` | Category lookup and duplicate prevention |
| Category | `isActive` | Active category selection |
| Approval | `expense`, `createdAt` | Expense history ordering |
| Approval | `actor`, `createdAt` descending | Actor history |
| AuditLog | `entityType`, `entityId`, `createdAt` descending | Entity audit history |
| AuditLog | `actor`, `createdAt` descending | Actor audit history |

Uniqueness is enforced by MongoDB indexes when the indexes have been created in the database; Mongoose's `unique` index option is not itself a document validator. No model tests write to Atlas.

## Deliberate limits

The schemas define persistence constraints only. They do not implement authentication, role authorization, expense state transitions, approval decisions, finance payments, or receipt storage services. No Notification model is part of this checkpoint's five-model scope.

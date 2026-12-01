# ExpenseFlow Engineering Guidelines

## Project overview and technology

ExpenseFlow is an enterprise-style employee expense and reimbursement management system. It centralizes employee claim submission, managerial review, finance processing, reimbursement tracking, and financial reporting. Build it as a maintainable internal product and a practical React/MERN engineering project.

- Frontend: React with Vite, JavaScript (ES6+), React Router, Redux Toolkit, Context API where appropriate, Tailwind CSS, shadcn/ui, Axios, and Recharts.
- Backend: Node.js, Express, MongoDB, Mongoose, JWT authentication, bcrypt password hashing, and Cloudinary receipt uploads.
- Testing: Vitest, React Testing Library, an appropriate Node.js test framework, and Supertest for API tests.
- Use compatible stable package versions and avoid unnecessary dependencies.

## Application roles and boundaries

- Employees submit claims, upload receipts, edit drafts, track approval status, and view reimbursement history.
- Managers review assigned team claims, approve or reject them with comments, and monitor pending approvals.
- Finance and administrators manage employees, categories and policies, approved reimbursements, payment status, financial reports, and audit logs.
- Enforce role-based permissions on the backend. Frontend visibility is not authorization.

## Frontend architecture and React standards

Use a feature-based structure. Keep routing and application composition in `src/app`, feature-owned behavior in `src/features`, shared UI in `src/components`, reusable hooks in `src/hooks`, utilities in `src/lib`, and global tokens and styles in `src/styles`.

Use functional components, clear props and composition, and focused modules. Use React hooks where they solve a real problem: `useState`, `useEffect`, `useContext`, `useReducer`, `useRef`, `useMemo`, and `useCallback`. Add custom hooks for reusable behavior. Use controlled or uncontrolled forms intentionally. Include protected routes, error boundaries, lazy loading, and accessible loading, success, empty, and error states where the product needs them. Understand React rendering, reconciliation, DOM references, and event handling; do not force concepts into the app without a use case.

### State management

- Redux Toolkit and slices: shared business state.
- Context API: lightweight application-wide concerns.
- Local state: component-specific interactions.
- Server state: handle fetching, caching, and synchronization deliberately.
- Do not keep duplicate copies of the same data.

## Backend architecture and standards

Use modular MVC with a service layer. Separate routes, controllers, services, models, middleware, validators, and utilities. Keep business rules out of route handlers and frontend components.

Provide RESTful APIs, centralized error handling, request validation, authentication and role authorization middleware, pagination, filtering, sorting, consistent response shapes, appropriate HTTP status codes, and async/await with proper error handling.

## Data model and database standards

Use Mongoose schemas with validation, timestamps, appropriate references or embedded documents, useful indexes, and data integrity checks. Core entities are User, Expense, ExpenseCategory, Approval, Notification, and AuditLog. Use aggregation pipelines for financial reporting. Avoid unnecessary collections and overcomplicated schemas.

## Authentication and security

- Use short-lived JWT access tokens and rotating refresh tokens stored only in secure HttpOnly cookies.
- Hash passwords with bcrypt; support refresh-token revocation.
- Protect routes with authentication and role-based authorization.
- Validate and sanitize requests; validate uploaded files securely.
- Protect environment variables and secrets; configure appropriate CORS and security headers.
- Never expose secrets or refresh tokens to frontend JavaScript.

## Expense approval rules

Use controlled backend-validated transitions:

`DRAFT → SUBMITTED → UNDER_REVIEW → APPROVED / REJECTED`

`APPROVED → PROCESSING → PAID`

Support rejection reasons, approval comments, receipt attachments, expense-policy validation, audit history, and reimbursement tracking. Employees cannot approve their own expenses. Managers can approve only claims within their authorized scope. Finance actions require the appropriate permissions.

## Design system and accessibility

Use a Corporate Clean / SaaS visual style: clear hierarchy, purposeful whitespace, structured navigation, distinctive financial data presentation, responsive tables, accessible forms, and meaningful empty and error states. Avoid purple or neon gradients, fake testimonials, decorative statistics, repetitive patterns, excessive rounded containers, random icons, and unnecessary animation.

Preserve the ExpenseFlow 60/30/10 identity:

- Primary neutral / ink: `#292923`
- Beige: `#E9DFC9`
- Slate blue: `#294A63`
- Burnt copper: `#C47A53`

Define semantic design tokens for backgrounds, surfaces, text, borders, actions, accent, success, warning, and error. Use Manrope for headings, Source Sans 3 for body text, and tabular numerals for financial values. Check contrast; do not assume the palette is accessible.

Meet these accessibility requirements: check at a 390px mobile viewport with no horizontal overflow; provide interactive targets of at least 44px; show visible keyboard focus; use semantic HTML and accessible form labels; maintain at least 4.5:1 contrast for normal text; and communicate statuses with text or another non-color cue.

## Code quality and tests

Use meaningful names, focused maintainable components, and appropriate reusable components. Avoid giant components, duplicate business logic, and unnecessary abstractions. Write tests for critical workflows. Keep code readable and explainable. Do not create files merely to reach a count; approximately 60–80 meaningful source files is a planning target only.

## Incremental development workflow

For each approved phase:

1. Inspect the existing project.
2. Explain the implementation plan and identify files to create or modify.
3. Implement only the approved scope; do not silently rewrite working modules.
4. Run relevant tests and checks.
5. Review the resulting changes.
6. Explain important technical decisions, alternatives, and trade-offs.
7. Document incomplete work and known limitations.

Do not move to the next phase without explicit approval. Never claim tests, security checks, or accessibility checks passed unless they were actually performed. Prefer implementation the developer can understand, demonstrate, debug, maintain, and extend.

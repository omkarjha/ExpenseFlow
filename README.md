# ExpenseFlow

ExpenseFlow is an employee expense and reimbursement management application. The repository keeps the React frontend and Express API in separate packages so each app has its own dependencies.

## Requirements

- Node.js 20.19+ or 22.12+
- npm

## Setup

Install each application's dependencies from the repository root:

```powershell
npm --prefix frontend install
npm --prefix backend install
```

Copy `backend/.env.example` to `backend/.env` to customize the API port or frontend origin. The defaults work for local development.

## Run

Open two terminals at the repository root:

```powershell
npm run dev:frontend
```

```powershell
npm run dev:backend
```

The frontend runs at http://127.0.0.1:5173. The API health endpoint is http://127.0.0.1:4000/api/health. Build the frontend with `npm run build`.

## Structure

- `frontend/src/app` — application routing and shell
- `frontend/src/features` — feature-owned pages and behavior
- `frontend/src/styles` — global styles and design tokens
- `backend/src` — Express application and server entry point

Tailwind CSS 4 is configured through its Vite plugin. `components.json` and the `@` source alias prepare the frontend for shadcn/ui component generation. No generated component library is included yet.

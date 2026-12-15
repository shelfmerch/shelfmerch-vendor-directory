# ShelfMerch Vendor Directory

Internal application for ShelfMerch employees to keep vendor contacts, order minimums, categories, catalogs, and price lists in one place.

Phase 1 is the project foundation only. Authentication, database models, vendor management, and document uploads are not implemented yet.

## Applications

- `frontend` — React, TypeScript, Vite, Tailwind CSS, and shadcn/ui
- `backend` — Node.js, Express, TypeScript, Zod, and security middleware

The API base path is `/api/v1`. During development, the Vite server proxies `/api` to the backend.

## Prerequisites

- Node.js 20 or newer
- npm 11 or newer

## Setup

From the repository root:

```bash
npm install
npm install --prefix backend
npm install --prefix frontend
```

Copy the environment examples if you need to override the local defaults:

```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
```

On Windows PowerShell:

```powershell
Copy-Item backend/.env.example backend/.env
Copy-Item frontend/.env.example frontend/.env
```

The API starts without a `.env` file. `PORT` defaults to `4000` and `CLIENT_ORIGIN` defaults to `http://localhost:5173`. MongoDB, JWT, and AWS values are optional until those features are built. When a value is present, it is validated. Do not commit real credentials.

## Scripts

| Command                | Purpose                                |
| ---------------------- | -------------------------------------- |
| `npm run dev`          | Start the API and the web app together |
| `npm run dev:backend`  | Start the API with reload              |
| `npm run dev:frontend` | Start the Vite dev server              |
| `npm run build`        | Build both applications                |
| `npm run lint`         | Lint both applications                 |
| `npm run typecheck`    | Type-check both applications           |
| `npm run format`       | Format the repository with Prettier    |

The web app runs at [http://localhost:5173](http://localhost:5173). The API runs at [http://localhost:4000](http://localhost:4000).

Health check:

```bash
curl http://localhost:4000/api/v1/health
```

## Current API

`GET /api/v1/health` returns:

```json
{
  "success": true,
  "data": {
    "status": "ok",
    "service": "shelfmerch-vendor-directory-api",
    "timestamp": "2026-01-01T00:00:00.000Z",
    "uptimeSeconds": 1
  }
}
```

Unknown routes return a JSON error. Invalid environment configuration stops the API at startup.

## Project layout

```text
shelfmerch-vendor-directory/
├── frontend/
├── backend/
├── docs/
│   └── PROJECT_SPEC.md
├── .gitignore
└── README.md
```

Product requirements live in [docs/PROJECT_SPEC.md](docs/PROJECT_SPEC.md).

## Next phase

Connect MongoDB and add employee authentication with secure HTTP-only JWT cookies before vendor, category, or document features.

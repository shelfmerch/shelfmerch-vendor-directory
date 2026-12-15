# ShelfMerch Vendor Directory

Internal application for ShelfMerch employees to keep vendor contacts, order minimums, categories, catalogs, and price lists in one place.

Phase 2 adds the MongoDB connection and collection models. Authentication, vendor management, and document uploads are not implemented yet.

## Applications

- `frontend` — React, TypeScript, Vite, Tailwind CSS, and shadcn/ui
- `backend` — Node.js, Express, TypeScript, MongoDB, Zod, and security middleware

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

The API starts without a `.env` file. `PORT` defaults to `4000` and `CLIENT_ORIGIN` defaults to `http://localhost:5173`. Leave `MONGODB_URI` blank to start without a database. When it is set, it must point at this application's own database:

| Environment | Database name             |
| ----------- | ------------------------- |
| development | `shelfmerch_vendors_dev`  |
| test        | `shelfmerch_vendors_test` |
| production  | `shelfmerch_vendors`      |

The development placeholder is `mongodb://127.0.0.1:27017/shelfmerch_vendors_dev`. Do not point it at an existing ShelfMerch production or staging database. JWT and AWS values remain optional until those features are built. Do not commit real credentials.

## Scripts

| Command                | Purpose                                  |
| ---------------------- | ---------------------------------------- |
| `npm run dev`          | Start the API and the web app together   |
| `npm run dev:backend`  | Start the API with reload                |
| `npm run dev:frontend` | Start the Vite dev server                |
| `npm run build`        | Build both applications                  |
| `npm run lint`         | Lint both applications                   |
| `npm run typecheck`    | Type-check both applications             |
| `npm run test`         | Run the backend model and database tests |
| `npm run format`       | Format the repository with Prettier      |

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

`GET /api/v1/ready` checks MongoDB:

- `200` when the database connection is open
- `503` when MongoDB is not configured or not connected

The response does not include the connection string. Unknown routes return a JSON error. Invalid environment configuration stops the API at startup. A configured database that cannot be reached also stops startup, and the connection string is not written to the log.

## Database

Install MongoDB locally, then set `MONGODB_URI` in `backend/.env` to the development placeholder. Start the API after that. It connects during startup and disconnects on shutdown.

Seed the development categories:

```bash
npm run seed:categories --prefix backend
```

The seed is idempotent. Running it again does not create duplicate categories. It runs only against `shelfmerch_vendors_dev` and refuses a production database. It does not run automatically when the API starts, and it does not create vendors or employee accounts.

Categories: Apparel, Electronics, Bags, Drinkware, Stationery, Accessories, Food & Beverage, Corporate Gifts, Home & Living, Travel & Lifestyle, Packaging, and Other.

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

Add employee authentication with secure HTTP-only JWT cookies before vendor, category, or document features.

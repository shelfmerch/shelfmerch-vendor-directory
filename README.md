# ShelfMerch Vendor Directory

Internal application for ShelfMerch employees to keep vendor contacts, order minimums, categories, catalogs, and price lists in one place.

Phase 3 adds employee authentication. Vendor management and document uploads are not implemented yet.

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

The development placeholder is `mongodb://127.0.0.1:27017/shelfmerch_vendors_dev`. Do not point it at an existing ShelfMerch production or staging database. Do not commit real credentials.

Leave `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET` blank in development. The API generates two different local secrets and appends them to `backend/.env` without printing them or changing `MONGODB_URI`. Production refuses to start when either secret is missing, weak, or identical. Access tokens expire after 15 minutes and refresh tokens after 7 days unless those durations are changed. Set `COOKIE_SECURE=true` behind HTTPS. `FRONTEND_URL` is the browser origin allowed by CORS; it defaults to `CLIENT_ORIGIN`.

## Scripts

| Command                                 | Purpose                                |
| --------------------------------------- | -------------------------------------- |
| `npm run dev`                           | Start the API and the web app together |
| `npm run dev:backend`                   | Start the API with reload              |
| `npm run dev:frontend`                  | Start the Vite dev server              |
| `npm run build`                         | Build both applications                |
| `npm run lint`                          | Lint both applications                 |
| `npm run typecheck`                     | Type-check both applications           |
| `npm run test`                          | Run the backend tests                  |
| `npm run create-admin --prefix backend` | Create the first administrator         |
| `npm run format`                        | Format the repository with Prettier    |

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

## Authentication

Employees sign in with email and password. There is no public registration and no vendor login. Passwords are stored with Argon2id. Access and refresh tokens are HTTP-only cookies (`SameSite=Lax`, `Secure` in production) and are not returned in JSON or stored in browser storage.

| Method | Path                           | Purpose                                                           |
| ------ | ------------------------------ | ----------------------------------------------------------------- |
| `GET`  | `/api/v1/auth/csrf`            | Issue the CSRF token required for state-changing requests         |
| `POST` | `/api/v1/auth/login`           | Sign in and set authentication cookies                            |
| `POST` | `/api/v1/auth/logout`          | Revoke the refresh session and clear cookies                      |
| `GET`  | `/api/v1/auth/me`              | Return the signed-in employee, or `401`                           |
| `POST` | `/api/v1/auth/refresh`         | Rotate the refresh session and issue a new access token           |
| `POST` | `/api/v1/auth/forgot-password` | Accept a reset request without revealing whether the email exists |
| `POST` | `/api/v1/auth/reset-password`  | Consume a single-use reset token                                  |

Login is limited to 20 attempts per 15 minutes. Unknown emails, wrong passwords, and inactive accounts all return `401` with `Invalid email or password`. Admin-only permissions return `403`.

Password reset tokens are hashed, expire after 30 minutes, and can be used once. A successful reset revokes existing sessions. Email delivery is not configured, so the API reports reset delivery as `pending` and the login page does not show a reset link.

Refresh sessions are stored in `sessions` (`userId`, SHA-256 `tokenHash`, `expiresAt`, `revokedAt`). Reset tokens are stored in `password_reset_tokens` (`userId`, SHA-256 `tokenHash`, `expiresAt`, `usedAt`). Neither collection stores raw tokens.

### First administrator

Run this only against `shelfmerch_vendors_dev`. It is not run on startup and it does not create employee accounts.

```bash
npm run create-admin --prefix backend
```

The command prompts for a name, email, and masked password. To supply them without a prompt, set `ADMIN_NAME`, `ADMIN_EMAIL`, and `ADMIN_PASSWORD` in the shell first, then remove `ADMIN_PASSWORD` from the environment. The command refuses any database other than `shelfmerch_vendors_dev`, rejects duplicate emails, and never prints the password or its hash.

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

Add vendor listing, create, and edit for signed-in employees. Do not add public registration, vendor login, or document uploads yet.

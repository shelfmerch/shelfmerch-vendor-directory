# ShelfMerch Supplier Directory

Internal application for ShelfMerch users to keep supplier contacts, order minimums, categories, catalogs, and price lists in one place.

Users sign in with invitation-based accounts. Supplier records, category administration, supplier search, and private catalog uploads are available.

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

`BANK_DETAILS_KEY` is separate from the JWT secrets. Leave it blank until an administrator needs to store bank details. Generate a 32-byte key locally, encode it as base64, and put it only in `backend/.env`. Until that key is set, supplier saves still work, and a request that includes bank details returns `503` with `Bank detail storage is not configured.` The API does not store bank details in plaintext.

Invitation and password-reset links use `APP_URL`, which defaults to `FRONTEND_URL`. Email is sent with Nodemailer. Set `EMAIL_SERVICE=gmail`, `EMAIL_USER`, `EMAIL_PASSWORD`, and `EMAIL_FROM` to use Gmail SMTP. Optional `EMAIL_HOST`, `EMAIL_PORT`, and `EMAIL_SECURE` override the service defaults. The examples contain placeholders only. The API never logs mailbox credentials, invitation links, or reset tokens. If those mailbox values are missing, user invitations are refused and the login page hides the password-reset link.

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

The seed is idempotent. Running it again inserts only categories whose names are not already present. It does not rename, replace, or delete existing categories. It runs only against `shelfmerch_vendors_dev` and refuses a production database. It does not run automatically when the API starts, and it does not create suppliers or user accounts.

Categories: Apparel, Aprons, Corporate Gifts, Printing, Bags, Handmade Choclates & Foods, Caps, Metal Sheets, Mugs, Totebags, DTF Film & Sublimation, Machinery, Beauty Products, Packaging, Toys, Socks, T-Shirts, Employee Kits, Hoodies, and Backpacks.

Run the seed command when you want missing development categories inserted. It does not recreate removed categories or overwrite existing ones. There are no subcategories.

## Authentication

Users sign in with email and password. There is no public registration and no supplier login. New passwords must be at least 6 characters and may include letters, numbers, and special characters. Passwords are stored with Argon2id. Access and refresh tokens are HTTP-only cookies (`SameSite=Lax`, `Secure` in production) and are not returned in JSON or stored in browser storage.

| Method | Path                           | Purpose                                                           |
| ------ | ------------------------------ | ----------------------------------------------------------------- |
| `GET`  | `/api/v1/auth/csrf`            | Issue the CSRF token required for state-changing requests         |
| `POST` | `/api/v1/auth/login`           | Sign in and set authentication cookies                            |
| `POST` | `/api/v1/auth/logout`          | Revoke the refresh session and clear cookies                      |
| `GET`  | `/api/v1/auth/me`              | Return the signed-in user, or `401`                               |
| `POST` | `/api/v1/auth/refresh`         | Rotate the refresh session and issue a new access token           |
| `GET`  | `/api/v1/auth/email-status`    | Report whether outbound email is configured, without mailbox details |
| `POST` | `/api/v1/auth/forgot-password` | Accept a reset request without revealing whether the email exists    |
| `POST` | `/api/v1/auth/reset-password`  | Consume a single-use reset token                                     |
| `GET`  | `/api/v1/auth/invitations/validate` | Check an invitation token before password creation               |
| `POST` | `/api/v1/auth/invitations/accept`   | Create the user account from a valid invitation                 |

Login is limited to 20 attempts per 15 minutes. Unknown emails, wrong passwords, inactive accounts, and people who have only been invited all return `401` with `Invalid email or password`. Admin-only permissions return `403`.

Password reset tokens are hashed, expire after 30 minutes, and can be used once. A successful reset revokes existing sessions. When email is configured, the login page links to `/forgot-password`. A reset request then uses one generic response whether or not that email has an account. When email is not configured, every request reports delivery as `pending` and does not reveal whether the account exists. If sending fails, the public response stays the same as a request for an unknown address. The API records that the message was not sent without including the address or reset link.

Administrators manage users at `/employees`:

| Method  | Path                                      | Purpose                                      |
| ------- | ----------------------------------------- | -------------------------------------------- |
| `GET`   | `/api/v1/users`                           | List accounts and outstanding invitations    |
| `POST`  | `/api/v1/users/invite`                    | Invite a user and send the email             |
| `POST`  | `/api/v1/users/invitations/:id/resend`    | Replace the token, refresh expiry, and resend |
| `POST`  | `/api/v1/users/invitations/:id/revoke`    | Revoke a pending invitation                  |
| `PATCH` | `/api/v1/users/:id`                       | Update a user's name or role                 |
| `PATCH` | `/api/v1/users/:id/status`                | Activate or deactivate an existing account   |

Non-administrators cannot call these routes. An administrator cannot remove their own access, and the last active administrator cannot be demoted or deactivated.

Refresh sessions are stored in `sessions` (`userId`, SHA-256 `tokenHash`, `expiresAt`, `revokedAt`). Reset tokens are stored in `password_reset_tokens` (`userId`, SHA-256 `tokenHash`, `expiresAt`, `usedAt`). Pending invitations are stored in `employee_invitations` (`name`, `email`, `role`, SHA-256 `tokenHash`, `invitedBy`, `expiresAt`, `acceptedAt`, `revokedAt`). Invitations expire after 48 hours. Only one outstanding invitation is allowed per email. Raw tokens are never stored. Accepting an invitation creates the user with the name, email, and role from that invitation, then marks it used. The new user is not signed in automatically.

### First administrator

Run this only against `shelfmerch_vendors_dev`. It is not run on startup and it does not create user accounts.

```bash
npm run create-admin --prefix backend
```

The command prompts for a name, email, and masked password (minimum 6 characters). To supply them without a prompt, set `ADMIN_NAME`, `ADMIN_EMAIL`, and `ADMIN_PASSWORD` in the shell first, then remove `ADMIN_PASSWORD` from the environment. The command refuses any database other than `shelfmerch_vendors_dev`, rejects duplicate emails, and never prints the password or its hash.

## Project layout

```text
shelfmerch-vendor-directory/
├── frontend/
├── backend/
├── docs/
│   ├── PROJECT_SPEC.md
│   ├── VENDOR_API.md
│   ├── DOCUMENT_API.md
│   └── S3_SETUP.md
├── .gitignore
└── README.md
```

Product requirements live in [docs/PROJECT_SPEC.md](docs/PROJECT_SPEC.md). The supplier API contract is in [docs/VENDOR_API.md](docs/VENDOR_API.md). Document uploads are described in [docs/DOCUMENT_API.md](docs/DOCUMENT_API.md) and [docs/S3_SETUP.md](docs/S3_SETUP.md).

## Suppliers

Every active user can view the same supplier records. Only an administrator can create or change them. `createdBy` and `updatedBy` are accountability fields, not visibility rules.

| Method | Path | Who |
| --- | --- | --- |
| `POST` | `/api/v1/vendors` | Admin only. Creates an active supplier |
| `GET` | `/api/v1/vendors` | Admin and user. Paginated shared list, search, and filters |
| `GET` | `/api/v1/vendors/filter-options` | Admin and user. Location and category choices from supplier data |
| `GET` | `/api/v1/vendors/:id` | Admin and user. Includes bank-detail state, not the plaintext |
| `GET` | `/api/v1/vendors/:id/bank-details` | Admin and user. Decrypted bank details, `Cache-Control: no-store` |
| `PATCH` | `/api/v1/vendors/:id` | Admin only. Partial edit, not status |
| `PATCH` | `/api/v1/vendors/:id/status` | Admin only. `active` or `inactive` |
| `GET` | `/api/v1/categories` | Admin and user. Active categories by default. `counts=true` adds supplier counts |
| `POST` | `/api/v1/categories` | Admin only |
| `PATCH` | `/api/v1/categories/:id` | Admin only. Rename, same id |
| `PATCH` | `/api/v1/categories/:id/status` | Admin only. Activate or deactivate |

List queries accept `page`, `limit` (default 20, maximum 100), `search`, `categoryId`, `country`, `state`, `city`, `status`, `sortBy` (`companyName`, `country`, `createdAt`, `updatedAt`), and `sortOrder` (`asc` or `desc`). The default sort is `createdAt` descending. Several category ids use `categoryId=id1,id2` and match a supplier in any of those categories. Other filters combine with AND.

A normal category list returns `{ id, name, isActive }` for active categories. `counts=true` adds `vendorCount` for active categories, including a search. Administrators can pass `status` or `search` to include inactive categories, supplier counts, and timestamps. Non-administrators cannot request inactive categories or change categories. Renaming a category keeps its id, so supplier responses show the new name without rewriting supplier records. Deactivation hides a category from the add-supplier list and does not delete existing associations.

A supplier requires a company name and at least one active category. Mobile number, country, and the other business fields are optional so older spreadsheet rows can be entered without inventing missing values. Several phone numbers in one cell stay in that field, separated by commas, slashes, or the words `and` or `or`. Each number is checked. The original text is stored.

Search uses the same box for company name, contacts, phone numbers, email, location, category, products offered, and tax registration number. It does not search bank details or product links.

Create and update responses include `warnings.duplicates` when another supplier has the same company name, the same email, or any of the same mobile numbers. A blank mobile number or email does not match other blank values. The save still succeeds. There is no supplier or category delete endpoint.

Bank details are accepted only from an administrator and encrypted with AES-256-GCM. Active administrators and users reveal them from `GET /api/v1/vendors/:id/bank-details`. List and search responses omit them. A non-administrator who creates or edits a supplier receives `403`, and nothing in that request is saved.

## Documents

Catalogs and other supplier files are optional. The browser uploads each file directly to a private S3 bucket after the API issues a short-lived authorization. The API confirms the object before the document appears on the supplier. Every active user can list, preview, and download the same documents. Only an administrator can upload, confirm, or remove one. Files are not malware-scanned. See [docs/S3_SETUP.md](docs/S3_SETUP.md).

If `AWS_REGION` and `AWS_S3_BUCKET` are blank, supplier and category features keep working. Upload, preview, download, and removal return `503` with `Document storage is not configured.`

## Next phase

AWS credentials and a development bucket are still unset, so live document upload has not been verified. Malware scanning is not configured. Do not add public registration, supplier login, Excel import, or a public document URL.

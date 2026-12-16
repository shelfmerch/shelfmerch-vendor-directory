# ShelfMerch Vendor Directory

## Business objective

ShelfMerch is a corporate gifting and merchandise company working with vendors globally. The objective is to centralize all vendor information, contact details, MOQ, catalogs, and price lists in one place, eliminating dependency on Excel sheets and individual employees.

The application must be simple, secure, scalable, maintainable, and easy to use.

## Project scope

In scope:

- Internal ShelfMerch employee access only.
- Add, view, and edit vendors.
- Search and filter vendors.
- Upload, preview, and download vendor catalogs and documents.
- Manage product categories.
- Support international vendors.

Out of scope:

- Vendor login.
- Public registration.
- AI integration.
- Excel data import.
- Procurement, inventory, or payment management.
- Microservices, Redis, or other infrastructure that the application does not need.

## Technology stack

Frontend:

- React
- TypeScript
- Vite
- Tailwind CSS
- shadcn/ui
- React Router
- Lucide icons

Backend:

- Node.js
- Express.js
- TypeScript
- MongoDB with Mongoose
- Zod validation
- JWT authentication using secure HTTP-only cookies
- AWS S3 for private document storage

Use compatible, stable dependency versions. Never hardcode credentials.

## Architecture

Use a modular monolithic architecture with separate frontend and backend applications in a single repository.

```text
shelfmerch-vendor-directory/
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   ├── pages/
│   │   ├── hooks/
│   │   ├── services/
│   │   ├── types/
│   │   └── lib/
│   ├── .env.example
│   └── package.json
├── backend/
│   ├── src/
│   │   ├── config/
│   │   ├── middleware/
│   │   ├── modules/
│   │   │   ├── auth/
│   │   │   ├── vendors/
│   │   │   ├── categories/
│   │   │   ├── documents/
│   │   │   └── users/
│   │   ├── utils/
│   │   ├── app.ts
│   │   └── server.ts
│   ├── .env.example
│   └── package.json
├── docs/
│   └── PROJECT_SPEC.md
├── .gitignore
└── README.md
```

Do not modify any existing ShelfMerch application outside this repository. Do not deploy from the foundation phase.

## Database collections

- `vendors`
- `users`
- `categories`
- `documents`
- `sessions` — hashed refresh tokens, expiry, and revocation for employee sign-in
- `password_reset_tokens` — hashed single-use password reset tokens and their expiry
- `employee_invitations` — pending invitations with hashed tokens, role, inviter, expiry, acceptance, and revocation

## Vendor information

Employee-entered fields. Only company name and at least one product category are required. Older records that omit a new field stay valid.

1. Company Name
2. GST / Tax Registration Number
3. Contact Person / Owner
4. Mobile Number, including several international numbers in one value. Call and WhatsApp both use the first valid number.
5. Email Address
6. Country
7. State / Province
8. City
9. Address
10. Product Categories (multiple selections)
11. Products Offered
12. Product / Catalog Link
13. MOQ (Minimum Order Quantity, stored as a string)
14. Catalogs & Documents (multiple files)
15. Bank Details, administrator only and encrypted at rest
16. Vendor Status (Active / Inactive)

System-generated fields:

- Vendor ID
- Created By
- Updated By
- Created At
- Updated At

Product links must be HTTP or HTTPS. The application does not fetch those links. There are no subcategories. Bank details use `BANK_DETAILS_KEY`, a 32-byte base64 key that is not a JWT secret. Without that key, bank-detail writes are refused and nothing is stored in plaintext.

## UI and UX

- Premium minimalist SaaS interface.
- Black and off-white color palette.
- Primary: `#181818`
- Background: `#F5F5F5`
- Surface: `#FFFFFF`
- Borders: `#E9E9E9`
- Secondary text: `#737373`
- Inter typography.
- Rounded buttons and cards.
- Minimal shadows.
- No green branding.
- Responsive desktop and mobile layouts.
- Vendor card and table views.
- No unnecessary dashboard.
- Vendor Directory is the main landing page after login.

## Security

- Employee access only.
- Validate environment variables before the API serves traffic.
- Keep secrets out of source control. `.env.example` files contain placeholders only.
- Employee authentication uses JWT access tokens and rotating refresh sessions in HTTP-only cookies.
- State-changing requests require a double-submit CSRF token.
- Passwords are hashed with Argon2id. Refresh and reset tokens are stored only as SHA-256 hashes.
- The first administrator is created with `npm run create-admin --prefix backend`. There is no public registration.
- Later employees are invited by an administrator. They set their own password from a single-use link. Accounts are not created until that invitation is accepted, and invitees cannot sign in before then.
- Invitation and password-reset email uses this application's own Nodemailer transport and `APP_URL`. It does not depend on another ShelfMerch mailer.
- Vendor catalogs and documents are stored in a private AWS S3 bucket. The browser uploads directly with a short-lived authorization. Permanent public URLs are not used. Setup is in [S3_SETUP.md](S3_SETUP.md).
- Basic API security includes secure headers, a restricted browser origin, a JSON body size limit, and rate limiting.

## Delivery phases

Phase 1 — Project foundation:

- Initialize the frontend and backend applications.
- Configure TypeScript, ESLint, and Prettier.
- Configure Tailwind CSS and shadcn/ui.
- Establish the modular backend folder structure.
- Configure environment variable validation and `.env.example` files.
- Configure centralized error handling and basic security middleware.
- Implement `GET /api/v1/health`.
- Configure the frontend development proxy.
- Add development, build, lint, and type-check scripts.

Phase 1 does not include authentication, database models, vendor CRUD, S3 uploads, or full application screens.

Phase 2 — Database foundation:

- Connect to MongoDB with Mongoose.
- Define the vendor, user, category, and document collections, including indexes.
- Add an idempotent development category seed.
- Keep `GET /api/v1/health` as a liveness check and add `GET /api/v1/ready` for database readiness.

Phase 2 does not include authentication, vendor or category APIs, or S3 uploads.

Phase 3A — Employee authentication:

- Email and password login for active employees, with generic failures for unknown, wrong, or inactive credentials.
- HTTP-only access and refresh cookies, refresh rotation, logout, and `GET /api/v1/auth/me`.
- Role and permission checks for later vendor, document, category, and employee administration.
- A manual command for the first administrator. No public registration and no vendor login.
- Login page, authenticated shell, and a placeholder at `/vendors`.

Phase 3B — Employee management and invitation-based onboarding:

- Administrator-only employee list, invite, resend, revoke, edit, and activate or deactivate.
- A separate `employee_invitations` collection. Tokens are random, stored as hashes, and expire after 48 hours.
- Public invitation validation and password creation at `/accept-invitation`. Acceptance does not sign the employee in.
- Password reset email through the same mailer, with `/forgot-password` and `/reset-password`.
- The last active administrator cannot be removed, and an administrator cannot remove their own access.

Phase 3 does not include vendor CRUD, category management APIs, or S3 uploads. All employees see the same vendor data. `createdBy` and `updatedBy` record accountability and do not isolate records.

Phase 4 — Vendor management backend:

- Create, list, view, and edit shared vendor records for active administrators and employees.
- Administrator-only vendor activation and deactivation. No permanent deletion.
- Read-only active category list for vendor forms.
- Non-blocking duplicate warnings for company name, mobile number, and email.

The request and response contract is documented in [VENDOR_API.md](VENDOR_API.md).

Phase 5 — Category administration:

- Administrators create, rename, activate, and deactivate categories. Employees can read and search active categories, including each category's vendor count, and open those vendors in the directory.
- Names stay unique without regard to case. Existing category ids and vendor associations are preserved.
- An inactive category stays on vendors that already use it, and cannot be newly assigned until it is activated again.
- Administrator category lists can include vendor counts and timestamps. The default list used by the vendor form stays the short active list.

Phase 6 — Vendor search and filters:

- The existing vendor list accepts search, category, country, state, city, and status filters.
- Search is a case-insensitive partial match on company, contact person, mobile number, email, location, category name, products offered, and tax registration number. Bank details, product links, and stored unused WhatsApp numbers are excluded.
- `GET /api/v1/vendors/filter-options` returns the locations and categories present on current vendor records.
- Substring search may scan the vendor collection. Equality filters and the created-at sort use indexes. No external search service is used.

Phase 7 — Private catalogs and documents:

- Employees upload catalogs, price lists, brochures, images, and other allowed files from the vendor profile or while saving a vendor.
- Files go directly to a private S3 bucket. The API verifies the object before saving document metadata.
- Every active employee can list, preview, and download the same documents. Only an administrator can upload or remove a document.
- The contract is in [DOCUMENT_API.md](DOCUMENT_API.md).

Phase 8 — Spreadsheet field alignment:

- One vendor record can carry the company, contact, location, product, communication, and document fields used across the sourcing sheets.
- The same vendor can belong to several categories, including the additional flat categories T-Shirts, Mugs, Caps, Aprons, Employee Kits, Hoodies, and Backpacks. Adding them is a manual development seed, not an automatic migration.
- Bank details stay encrypted at rest. Active administrators and employees can reveal them. Only administrators can create, change, or clear them.

Phase 10 — Read-only employees:

- Employees can view the directory, vendor profiles, bank details, categories, and documents.
- Employees cannot create, edit, activate, deactivate, upload, or delete vendor, category, document, or employee records.
- Those writes return `403` from the API. The interface hides the matching controls and redirects employees away from management routes.

Later phases, not started:

- Malware scanning of uploaded files. Signature checks are in place, but no scanner is configured.
- AWS bucket setup and a live document upload check. The document feature is implemented and storage stays unavailable until credentials are added.

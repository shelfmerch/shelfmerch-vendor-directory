# Vendor API

Shared vendor records for every active ShelfMerch employee. `createdBy` and `updatedBy` record who last changed a vendor. They do not limit who can see or edit it.

Base path: `/api/v1`

All routes require an authenticated, active employee. State-changing requests also require the existing CSRF cookie and `X-CSRF-Token` header. Send cookies with `credentials: include`.

## Permissions

| Action | Admin | Employee |
| --- | --- | --- |
| Create a vendor | Yes | Yes |
| List vendors | Yes | Yes |
| View one vendor | Yes | Yes |
| Edit vendor details | Yes | Yes |
| Change vendor status | Yes | No |
| List active categories | Yes | Yes |

Missing authentication returns `401`. An employee calling the status endpoint returns `403`. An inactive account returns `401` even if an older access cookie is still present.

## Vendor fields

| Field | Create | Update | Notes |
| --- | --- | --- | --- |
| `companyName` | Required | Optional | Trimmed, 1–200 characters |
| `contactPerson` | Optional | Optional | Send `null` or `""` to clear |
| `mobileNumber` | Required | Optional | International phone string, 7–15 digits |
| `whatsappNumber` | Optional | Optional | Same phone rules. Send `null` or `""` to clear |
| `email` | Optional | Optional | Valid email, stored lowercase. Send `null` or `""` to clear |
| `country` | Required | Optional | Trimmed, 1–100 characters |
| `state` | Optional | Optional | Send `null` or `""` to clear |
| `city` | Optional | Optional | Send `null` or `""` to clear |
| `address` | Optional | Optional | Send `null` or `""` to clear |
| `categoryIds` | Required | Optional | At least one active category. Duplicates are removed |
| `moq` | Optional | Optional | Free text, up to 200 characters. Send `null` or `""` to clear |

Unknown fields are rejected. Clients cannot set `status`, `createdBy`, `updatedBy`, `createdAt`, or `updatedAt` on create or edit. New vendors are always `active`. Status changes use the status endpoint.

Phone numbers are stored as entered after trimming, including a leading `+` and common separators. They are not converted to numbers.

## Vendor object

```json
{
  "id": "674c1f0b9c0d4e0012ab34cd",
  "companyName": "Global Merchandise Pvt Ltd",
  "contactPerson": "Rahul Sharma",
  "mobileNumber": "+919876543210",
  "whatsappNumber": "+919876543210",
  "email": "sales@example.com",
  "country": "India",
  "state": "Telangana",
  "city": "Hyderabad",
  "address": "Madhapur, Hyderabad",
  "categories": [
    { "id": "674c1f0b9c0d4e0012ab3401", "name": "Apparel" }
  ],
  "moq": "50 pieces",
  "status": "active",
  "createdBy": { "id": "674c1f0b9c0d4e0012ab34aa", "name": "Asha Menon" },
  "updatedBy": { "id": "674c1f0b9c0d4e0012ab34aa", "name": "Asha Menon" },
  "createdAt": "2026-12-15T10:00:00.000Z",
  "updatedAt": "2026-12-15T10:00:00.000Z"
}
```

Omitted optional fields are returned as `null`. `createdBy` or `updatedBy` is `null` only when that employee record no longer exists. Responses never include password hashes, sessions, or tokens.

Assigned categories are returned even if a category is later deactivated. A deactivated category cannot be selected again.

## Create vendor

`POST /api/v1/vendors`

Returns `201`.

```json
{
  "companyName": "Global Merchandise Pvt Ltd",
  "contactPerson": "Rahul Sharma",
  "mobileNumber": "+919876543210",
  "whatsappNumber": "+919876543210",
  "email": "sales@example.com",
  "country": "India",
  "state": "Telangana",
  "city": "Hyderabad",
  "address": "Madhapur, Hyderabad",
  "categoryIds": ["674c1f0b9c0d4e0012ab3401"],
  "moq": "50 pieces"
}
```

```json
{
  "success": true,
  "message": "Vendor created",
  "data": {},
  "warnings": {
    "duplicates": []
  }
}
```

`data` is a vendor object. `warnings` is always present.

## List vendors

`GET /api/v1/vendors`

Returns every vendor in the application. Visibility is not filtered by the signed-in employee.

| Query | Default | Values |
| --- | --- | --- |
| `page` | `1` | Integer, minimum 1 |
| `limit` | `20` | Integer, 1–100 |
| `status` | all statuses | `active` or `inactive` |
| `sortBy` | `createdAt` | `companyName`, `country`, `createdAt`, `updatedAt` |
| `sortOrder` | `desc` | `asc` or `desc` |

Sorting adds the vendor id as a tiebreaker, in the same direction, so the order stays stable. The default is the most recently created vendor first.

```json
{
  "success": true,
  "data": [],
  "pagination": {
    "page": 1,
    "limit": 20,
    "total": 0,
    "totalPages": 0
  }
}
```

Search, category, country, and city filters are not part of this endpoint.

## Vendor details

`GET /api/v1/vendors/:id`

Returns `200` and `{ "success": true, "data": {} }` with the vendor object.

A malformed id returns `400`. An unknown id returns `404`. Any active employee can read a vendor created by someone else.

## Update vendor

`PATCH /api/v1/vendors/:id`

Send only the fields that should change. Other fields stay as they are. An empty body returns `400`.

Returns `200`:

```json
{
  "success": true,
  "message": "Vendor updated",
  "data": {},
  "warnings": {
    "duplicates": []
  }
}
```

`createdBy` and `createdAt` stay unchanged. `updatedBy` becomes the signed-in employee and `updatedAt` is refreshed. This endpoint cannot change `status`.

## Vendor status

`PATCH /api/v1/vendors/:id/status`

Administrators only.

```json
{ "status": "inactive" }
```

`status` must be `active` or `inactive`. Repeating the current status is successful and does not delete the vendor. Deactivation keeps the vendor, its categories, and any later document metadata.

Returns `200` and `{ "success": true, "message": "Vendor status updated", "data": {} }`.

There is no delete endpoint.

## Duplicate warnings

Create and update compare the saved vendor with other vendors. A warning is returned when another vendor has the same company name, the same mobile number, or the same email. Comparison ignores letter case, extra internal spaces in the company name, and non-digit characters in the mobile number.

Warnings do not block the save and records are not merged. The vendor being edited is never listed as its own match. At most 10 matches are returned.

```json
{
  "warnings": {
    "duplicates": [
      {
        "id": "674c1f0b9c0d4e0012ab34cd",
        "companyName": "Global Merchandise Pvt Ltd",
        "matchedOn": ["companyName", "email"]
      }
    ]
  }
}
```

`matchedOn` contains one or more of `companyName`, `mobileNumber`, and `email`. Company name, mobile number, and email are not unique in the database. Two real suppliers may share a phone number or an email address.

## Categories

`GET /api/v1/categories`

Returns active categories, sorted by name. Inactive categories are omitted. This is read-only. Creating or editing categories is not available yet.

```json
{
  "success": true,
  "data": [
    { "id": "674c1f0b9c0d4e0012ab3401", "name": "Apparel", "isActive": true }
  ]
}
```

## Errors

| Status | When |
| --- | --- |
| `400` | Invalid body, malformed vendor id, empty update, or a category that is missing or inactive |
| `401` | No active session |
| `403` | CSRF check failed, or an employee changed vendor status |
| `404` | Vendor id is valid but no vendor exists |
| `500` | Unexpected failure |

Validation errors use `{ "success": false, "message": "Validation failed", "details": [{ "path": "companyName", "message": "..." }] }`. Other errors use `{ "success": false, "message": "..." }`.

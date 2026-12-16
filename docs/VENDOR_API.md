# Vendor API

Shared vendor records for every active ShelfMerch employee. `createdBy` and `updatedBy` record who last changed a vendor. They do not limit who can see a vendor. Only an administrator can create or change one.

Base path: `/api/v1`

All routes require an authenticated, active employee. State-changing requests also require the existing CSRF cookie and `X-CSRF-Token` header. Send cookies with `credentials: include`.

## Permissions

| Action | Admin | Employee |
| --- | --- | --- |
| Create a vendor | Yes | No |
| List vendors | Yes | Yes |
| View one vendor | Yes | Yes |
| Reveal bank details | Yes | Yes |
| Edit vendor details | Yes | No |
| Change vendor status | Yes | No |
| List active categories | Yes | Yes |
| List inactive or all categories | Yes | No |
| Create, rename, or change category status | Yes | No |
| Search and filter vendors | Yes | Yes |
| Read vendor filter options | Yes | Yes |

Missing authentication returns `401`. An employee calling an administrator-only endpoint returns `403`. An inactive account returns `401` even if an older access cookie is still present.

## Vendor fields

| Field | Create | Update | Notes |
| --- | --- | --- | --- |
| `companyName` | Required | Optional | Trimmed, 1–200 characters |
| `taxRegistrationNumber` | Optional | Optional | 1–100 characters. Any country identifier that contains a letter or number. Send `null` or `""` to clear |
| `contactPerson` | Optional | Optional | Send `null` or `""` to clear |
| `mobileNumber` | Optional | Optional | One or more international numbers, up to 200 characters. Send `null` or `""` to clear |
| `email` | Optional | Optional | Valid email, stored lowercase. Send `null` or `""` to clear |
| `country` | Optional | Optional | Trimmed, up to 100 characters. Send `null` or `""` to clear |
| `state` | Optional | Optional | Send `null` or `""` to clear |
| `city` | Optional | Optional | Send `null` or `""` to clear |
| `address` | Optional | Optional | Send `null` or `""` to clear |
| `categoryIds` | Required | Optional | At least one category. Duplicates are removed. See category rules below |
| `productsOffered` | Optional | Optional | Free text, up to 2000 characters. Send `null` or `""` to clear |
| `productLink` | Optional | Optional | `http` or `https` URL, up to 2048 characters. Send `null` or `""` to clear |
| `moq` | Optional | Optional | Free text, up to 200 characters. Send `null` or `""` to clear |
| `bankDetails` | Admin only | Admin only | Up to 2000 characters. Requires `BANK_DETAILS_KEY`. Send `null` or `""` to clear |

A phone value may contain up to six numbers separated by a comma, semicolon, slash, ampersand, newline, or the words `and` or `or`. Each number may include a leading `+`, leading zeros, spaces, hyphens, and parentheses, and must contain 7–15 digits. The saved value is the trimmed original text. `0091-9876543210 / +44 20 7946 0958` is stored with both numbers. A value such as `call the office` is rejected rather than shortened.

Call and WhatsApp actions use the first valid number in `mobileNumber`. A leading `+` already includes the country code. A leading `00` is an international dialing prefix and is removed, leaving the country code that follows it. The application does not add a default country code.

`javascript:` and `data:` links are rejected. The API does not request the URL.

`bankDetails` is not a normal vendor field in responses. See bank details below.

Unknown fields are rejected. Clients cannot set `status`, `createdBy`, `updatedBy`, `createdAt`, or `updatedAt` on create or edit. New vendors are always `active`. Status changes use the status endpoint.

Older vendor records may still contain `alternateContactPerson`, `alternateMobileNumber`, and `whatsappNumber`. Those values stay stored and are not returned, searched, or accepted on create or update.

Phone numbers are stored as entered after trimming, including a leading `+` and common separators. They are not converted to numbers.

## Vendor object

```json
{
  "id": "674c1f0b9c0d4e0012ab34cd",
  "companyName": "Global Merchandise Pvt Ltd",
  "taxRegistrationNumber": null,
  "contactPerson": "Rahul Sharma",
  "mobileNumber": "+919876543210",
  "email": "sales@example.com",
  "country": "India",
  "state": "Telangana",
  "city": "Hyderabad",
  "address": "Madhapur, Hyderabad",
  "categories": [
    { "id": "674c1f0b9c0d4e0012ab3401", "name": "Apparel" }
  ],
  "productsOffered": null,
  "productLink": null,
  "moq": "50 pieces",
  "status": "active",
  "createdBy": { "id": "674c1f0b9c0d4e0012ab34aa", "name": "Asha Menon" },
  "updatedBy": { "id": "674c1f0b9c0d4e0012ab34aa", "name": "Asha Menon" },
  "createdAt": "2026-12-15T10:00:00.000Z",
  "updatedAt": "2026-12-15T10:00:00.000Z"
}
```

Omitted optional fields are returned as `null`. Older records that were saved before these fields existed also return `null` for the new values. `mobileNumber` and `country` may be `null`. `createdBy` or `updatedBy` is `null` only when that employee record no longer exists. Responses never include password hashes, sessions, tokens, or the stored bank-details ciphertext.

Assigned categories are returned with their current names, including after a rename or deactivation. Vendor documents are not rewritten when a category is renamed. Creating a vendor requires every selected category to be active. Editing a vendor may keep inactive categories that are already assigned. Adding an inactive category that is not already assigned returns `400`. Activating the category makes it selectable again.

## Create vendor

`POST /api/v1/vendors`

Administrators only. An employee receives `403`. Returns `201`.

```json
{
  "companyName": "Global Merchandise Pvt Ltd",
  "contactPerson": "Rahul Sharma",
  "mobileNumber": "+919876543210",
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
| `search` | none | Text, maximum 100 characters |
| `categoryId` | none | One id, or comma-separated ids |
| `country` | none | Exact country, maximum 100 characters |
| `state` | none | Exact state, maximum 100 characters |
| `city` | none | Exact city, maximum 100 characters |
| `sortBy` | `contactPersonFirst` | `contactPersonFirst`, `companyName`, `country`, `createdAt`, `updatedAt` |
| `sortOrder` | `desc` | `asc` or `desc` |

Sorting adds the vendor id as a tiebreaker, in the same direction, so the order stays stable. The default is the most recently created vendor first. MOQ is free text, so it cannot be sorted or filtered as a number.

Filters of different types combine with AND. Multiple category ids combine with OR: a vendor matches when it belongs to any selected category.

```text
GET /api/v1/vendors?categoryId=674c1f0b9c0d4e0012ab3401,674c1f0b9c0d4e0012ab3402&country=India&status=active&page=1&limit=20
GET /api/v1/vendors?search=global&country=India&city=Hyderabad
```

`search` is trimmed. A blank search is ignored. Matching is a case-insensitive partial match across company name, contact person, mobile number, email, country, state, city, category name, products offered, and tax registration number. Category-name search includes inactive categories, so an older association can still be found by its current name. A search with at least three digits also matches the mobile number when separators such as spaces, parentheses, or hyphens are present. Search does not read bank details, product links, document storage keys, or a stored unused WhatsApp number. Group name and group link are no longer accepted or returned. Values already stored under those names are left in MongoDB and are not shown.

`country`, `state`, and `city` are exact matches. Letter case and repeated internal spaces do not matter. They are not partial matches; use `search` for a partial location match.

An empty result is `200` with `"data": []` and `total: 0`. `total` and `totalPages` count the filtered set. Unknown query keys are ignored. A known key with an invalid value, including a non-string value, returns `400`.

Substring search cannot use a normal MongoDB index because the match can start anywhere in the field. As the vendor collection grows, those searches may read more of the collection. Filters on status, category, country, state, and city, and the default created-at sort, can use indexes. This application does not use Atlas Search or another search service.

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

## Filter options

`GET /api/v1/vendors/filter-options`

Returns the locations and categories currently stored on vendor records. Values are unique, blank values are omitted, and locations are sorted alphabetically. Categories are sorted by name.

```json
{
  "success": true,
  "data": {
    "countries": ["China", "India", "Vietnam"],
    "states": ["Maharashtra", "Telangana"],
    "cities": ["Hyderabad", "Mumbai", "Shenzhen"],
    "categories": [
      { "id": "674c1f0b9c0d4e0012ab3401", "name": "Electronics" }
    ]
  }
}
```

Optional query parameters narrow the lists:

| Query | Effect |
| --- | --- |
| `status` | Limits every list to vendors with that status |
| `categoryId` | Limits countries, states, and cities to vendors in any selected category. The category list itself stays complete for the other filters |
| `country` | Limits states, cities, and categories. The country list stays complete so another country can still be chosen |
| `state` | Limits cities and categories |

Inactive categories remain in `categories` when a matching vendor is still assigned to them. Locations are not hardcoded.

## Vendor details

`GET /api/v1/vendors/:id`

Returns `200` and `{ "success": true, "data": {} }` with the vendor object.

A malformed id returns `400`. An unknown id returns `404`. Any active employee can read a vendor created by someone else. The detail object includes `bankDetailsState` and omits the bank-detail plaintext.

### Reveal bank details

`GET /api/v1/vendors/:id/bank-details`

Active administrators and employees. Returns the decrypted `bankDetails` and `bankDetailsState`, with `Cache-Control: no-store`. A missing session or an inactive account returns `401`.

## Update vendor

`PATCH /api/v1/vendors/:id`

Administrators only. An employee receives `403` and no field is saved. Send only the fields that should change. Other fields stay as they are. An empty body returns `400`.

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

`createdBy` and `createdAt` stay unchanged. `updatedBy` becomes the signed-in administrator and `updatedAt` is refreshed. This endpoint cannot change `status`.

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

Create and update compare the saved vendor with other vendors. A warning is returned when another vendor has the same company name, the same email, or any one of the same mobile numbers. Comparison ignores letter case, extra internal spaces in the company name, and non-digit characters inside each phone number. A missing mobile number or email is not compared, so two vendors with those fields empty are not treated as duplicates of each other.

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

## Bank details

`bankDetails` may be sent by an administrator on create or update. The value is encrypted with AES-256-GCM before it is written to `bankDetailsCipher`. `GET /api/v1/vendors/:id` returns `bankDetailsState` and does not return the plaintext. An active administrator or employee retrieves the plaintext from `GET /api/v1/vendors/:id/bank-details`. That response sends `Cache-Control: no-store`:

```json
{
  "bankDetails": "HDFC, account ending 4422",
  "bankDetailsState": "available"
}
```

`bankDetailsState` is `empty` when nothing is stored, `available` when the value was decrypted, and `locked` when a value is stored but `BANK_DETAILS_KEY` is missing or cannot decrypt it. `locked` returns `bankDetails: null` and does not return the ciphertext.

List results, filter options, search, dashboard data drawn from the list, create responses, and update responses omit both `bankDetails` and `bankDetailsState`. Detail responses include `bankDetailsState` only. The reveal response never includes the ciphertext or `BANK_DETAILS_KEY`.

An employee `POST` or `PATCH` to a vendor returns `403`. That includes a request that sends `bankDetails`. No field in that request is saved. An administrator request that includes `bankDetails` while `BANK_DETAILS_KEY` is unset returns `503` with `Bank detail storage is not configured.` The key must decode to 32 bytes and must be different from `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET`. The API does not create this key. Unauthenticated and inactive callers receive `401`.

## Categories

Categories are a flat list. There are no subcategories. The seeded categories keep their existing ids. These endpoints do not reseed or delete them.

The development seed can add T-Shirts, Mugs, Caps, Aprons, Employee Kits, Hoodies, and Backpacks beside the original categories. Run `npm run seed:categories --prefix backend` against `shelfmerch_vendors_dev` when those names should exist. The command does not run by itself and does not rename Packaging or any other existing category.

### List categories

`GET /api/v1/categories`

The default response, used by the add-vendor form, returns active categories sorted by name:

```json
{
  "success": true,
  "data": [
    { "id": "674c1f0b9c0d4e0012ab3401", "name": "Apparel", "isActive": true }
  ]
}
```

Employees always receive this active list. `status=inactive` or `status=all` returns `403` for an employee.

`counts=true` adds `vendorCount` to each active category for either role. Employees can combine it with `search`. They still cannot request inactive categories, and this response does not include `createdAt` or `updatedAt`. The count is one aggregation over vendor assignments, including inactive vendors. A vendor in several categories is counted once in each of those categories. A category with no vendors has `vendorCount: 0`. The default list without `counts`, `status`, or `search` stays the short list used by the vendor form.

Administrators may pass:

| Query | Values |
| --- | --- |
| `status` | `active`, `inactive`, or `all`. Default is active |
| `search` | Partial category name, maximum 80 characters |

When an administrator sends `status` or `search`, each item also includes `vendorCount`, `createdAt`, and `updatedAt`. `vendorCount` counts every vendor assigned to that category, including inactive vendors. The count uses one aggregation, not one query per category.

```json
{
  "id": "674c1f0b9c0d4e0012ab3401",
  "name": "Apparel",
  "isActive": true,
  "vendorCount": 4,
  "createdAt": "2026-12-15T10:00:00.000Z",
  "updatedAt": "2026-12-15T10:00:00.000Z"
}
```

### Create category

`POST /api/v1/categories`

Administrators only. Returns `201`.

```json
{ "name": "Kitchenware" }
```

The name is trimmed, internal spaces are collapsed, and it must be 1–80 characters and contain a letter or number. `isActive` is `true`. Unknown fields are rejected. A name that matches an existing category without regard to case returns `409` with `"A category with that name already exists."`

```json
{
  "success": true,
  "message": "Category created",
  "data": {
    "id": "674c1f0b9c0d4e0012ab3499",
    "name": "Kitchenware",
    "isActive": true,
    "vendorCount": 0,
    "createdAt": "2026-12-15T10:00:00.000Z",
    "updatedAt": "2026-12-15T10:00:00.000Z"
  }
}
```

### Rename category

`PATCH /api/v1/categories/:id`

Administrators only.

```json
{ "name": "Kitchen & Home" }
```

The category id stays the same, and vendors that already use it keep that id. Their next response shows the new name. A duplicate name returns `409`. A malformed id returns `400`. An unknown id returns `404`.

### Category status

`PATCH /api/v1/categories/:id/status`

Administrators only. There is no category delete endpoint.

```json
{ "isActive": false }
```

Repeating the current value succeeds. An inactive category is left out of the normal category list, so it cannot be chosen for a new vendor. Vendors already assigned to it remain readable, and an edit that does not change categories keeps the assignment. Sending the same inactive id back while editing categories is allowed. Sending a different inactive id is rejected. Setting `isActive` to `true` makes the category available again.

## Errors

| Status | When |
| --- | --- |
| `400` | Invalid body or query, malformed id, empty vendor update, or a category that is missing, inactive for a new assignment, or an invalid name |
| `401` | No active session |
| `403` | CSRF check failed, or an employee called a write operation |
| `503` | Bank detail storage is not configured, or document storage is not configured |
| `404` | Vendor or category id is valid but no record exists |
| `409` | Category name already exists |
| `500` | Unexpected failure |

Validation errors use `{ "success": false, "message": "Validation failed", "details": [{ "path": "companyName", "message": "..." }] }`. Other errors use `{ "success": false, "message": "..." }`.

Vendor document upload, preview, download, and removal are a separate contract in [DOCUMENT_API.md](DOCUMENT_API.md). Those routes do not change vendor create or edit. A vendor can be saved with no documents.

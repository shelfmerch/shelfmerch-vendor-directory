# Document API

Private vendor catalogs and related files. The file bytes go from the browser to S3. MongoDB stores metadata only after the API verifies the object.

All routes require an active employee session and, for `POST` and `DELETE`, the CSRF header. Document visibility is shared. `uploadedBy` records who sent the file and does not hide it from other employees.

## Storage availability

When `AWS_REGION` or `AWS_S3_BUCKET` is missing, vendor and category routes keep working. Upload, preview, download, and removal return:

```json
{ "success": false, "message": "Document storage is not configured." }
```

The status is `503`. A storage failure after configuration returns `503` with `Document storage is unavailable.` The response does not include credentials or the S3 error text.

## List documents

`GET /api/v1/vendors/:id/documents`

Administrators and employees.

```json
{
  "success": true,
  "data": [
    {
      "id": "674c1f0b9c0d4e0012ab3499",
      "vendorId": "674c1f0b9c0d4e0012ab3401",
      "fileName": "Apparel Catalog.pdf",
      "documentType": "catalog",
      "mimeType": "application/pdf",
      "fileSize": 2457600,
      "uploadedBy": { "id": "674c1f0b9c0d4e0012ab3301", "name": "Ada Example" },
      "createdAt": "2026-12-15T10:00:00.000Z"
    }
  ]
}
```

The object key is not included. Only confirmed documents are returned. A missing vendor is `404`. A malformed id is `400`.

## Request an upload

`POST /api/v1/vendors/:id/documents/upload-url`

Administrators only. An employee receives `403`. Limited to 30 requests per administrator per 15 minutes.

```json
{
  "fileName": "Apparel Catalog.pdf",
  "mimeType": "application/pdf",
  "fileSize": 2457600,
  "documentType": "catalog"
}
```

`documentType` is `catalog`, `price_list`, `brochure`, `image`, or `other`.

Allowed files:

| Extension | MIME type |
| --- | --- |
| `pdf` | `application/pdf` |
| `xls` | `application/vnd.ms-excel` |
| `xlsx` | `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet` |
| `jpg`, `jpeg` | `image/jpeg` |
| `png` | `image/png` |
| `webp` | `image/webp` |

The file name must be a single safe name, at most 180 characters, with no path segments. Executable, script, HTML, SVG, archive, and macro-enabled Office names are rejected. `fileSize` must be a positive integer no larger than `S3_MAX_FILE_SIZE_MB` (default 50).

The response is `201`:

```json
{
  "success": true,
  "data": {
    "uploadId": "674c1f0b9c0d4e0012ab3501",
    "url": "https://bucket.s3.region.amazonaws.com/",
    "fields": { "key": "vendors/vendor-id/file-id.pdf", "Policy": "...", "Content-Type": "application/pdf" },
    "expiresAt": "2026-12-15T10:10:00.000Z"
  }
}
```

The browser posts `fields` and the file to `url` as multipart form data. The file part must be named `file`. The authorization expires in about 10 minutes. The presigned POST policy limits the content length and requires `x-amz-server-side-encryption` of `AES256`. The key is chosen by the server. A client-supplied key is ignored.

This response does not make the document visible.

## Confirm an upload

`POST /api/v1/vendors/:id/documents/confirm`

```json
{ "uploadId": "674c1f0b9c0d4e0012ab3501" }
```

Administrators only. An employee receives `403`. The caller must be the administrator who requested the authorization, and the vendor id must match. The wrong vendor receives `404`. An expired authorization receives `410`. A missing object receives `400`.

The API reads the object, checks the stored size and content type against the authorization, and checks the file signature:

- PDF begins with `%PDF-`.
- JPEG, PNG, and WebP use their standard signatures.
- XLS is an OLE compound file and is rejected when the bytes contain a VBA marker.
- XLSX is a zip that contains `xl/workbook.xml` and does not contain `vbaProject.bin`.

A mismatch deletes the object and rejects the authorization. A later confirm of that authorization returns `400`.

The first successful confirm returns `201` and the document record. Repeating it returns `200` and the same document. It does not create a second record.

## Preview

`GET /api/v1/documents/:id/preview`

Administrators and employees. PDF, JPEG, PNG, and WebP only. Excel returns `400` with `This file type cannot be previewed. Download it instead.`

```json
{
  "success": true,
  "data": {
    "url": "https://bucket.s3.region.amazonaws.com/...",
    "expiresAt": "2026-12-15T10:05:00.000Z",
    "fileName": "Apparel Catalog.pdf",
    "mimeType": "application/pdf"
  }
}
```

The URL lasts about 5 minutes and uses `Content-Disposition: inline`. Request a new URL when it expires. Logout does not cancel a URL that has already been issued.

## Download

`GET /api/v1/documents/:id/download`

Administrators and employees, for every supported type. The signed URL uses `Content-Disposition: attachment` and the original file name. It expires after about 5 minutes.

## Remove

`DELETE /api/v1/documents/:id`

Administrators only. Employees receive `403`.

The API deletes the S3 object first. If that fails, the MongoDB record stays so the request can be repeated. If the object is already gone, the record is still removed. A second delete of a missing document returns `404`. The vendor is not deleted.

## Pending uploads

Confirmed documents stay in the existing `documents` collection. A separate `document_uploads` collection stores the short-lived authorization: vendor, employee, declared file details, server key, expiry, and `pending`, `confirmed`, or `rejected`. Those rows are not returned by the list.

The next upload request tries to delete objects for expired pending authorizations and marks those rows rejected. If that cleanup cannot reach S3, the new authorization is still attempted. Rejected content is deleted immediately. There is no malware scan.

## Errors

| Status | When |
| --- | --- |
| `400` | Invalid file, malformed id, missing object, or rejected content |
| `401` | No active session, including an inactive employee |
| `403` | CSRF failure, or an employee uploading, confirming, or removing a document |
| `404` | Unknown vendor, upload, or document |
| `410` | The upload authorization expired |
| `429` | Too many upload authorizations |
| `503` | Storage is not configured or the storage request failed |

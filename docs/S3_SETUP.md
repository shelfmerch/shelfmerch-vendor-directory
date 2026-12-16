# Private document storage

The API does not create a bucket, a user, or a policy. Create them in AWS, then put the values in `backend/.env`. Leave the values blank to run the rest of the application without uploads.

## Environment

| Variable | Required for uploads | Purpose |
| --- | --- | --- |
| `AWS_REGION` | Yes | Bucket region, for example `ap-south-1` |
| `AWS_S3_BUCKET` | Yes | Private bucket name for this application only |
| `AWS_ACCESS_KEY_ID` | No, when the default credential chain can authenticate | Access key |
| `AWS_SECRET_ACCESS_KEY` | Required when an access key id is set | Secret key |
| `AWS_SESSION_TOKEN` | Only with temporary access keys | Session token |
| `S3_MAX_FILE_SIZE_MB` | No | Whole number from 1 to 50. Defaults to 50 |

The S3 client uses the AWS SDK default credential provider chain. That covers environment keys, shared config profiles, and an IAM role on the host. Do not put these values in the frontend. The API never returns the access key, secret, or session token.

Use a different bucket for development and production. Do not point this application at an existing ShelfMerch production bucket.

## Bucket

- Block all public access.
- Disable ACLs (`Bucket owner enforced`).
- Default encryption: SSE-S3 (`AES256`) or SSE-KMS. Upload authorizations also require the `x-amz-server-side-encryption: AES256` field.
- Require HTTPS. Deny `s3:*` when `aws:SecureTransport` is false.
- Do not add a public bucket policy or a public object URL.

Example bucket policy statements, with the bucket name replaced:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "DenyInsecureTransport",
      "Effect": "Deny",
      "Principal": "*",
      "Action": "s3:*",
      "Resource": [
        "arn:aws:s3:::shelfmerch-vendor-documents-dev",
        "arn:aws:s3:::shelfmerch-vendor-documents-dev/*"
      ],
      "Condition": { "Bool": { "aws:SecureTransport": "false" } }
    }
  ]
}
```

## IAM

The application identity needs access only under `vendors/`:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": ["s3:PutObject", "s3:GetObject", "s3:DeleteObject"],
      "Resource": "arn:aws:s3:::shelfmerch-vendor-documents-dev/vendors/*"
    }
  ]
}
```

`HeadObject` is authorized by `s3:GetObject`. Do not grant `s3:*` or access to other buckets.

## CORS

The browser posts the file to S3 and later loads a signed preview URL. Allow the frontend origin. Add the production origin beside the local one when you deploy. This repository does not deploy.

```json
[
  {
    "AllowedOrigins": ["http://localhost:5173"],
    "AllowedMethods": ["GET", "POST", "HEAD"],
    "AllowedHeaders": ["*"],
    "ExposeHeaders": ["ETag"],
    "MaxAgeSeconds": 3000
  }
]
```

## Object keys

The server generates `vendors/{vendorId}/{uniqueId}.{extension}`. The original file name is stored in MongoDB. Two files with the same name do not overwrite each other. Clients cannot choose the key.

## Cleanup

An upload authorization lasts about 10 minutes and is stored in `document_uploads`, not in the visible document list. The next upload request deletes objects for expired pending authorizations. A file that fails content checks is deleted immediately. An administrator removal deletes the object and then the MongoDB record. If the object delete fails, the record remains so removal can be retried.

Confirmed and unconfirmed objects share the `vendors/` prefix, so a bucket lifecycle rule cannot delete only abandoned uploads without also deleting catalogs. Do not add an expiry rule on that prefix. If cleanup could not reach S3, compare `documents.s3Key` and pending `document_uploads` with the bucket before deleting anything by hand.

## Malware scanning

The API checks the extension, declared MIME type, size, and file signature. It rejects executable names, SVG, archives that are not XLSX, and macro-bearing Excel files. No antivirus or malware-scanning service is configured. Do not describe uploaded files as scanned. Add a scanner outside this application if the business requires one, and keep files unavailable until that scan passes.

## Manual check

After the bucket and credentials are in `backend/.env` and the API has been restarted:

1. Sign in as an administrator and save a vendor, with or without a file.
2. Upload a PDF catalog, an XLSX price list, and a JPEG or PNG.
3. Confirm each file appears under Catalogs & Documents only after the upload finishes.
4. Preview the PDF and the image. Download the spreadsheet.
5. Sign in as an employee and open the same vendor. The files are listed and can be previewed or downloaded. Upload and Remove are not offered.
6. Sign back in as an administrator and remove one file. The vendor remains.

Automated tests use an in-memory fake and do not contact AWS. A successful test run is not a successful upload to a real bucket.

## Cost

You pay AWS for bucket storage, upload and download requests, and data transferred out of the region. Preview and download each create a short-lived request. There is no charge from this repository itself. Current AWS prices change and are not listed here. Check the S3 pricing page for the bucket's region before choosing a storage class. Standard storage is the expected starting point for files that employees open regularly.

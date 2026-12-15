import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  NoSuchKey,
  NotFound,
  S3Client,
} from '@aws-sdk/client-s3'
import { createPresignedPost } from '@aws-sdk/s3-presigned-post'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'
import { env } from '../../config/env.js'
import { AppError } from '../../utils/AppError.js'
import { redactSensitive } from '../../utils/redact.js'

export type StoredObject = {
  contentLength: number
  contentType?: string
  body: Buffer
}

export type UploadAuthorization = {
  url: string
  fields: Record<string, string>
}

export type ObjectStorage = {
  presignPost(input: {
    key: string
    contentType: string
    maxBytes: number
    expiresInSeconds: number
  }): Promise<UploadAuthorization>
  readObject(key: string, maxBytes: number): Promise<StoredObject | null>
  deleteObject(key: string): Promise<'deleted' | 'missing'>
  presignGet(input: {
    key: string
    expiresInSeconds: number
    responseContentType?: string
    responseContentDisposition: string
  }): Promise<string>
}

export const isDocumentStorageConfigured = (): boolean =>
  Boolean(env.AWS_REGION && env.AWS_S3_BUCKET)

const storageUnavailable = (error: unknown): AppError => {
  const detail = error instanceof Error ? error.message : 'storage error'
  console.error(redactSensitive(`Document storage error: ${detail}`))
  return new AppError('Document storage is unavailable.', 503)
}

const isMissingObject = (error: unknown): boolean =>
  error instanceof NoSuchKey ||
  error instanceof NotFound ||
  (typeof error === 'object' &&
    error !== null &&
    'name' in error &&
    (error.name === 'NoSuchKey' || error.name === 'NotFound'))

const readBody = async (body: unknown, maxBytes: number): Promise<Buffer> => {
  if (!body || typeof body !== 'object' || !(Symbol.asyncIterator in body)) {
    throw new AppError('Document storage is unavailable.', 503)
  }

  const chunks: Buffer[] = []
  let total = 0

  for await (const chunk of body as AsyncIterable<Uint8Array>) {
    total += chunk.byteLength

    if (total > maxBytes) {
      throw new AppError('The uploaded file exceeds the size limit.', 400)
    }

    chunks.push(Buffer.from(chunk))
  }

  return Buffer.concat(chunks)
}

export const createS3Storage = (): ObjectStorage => {
  const region = env.AWS_REGION
  const bucket = env.AWS_S3_BUCKET

  if (!region || !bucket) {
    throw new AppError('Document storage is not configured.', 503)
  }

  const client = new S3Client({ region })

  return {
    async presignPost(input) {
      try {
        const signed = await createPresignedPost(client, {
          Bucket: bucket,
          Key: input.key,
          Conditions: [
            ['content-length-range', 1, input.maxBytes],
            ['eq', '$Content-Type', input.contentType],
            ['eq', '$x-amz-server-side-encryption', 'AES256'],
          ],
          Fields: {
            'Content-Type': input.contentType,
            'x-amz-server-side-encryption': 'AES256',
          },
          Expires: input.expiresInSeconds,
        })

        return { url: signed.url, fields: signed.fields }
      } catch (error) {
        throw storageUnavailable(error)
      }
    },

    async readObject(key, maxBytes) {
      try {
        const head = await client.send(new HeadObjectCommand({ Bucket: bucket, Key: key }))
        const contentLength = head.ContentLength ?? 0

        if (contentLength > maxBytes) {
          throw new AppError('The uploaded file exceeds the size limit.', 400)
        }

        const object = await client.send(new GetObjectCommand({ Bucket: bucket, Key: key }))
        const body = await readBody(object.Body, maxBytes)

        return {
          contentLength: body.length,
          contentType: head.ContentType ?? object.ContentType,
          body,
        }
      } catch (error) {
        if (error instanceof AppError) {
          throw error
        }

        if (isMissingObject(error)) {
          return null
        }

        throw storageUnavailable(error)
      }
    },

    async deleteObject(key) {
      try {
        await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }))
        return 'deleted'
      } catch (error) {
        if (isMissingObject(error)) {
          return 'missing'
        }

        throw storageUnavailable(error)
      }
    },

    async presignGet(input) {
      try {
        return await getSignedUrl(
          client,
          new GetObjectCommand({
            Bucket: bucket,
            Key: input.key,
            ResponseContentDisposition: input.responseContentDisposition,
            ResponseContentType: input.responseContentType,
          }),
          { expiresIn: input.expiresInSeconds },
        )
      } catch (error) {
        throw storageUnavailable(error)
      }
    },
  }
}

let storageOverride: ObjectStorage | 'disabled' | null = null

export const useObjectStorage = (storage: ObjectStorage | 'disabled' | null): void => {
  storageOverride = storage
}

export const objectStorage = (): ObjectStorage => {
  if (storageOverride === 'disabled') {
    throw new AppError('Document storage is not configured.', 503)
  }

  if (storageOverride) {
    return storageOverride
  }

  if (!isDocumentStorageConfigured()) {
    throw new AppError('Document storage is not configured.', 503)
  }

  return createS3Storage()
}

export const contentDisposition = (kind: 'inline' | 'attachment', fileName: string): string => {
  const ascii = fileName.replace(/[^\x20-\x7E]/g, '_').replace(/["\\]/g, '')
  const encoded = encodeURIComponent(fileName).replace(/['()*]/g, (char) =>
    `%${char.charCodeAt(0).toString(16).toUpperCase()}`,
  )

  return `${kind}; filename="${ascii || 'document'}"; filename*=UTF-8''${encoded}`
}

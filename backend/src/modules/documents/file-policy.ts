import { documentTypes, type DocumentType } from './document.model.js'

const maxNameLength = 180

export const allowedDocuments = [
  { extensions: ['pdf'], mimeType: 'application/pdf' },
  { extensions: ['xls'], mimeType: 'application/vnd.ms-excel' },
  { extensions: ['xlsx'], mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' },
  { extensions: ['jpg', 'jpeg'], mimeType: 'image/jpeg' },
  { extensions: ['png'], mimeType: 'image/png' },
  { extensions: ['webp'], mimeType: 'image/webp' },
] as const

const previewMimes = new Set(['application/pdf', 'image/jpeg', 'image/png', 'image/webp'])

const blockedExtensions = new Set([
  'exe',
  'dll',
  'bat',
  'cmd',
  'com',
  'js',
  'mjs',
  'cjs',
  'html',
  'htm',
  'svg',
  'sh',
  'ps1',
  'jar',
  'zip',
  'rar',
  '7z',
  'xlsm',
  'xltm',
  'docm',
  'pptm',
])

export class FilePolicyError extends Error {
  readonly path: string

  constructor(path: string, message: string) {
    super(message)
    this.name = 'FilePolicyError'
    this.path = path
  }
}

const extensionOf = (fileName: string): string => {
  const dot = fileName.lastIndexOf('.')
  return dot <= 0 ? '' : fileName.slice(dot + 1).toLowerCase()
}

export const safeFileName = (value: string): string => {
  const trimmed = value.trim().replace(/\s+/g, ' ')

  const hasControlCharacter = [...trimmed].some((character) => character.charCodeAt(0) <= 31)

  if (!trimmed || trimmed.length > maxNameLength || hasControlCharacter) {
    throw new FilePolicyError('fileName', 'Enter a valid file name')
  }

  if (/[/\\]|\.\./.test(trimmed)) {
    throw new FilePolicyError('fileName', 'File name cannot include a path')
  }

  const parts = trimmed.split('.')
  const extensions = parts.slice(1).map((part) => part.toLowerCase())

  if (extensions.length === 0 || extensions.some((part) => blockedExtensions.has(part))) {
    throw new FilePolicyError('fileName', 'This file type is not supported')
  }

  return trimmed
}

export const matchDeclaredFile = (
  fileName: string,
  mimeType: string,
): { fileName: string; extension: string; mimeType: string } => {
  const safeName = safeFileName(fileName)
  const extension = extensionOf(safeName)
  const mime = mimeType.trim().toLowerCase()
  const match = allowedDocuments.find(
    (item) => (item.extensions as readonly string[]).includes(extension) && item.mimeType === mime,
  )

  if (!match) {
    throw new FilePolicyError('mimeType', 'This file type is not supported')
  }

  return { fileName: safeName, extension, mimeType: match.mimeType }
}

export const isPreviewable = (mimeType: string): boolean => previewMimes.has(mimeType)

const startsWith = (bytes: Buffer, signature: number[]): boolean =>
  signature.every((byte, index) => bytes[index] === byte)

const zipNames = (bytes: Buffer): string[] => {
  const names: string[] = []
  let offset = 0

  while (offset + 30 <= bytes.length) {
    const signature = bytes.readUInt32LE(offset)

    if (signature !== 0x04034b50) {
      break
    }

    const flags = bytes.readUInt16LE(offset + 6)
    const compressedSize = bytes.readUInt32LE(offset + 18)
    const nameLength = bytes.readUInt16LE(offset + 26)
    const extraLength = bytes.readUInt16LE(offset + 28)
    const nameStart = offset + 30
    const nameEnd = nameStart + nameLength

    if (nameEnd + extraLength > bytes.length) {
      throw new FilePolicyError('file', 'The file content does not match the declared type')
    }

    names.push(bytes.subarray(nameStart, nameEnd).toString('utf8'))
    offset = nameEnd + extraLength

    if ((flags & 0x08) === 0) {
      offset += compressedSize
    }
  }

  if (names.length === 0) {
    throw new FilePolicyError('file', 'The file content does not match the declared type')
  }

  return names
}

export const assertFileContent = (mimeType: string, bytes: Buffer): void => {
  const reject = () => {
    throw new FilePolicyError('file', 'The file content does not match the declared type')
  }

  if (bytes.length === 0) {
    reject()
  }

  if (mimeType === 'application/pdf' && !bytes.subarray(0, 5).toString('utf8').startsWith('%PDF-')) {
    reject()
  }

  if (mimeType === 'image/jpeg' && !startsWith(bytes, [0xff, 0xd8, 0xff])) {
    reject()
  }

  if (mimeType === 'image/png' && !startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    reject()
  }

  if (mimeType === 'image/webp') {
    const riff = bytes.subarray(0, 4).toString('utf8') === 'RIFF'
    const webp = bytes.subarray(8, 12).toString('utf8') === 'WEBP'
    if (!riff || !webp) reject()
  }

  if (mimeType === 'application/vnd.ms-excel') {
    if (!startsWith(bytes, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])) {
      reject()
    }

    if (bytes.toString('latin1').toLowerCase().includes('vba')) {
      reject()
    }
  }

  if (mimeType === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet') {
    if (!startsWith(bytes, [0x50, 0x4b, 0x03, 0x04])) {
      reject()
    }

    const names = zipNames(bytes).map((name) => name.replaceAll('\\', '/').toLowerCase())

    if (names.some((name) => name.endsWith('vbaproject.bin') || name.endsWith('.xlsm'))) {
      reject()
    }

    if (!names.some((name) => name === 'xl/workbook.xml' || name.endsWith('/workbook.xml'))) {
      reject()
    }
  }
}

export const isDocumentType = (value: string): value is DocumentType =>
  (documentTypes as readonly string[]).includes(value)

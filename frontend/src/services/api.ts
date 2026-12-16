import { notify, startRequest } from '@/lib/feedback'
import { env } from '@/lib/env'
import type { AuthSuccess } from '@/types/auth'
import type { HealthResponse } from '@/types/health'

export type ApiFieldError = {
  path: string
  message: string
}

export class ApiError extends Error {
  readonly status: number
  readonly details: ApiFieldError[]
  readonly redirecting: boolean

  constructor(
    status: number,
    message: string,
    details: ApiFieldError[] = [],
    redirecting = false,
  ) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.details = details
    this.redirecting = redirecting
  }
}

type JsonRecord = Record<string, unknown>

let csrfToken: string | null = null
let csrfRequest: Promise<string> | null = null
let refreshRequest: Promise<boolean> | null = null

const readJson = async (response: Response): Promise<JsonRecord | null> => {
  const text = await response.text()

  if (!text) {
    return null
  }

  try {
    const parsed: unknown = JSON.parse(text)

    if (parsed && typeof parsed === 'object') {
      return parsed as JsonRecord
    }

    return null
  } catch {
    return null
  }
}

const messageFrom = (body: JsonRecord | null, fallback: string): string => {
  const message = body?.message
  return typeof message === 'string' && message.length > 0 ? message : fallback
}

const detailsFrom = (body: JsonRecord | null): ApiFieldError[] => {
  const details = body?.details

  if (!Array.isArray(details)) {
    return []
  }

  return details.flatMap((item) => {
    if (!item || typeof item !== 'object') {
      return []
    }

    const record = item as JsonRecord
    const path = typeof record.path === 'string' ? record.path : ''
    const message = typeof record.message === 'string' ? record.message : ''
    return path && message ? [{ path, message }] : []
  })
}

export const clearClientAuthState = (): void => {
  csrfToken = null
  csrfRequest = null
}

const readBrowserCsrfToken = (): string | null => {
  if (typeof document === 'undefined') {
    return null
  }

  for (const part of document.cookie.split(';')) {
    const trimmed = part.trim()
    const separator = trimmed.indexOf('=')

    if (separator === -1 || trimmed.slice(0, separator) !== 'csrf_token') {
      continue
    }

    try {
      const value = decodeURIComponent(trimmed.slice(separator + 1))
      return value.length > 0 ? value : null
    } catch {
      return null
    }
  }

  return null
}

const endSignedInSession = (): void => {
  clearClientAuthState()

  if (typeof window === 'undefined' || window.location.pathname === '/login') {
    return
  }

  window.location.assign('/login?session=expired')
}

export async function ensureCsrfToken(): Promise<string> {
  const cookieToken = readBrowserCsrfToken()

  if (cookieToken) {
    csrfToken = cookieToken
    return cookieToken
  }

  if (csrfToken) {
    return csrfToken
  }

  if (!csrfRequest) {
    csrfRequest = fetch(`${env.apiBaseUrl}/auth/csrf`, {
      method: 'GET',
      credentials: 'include',
      headers: { Accept: 'application/json' },
    })
      .then(async (response) => {
        const body = await readJson(response)
        const data = body?.data
        const token =
          data && typeof data === 'object' && 'csrfToken' in data
            ? (data as { csrfToken?: unknown }).csrfToken
            : undefined

        if (!response.ok || typeof token !== 'string' || token.length === 0) {
          throw new ApiError(response.status, 'Could not start a secure session.')
        }

        csrfToken = token
        return token
      })
      .finally(() => {
        csrfRequest = null
      })
  }

  return csrfRequest
}

function refreshSession(): Promise<boolean> {
  if (!refreshRequest) {
    refreshRequest = (async () => {
      const token = await ensureCsrfToken()
      const response = await fetch(`${env.apiBaseUrl}/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          Accept: 'application/json',
          'X-CSRF-Token': token,
        },
      })
      await response.text().catch(() => undefined)

      return response.ok
    })().finally(() => {
      refreshRequest = null
    })
  }

  return refreshRequest
}

type RequestOptions = {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  body?: unknown
  signal?: AbortSignal
  retry?: boolean
}

const unsafeMethods = new Set(['POST', 'PUT', 'PATCH', 'DELETE'])

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const finish = startRequest()
  try {
    return await sendRequest<T>(path, options)
  } catch (error) {
    // Session probes and cancelled searches are not user-facing failures.
    if (!options.signal?.aborted && path !== '/auth/me' && path !== '/auth/email-status' &&
      !(error instanceof ApiError && error.redirecting)) {
      notify(error instanceof ApiError ? error.message : 'Unable to reach the server. Please try again.', 'error')
    }
    throw error
  } finally {
    finish()
  }
}

async function sendRequest<T>(path: string, options: RequestOptions): Promise<T> {
  const method = options.method ?? 'GET'
  const headers: Record<string, string> = { Accept: 'application/json' }

  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json'
  }

  if (unsafeMethods.has(method)) {
    headers['X-CSRF-Token'] = await ensureCsrfToken()
  }

  const response = await fetch(`${env.apiBaseUrl}${path}`, {
    method,
    credentials: 'include',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    signal: options.signal,
  })

  let redirecting = false

  if (
    response.status === 401 &&
    options.retry !== false &&
    path !== '/auth/refresh' &&
    path !== '/auth/login'
  ) {
    // The initial session probe also runs on public email links. ProtectedRoute
    // handles anonymous visitors once AuthProvider finishes that probe.
    const sessionProbe = path === '/auth/me'
    const refreshed = await refreshSession()

    if (refreshed) {
      try {
        return await sendRequest<T>(path, { ...options, retry: false })
      } catch (error) {
        if (!sessionProbe && error instanceof ApiError && error.status === 401) {
          endSignedInSession()
          throw new ApiError(error.status, error.message, error.details, true)
        }

        throw error
      }
    }

    if (!sessionProbe) {
      endSignedInSession()
      redirecting = true
    }
  }

  const body = await readJson(response)

  if (!response.ok) {
    throw new ApiError(
      response.status,
      messageFrom(body, 'Request failed'),
      detailsFrom(body),
      redirecting,
    )
  }

  return body as T
}

export function getHealth(signal?: AbortSignal): Promise<HealthResponse> {
  return apiRequest<HealthResponse>('/health', { signal, retry: false })
}

export function loginRequest(email: string, password: string): Promise<AuthSuccess> {
  return apiRequest<AuthSuccess>('/auth/login', {
    method: 'POST',
    body: { email, password },
    retry: false,
  })
}

export function currentEmployee(signal?: AbortSignal): Promise<AuthSuccess> {
  return apiRequest<AuthSuccess>('/auth/me', { signal, retry: true })
}

export async function logoutRequest(): Promise<void> {
  try {
    await apiRequest('/auth/logout', { method: 'POST', retry: false })
  } finally {
    clearClientAuthState()
  }
}

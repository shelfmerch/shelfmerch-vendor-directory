import { env } from '@/lib/env'
import type { AuthSuccess } from '@/types/auth'
import type { HealthResponse } from '@/types/health'

export class ApiError extends Error {
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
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

export const clearClientAuthState = (): void => {
  csrfToken = null
  csrfRequest = null
}

export async function ensureCsrfToken(): Promise<string> {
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

  if (
    response.status === 401 &&
    options.retry !== false &&
    path !== '/auth/refresh' &&
    path !== '/auth/login'
  ) {
    const refreshed = await refreshSession()

    if (refreshed) {
      return apiRequest<T>(path, { ...options, retry: false })
    }
  }

  const body = await readJson(response)

  if (!response.ok) {
    throw new ApiError(response.status, messageFrom(body, 'Request failed'))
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

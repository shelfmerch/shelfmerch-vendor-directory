const configuredBaseUrl = import.meta.env.VITE_API_BASE_URL?.trim()
const apiBaseUrl = configuredBaseUrl && configuredBaseUrl.length > 0 ? configuredBaseUrl : '/api/v1'

if (
  !apiBaseUrl.startsWith('/') &&
  !apiBaseUrl.startsWith('http://') &&
  !apiBaseUrl.startsWith('https://')
) {
  throw new Error('VITE_API_BASE_URL must be a relative path or an http(s) URL')
}

export const env = {
  apiBaseUrl: apiBaseUrl.replace(/\/$/, ''),
}

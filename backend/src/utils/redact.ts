export const redactSensitive = (value: string): string =>
  value
    .replace(/mongodb(?:\+srv)?:\/\/\S+/gi, '[redacted-uri]')
    .replace(/\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g, '[redacted-token]')
    .replace(
      /(password(?:hash)?|token|secret|authorization|cookie)\s*[:=]\s*\S+/gi,
      '$1=[redacted]',
    )
    .replace(/([?&]token=)[^&\s]+/gi, '$1[redacted]')

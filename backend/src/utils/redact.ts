export const redactSensitive = (value: string): string =>
  value
    .replace(/mongodb(?:\+srv)?:\/\/\S+/gi, '[redacted-uri]')
    .replace(/\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g, '[redacted-token]')
    .replace(
      /(password(?:hash)?|token|secret|authorization|cookie)\s*[:=]\s*\S+/gi,
      '$1=[redacted]',
    )
    .replace(/([?&]token=)[^&\s]+/gi, '$1[redacted]')
    .replace(/\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g, '[redacted-key]')
    .replace(/([?&]X-Amz-(?:Signature|Credential|Security-Token)=)[^&\s]+/gi, '$1[redacted]')
    .replace(
      /(AWS_(?:SECRET_ACCESS_KEY|ACCESS_KEY_ID|SESSION_TOKEN))\s*[:=]\s*\S+/gi,
      '$1=[redacted]',
    )
    .replace(/BANK_DETAILS_KEY\s*[:=]\s*\S+/gi, 'BANK_DETAILS_KEY=[redacted]')
    .replace(/("bankDetails"\s*:\s*")(?:\\.|[^"\\])*/gi, '$1[redacted]')
    .replace(/\bv1:[A-Za-z0-9+/]{8,}={0,2}:[A-Za-z0-9+/]{8,}={0,2}:[A-Za-z0-9+/]{8,}={0,2}/g, '[redacted-bank-details]')

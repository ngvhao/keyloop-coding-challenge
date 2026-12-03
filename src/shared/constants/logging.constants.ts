// Log paths masked as "[Redacted]": credentials and free-text fields that may hold personal data.
export const LOG_REDACT_PATHS = ['req.headers.authorization', 'req.body.notes'];

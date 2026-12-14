// Only diagnostic codes leave the failing module. Never log user data or tokens.
export function reportError(code, error) {
  const kind = error instanceof DOMException ? error.name : 'Error';
  console.warn('[Subio]', code, kind);
}
export function storageFailure(error) {
  if (error?.message === 'record-conflict') return 'conflict';
  if (error?.name === 'QuotaExceededError') return 'quota';
  return 'storage';
}

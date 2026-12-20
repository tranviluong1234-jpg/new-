export type ProviderFailureNoticeKind = 'api_key_expired' | 'ai_error';

/**
 * Classify only the local notification for one provider/API request.
 * Authentication failures point to key settings; quota and server failures
 * stay provider-scoped AI errors and never become app-wide Offline alerts.
 */
export function classifyProviderFailureNotice(
  httpStatus: number,
  quotaExhausted = false,
): ProviderFailureNoticeKind {
  if (httpStatus === 401 || httpStatus === 403) return 'api_key_expired';
  if (quotaExhausted || httpStatus === 429) return 'ai_error';
  return 'ai_error';
}

/** Preserve the final classified cause after all configured providers were tried. */
export function classifyAggregateProviderFailure(category?: string): ProviderFailureNoticeKind {
  return category === 'auth_invalid' || category === 'missing_key'
    ? 'api_key_expired'
    : 'ai_error';
}

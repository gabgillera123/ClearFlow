export interface AuthErrorResolution {
  /** True when the user intentionally cancelled or superseded the popup; no error banner needed. */
  silent: boolean;
  /** Clear, plain-language error message to show in the UI. */
  message: string;
  /** Optional follow-up guidance (e.g., popup settings or authorized domains). */
  hint?: string;
  /** Whether showing a direct "Try again" button makes sense. */
  retryable: boolean;
  /** Normalized Firebase Auth error code if available. */
  code: string;
}

const SILENT_AUTH_CODES = new Set([
  'auth/popup-closed-by-user',
  'auth/cancelled-popup-request',
  'auth/user-cancelled',
]);

export function extractFirebaseAuthCode(error: unknown): string {
  if (error && typeof error === 'object' && 'code' in error) {
    const rawCode = (error as { code?: unknown }).code;
    if (typeof rawCode === 'string' && rawCode.trim().length > 0) {
      return rawCode.trim();
    }
  }
  if (error instanceof Error && error.message) {
    const match = error.message.match(/\((auth\/[a-z0-9-]+)\)/i);
    if (match?.[1]) {
      return match[1].toLowerCase();
    }
  }
  return 'auth/unknown';
}

export function resolveGoogleAuthError(
  error: unknown,
  currentHostname?: string,
): AuthErrorResolution {
  const code = extractFirebaseAuthCode(error);

  if (SILENT_AUTH_CODES.has(code)) {
    return {
      silent: true,
      message: '',
      retryable: false,
      code,
    };
  }

  switch (code) {
    case 'auth/popup-blocked':
      return {
        silent: false,
        message: 'Your browser blocked the Google sign-in window.',
        hint: 'Allow popups for this site in your browser settings, then select Try again.',
        retryable: true,
        code,
      };
    case 'auth/unauthorized-domain': {
      const hostLabel = currentHostname ? `"${currentHostname}"` : 'this domain';
      return {
        silent: false,
        message: `Google sign-in is not authorized on ${hostLabel}.`,
        hint: 'Open the app from its hosted URL or add this domain under Firebase Authentication → Settings → Authorized domains.',
        retryable: false,
        code,
      };
    }
    case 'auth/operation-not-allowed':
      return {
        silent: false,
        message: 'Google sign-in is not currently enabled for this Firebase project.',
        hint: 'Enable the Google provider under Firebase Authentication → Sign-in method.',
        retryable: false,
        code,
      };
    case 'auth/network-request-failed':
      return {
        silent: false,
        message: 'Could not reach Google sign-in due to a network error.',
        hint: 'Check your internet connection and select Try again.',
        retryable: true,
        code,
      };
    case 'auth/account-exists-with-different-credential':
      return {
        silent: false,
        message: 'An account already exists with this email using a different sign-in method.',
        retryable: false,
        code,
      };
    case 'auth/user-disabled':
      return {
        silent: false,
        message: 'This Google account has been disabled for this application.',
        retryable: false,
        code,
      };
    case 'auth/web-storage-unsupported':
      return {
        silent: false,
        message: 'Browser storage is blocked in this window, preventing Google sign-in.',
        hint: 'Enable cookies/site data or open ClearFlow directly in a standard browser tab.',
        retryable: true,
        code,
      };
    case 'auth/internal-error':
      return {
        silent: false,
        message: 'Google sign-in could not complete in this browser window.',
        hint: 'If you are viewing inside an embedded preview, allow popups and third-party cookies or open the app in a new tab.',
        retryable: true,
        code,
      };
    default:
      return {
        silent: false,
        message:
          code !== 'auth/unknown'
            ? `Could not complete Google sign-in (${code}).`
            : 'Could not complete Google sign-in. Please try again.',
        retryable: true,
        code,
      };
  }
}

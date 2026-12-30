import type { AuthErrorCode } from '../types/auth';

export interface MappedAuthError {
  code: AuthErrorCode;
  message: string;
}

/**
 * Converts Firebase Authentication errors into clear, user-friendly messages.
 * Never exposes API keys, raw SDK error strings, project secrets, or stack traces.
 */
export function mapFirebaseAuthError(err: unknown): MappedAuthError {
  const rawCode =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code || '')
      : '';
  const rawMessage = err instanceof Error ? err.message : String(err || '');
  const upperMsg = rawMessage.toUpperCase();

  if (
    rawCode === 'auth/operation-not-allowed' ||
    upperMsg.includes('PASSWORD_LOGIN_DISABLED') ||
    upperMsg.includes('OPERATION_NOT_ALLOWED')
  ) {
    return {
      code: 'provider_disabled',
      message:
        'Email/Password sign-in is currently disabled in Firebase Console. Enable it under Authentication → Sign-in method, or use Google sign-in.',
    };
  }

  switch (rawCode) {
    case 'auth/invalid-email':
      return {
        code: 'invalid_email',
        message: 'Please enter a valid email address (for example, name@example.com).',
      };
    case 'auth/missing-email':
      return {
        code: 'invalid_email',
        message: 'Please enter your email address before continuing.',
      };
    case 'auth/missing-password':
      return {
        code: 'invalid_credentials',
        message: 'Please enter your password to sign in.',
      };
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return {
        code: 'invalid_credentials',
        message: 'Incorrect email address or password. Please check your credentials and try again.',
      };
    case 'auth/user-disabled':
      return {
        code: 'account_disabled',
        message:
          'This account has been disabled by an administrator. Contact your institution administrator to restore access.',
      };
    case 'auth/email-already-in-use':
      return {
        code: 'email_in_use',
        message:
          'An account with this email already exists. Try signing in or resetting your password.',
      };
    case 'auth/weak-password':
      return {
        code: 'weak_password',
        message: 'Password is too weak. Use at least 8 characters with a mix of letters and numbers.',
      };
    case 'auth/network-request-failed':
      return {
        code: 'network_error',
        message: 'Unable to reach the authentication service. Check your internet connection and try again.',
      };
    case 'auth/too-many-requests':
      return {
        code: 'too_many_requests',
        message:
          'Too many failed authentication attempts. Please wait a few minutes or reset your password before trying again.',
      };
    case 'auth/user-token-expired':
    case 'auth/id-token-expired':
    case 'auth/requires-recent-login':
      return {
        code: 'session_expired',
        message: 'Your session has expired. Please sign in again to continue.',
      };
    case 'auth/configuration-not-found':
    case 'auth/invalid-api-key':
    case 'auth/app-not-authorized':
    case 'auth/unauthorized-domain':
      return {
        code: 'config_error',
        message:
          'Authentication service configuration is incomplete for this domain. Contact your administrator to verify Firebase Authentication settings.',
      };
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return {
        code: 'unknown',
        message: 'Sign-in popup was closed before completing authentication.',
      };
    case 'auth/popup-blocked':
      return {
        code: 'unknown',
        message: 'Your browser blocked the sign-in popup. Allow popups for this site and try again.',
      };
    case 'auth/internal-error':
      return {
        code: 'unknown',
        message: 'An unexpected authentication error occurred. Please try again in a moment.',
      };
    default:
      if (upperMsg.includes('NETWORK')) {
        return {
          code: 'network_error',
          message: 'Network failure while contacting the authentication service. Please try again.',
        };
      }
      if (upperMsg.includes('CONFIGURATION_NOT_FOUND') || upperMsg.includes('UNAUTHORIZED_DOMAIN')) {
        return {
          code: 'config_error',
          message:
            'Authentication service configuration is incomplete for this domain. Contact your administrator to verify Firebase Authentication settings.',
        };
      }
      return {
        code: 'unknown',
        message: 'Unable to complete authentication right now. Please try again.',
      };
  }
}

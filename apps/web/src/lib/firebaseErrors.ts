const AUTH_MESSAGES: Record<string, string> = {
  "auth/email-already-in-use": "An account already uses this email. Sign in instead or reset your password.",
  "auth/invalid-email": "Enter a valid email address.",
  "auth/invalid-credential": "The email or password is incorrect. Check them and try again.",
  "auth/user-not-found": "We could not find an account with that email. Check the address or create an account.",
  "auth/wrong-password": "The password is incorrect. Try again or reset it.",
  "auth/weak-password": "Choose a stronger password that meets all the listed requirements: 8 characters, uppercase and lowercase letters, a number, and a special character.",
  "auth/missing-password": "Enter your password to continue.",
  "auth/too-many-requests": "Too many attempts were made. Wait a little while, then try again.",
  "auth/network-request-failed": "We could not reach Firebase. Check your internet connection and try again.",
  "auth/operation-not-allowed": "This sign-in method is not enabled for the Firebase project. Contact the site administrator.",
  "auth/invalid-phone-number": "Enter a valid phone number in international format, such as +14155552671.",
  "auth/missing-phone-number": "Enter the phone number you want to verify.",
  "auth/quota-exceeded": "Phone verification has reached its SMS limit. Try again later or contact the site administrator.",
  "auth/billing-not-enabled": "Phone verification isn't enabled for this Firebase billing plan. Contact the site administrator.",
  "auth/unauthorized-domain": "This website isn't authorized for phone verification. Contact the site administrator.",
  "auth/captcha-check-failed": "The security check did not pass. Refresh the page and try again.",
  "auth/invalid-app-credential": "Phone verification could not validate this browser. Refresh the page and try again.",
  "auth/credential-already-in-use": "That phone number is already linked to another account. Use a different number.",
  "auth/phone-number-already-exists": "That phone number is already linked to another account. Use a different number.",
  "auth/code-expired": "That verification code has expired. Request a new code.",
  "auth/invalid-verification-code": "That verification code is incorrect. Check it and try again.",
  "auth/session-expired": "This verification session has expired. Request a new code.",
  "auth/invalid-verification-id": "This verification session is no longer valid. Request a new code.",
  "auth/email-change-needs-verification": "Verify this email address using the link we sent before continuing.",
  "auth/requires-recent-login": "For your security, sign out and sign in again before trying this action.",
  "auth/user-disabled": "This account has been disabled. Contact the site administrator.",
  "auth/admin-restricted-operation": "This sign-in option is not enabled for this project. Contact the site administrator.",
  "auth/invalid-api-key": "The app's Firebase settings are invalid. Contact the site administrator.",
  "auth/internal-error": "Firebase could not complete that request. Wait a moment and try again.",
};

export function friendlyFirebaseError(error: unknown, fallback: string): string {
  if (error && typeof error === "object" && "code" in error && typeof error.code === "string") {
    return AUTH_MESSAGES[error.code] ?? fallback;
  }
  return fallback;
}

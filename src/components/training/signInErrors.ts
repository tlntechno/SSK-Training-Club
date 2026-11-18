/** Plain words for the error codes Auth.js puts on the sign-in page URL. */
export function describeSignInError(code: string | null | undefined) {
  if (!code) return undefined;
  if (code === "Verification") return "That sign-in link has expired or was already used. Ask for a new one.";
  if (code === "OAuthAccountNotLinked") return "That email already signs in another way. Use the same option as last time.";
  if (code === "AccessDenied") return "Sign-in was cancelled.";
  return "Sign-in did not work. Try again.";
}

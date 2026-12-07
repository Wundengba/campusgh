export function getGoogleOAuthRedirectUrl(location = globalThis.location) {
  if (!location?.origin) return "";
  return `${location.origin}${location.pathname || "/"}`;
}

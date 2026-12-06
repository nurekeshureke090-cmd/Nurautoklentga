/** Express is mounted at /backend in the Next bridge; other cookies stay untouched. */
export function backendCookiePath(cookie: string): string {
  return cookie.replace(/(;\s*Path=)\/auth(?=;|\/|$)/i, '$1/backend/auth');
}

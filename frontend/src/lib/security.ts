/**
 * Security utilities for the frontend
 * - Input sanitization (XSS prevention)
 * - CSRF token generation
 * - Token storage management
 * - Rate limiting client-side
 */

// ===== Input Sanitization =====
const ENTITY_MAP: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#x27;',
  '/': '&#x2F;',
};

const REGEX_SANITIZE = /[&<>"'/]/gi;

/**
 * Sanitize user input to prevent XSS attacks
 */
export function sanitizeInput(input: string): string {
  return input.replace(REGEX_SANITIZE, (char) => ENTITY_MAP[char] ?? char);
}

/**
 * Sanitize HTML content - strip all tags
 */
export function stripHtml(html: string): string {
  if (typeof document === 'undefined') {
    return html.replace(/<[^>]*>/g, '');
  }
  const doc = new DOMParser().parseFromString(html, 'text/html');
  return doc.body.textContent ?? '';
}

/**
 * Validate URL to prevent open redirect attacks
 */
export function isAllowedUrl(url: string): boolean {
  try {
    const parsed = new URL(url, window.location.origin);
    // Only allow same-origin or known external URLs
    const allowedHosts = ['localhost', '127.0.0.1', '162.35.181.170'];
    return (
      parsed.hostname === window.location.hostname ||
      allowedHosts.includes(parsed.hostname)
    );
  } catch {
    return false;
  }
}

// ===== Token Management =====
const ACCESS_TOKEN_KEY = 'nurauto_access_token';
const CSRF_TOKEN_KEY = 'nurauto_csrf_token';
const REMEMBER_KEY = 'nurauto_remember_me';
const AUTH_IDENTITY_KEY = 'nurauto_last_auth_kind';
/** A local UX hint only; server JWT verification still controls authorization. */
export function rememberAuthIdentity(token: string): void {
  try {
    const part = token.split('.')[1];
    if (!part) return;
    const payload = JSON.parse(atob(part.replace(/-/g, '+').replace(/_/g, '/')));
    if (typeof payload.googleId !== 'string' || !payload.googleId) return;
    localStorage.setItem(AUTH_IDENTITY_KEY, payload.googleId === 'guest-user' ? 'guest' : 'user');
  } catch { /* storage unavailable or not a JWT */ }
}
export function hadRealLogin(): boolean {
  try { return localStorage.getItem(AUTH_IDENTITY_KEY) === 'user'; } catch { return false; }
}
export function clearAuthIdentity(): void {
  try { localStorage.removeItem(AUTH_IDENTITY_KEY); } catch { /* unavailable */ }
}


/**
 * User permission — "Eslab qolish" (remember me).
 * When true, the access token is stored in localStorage and survives
 * browser restarts. When false, sessionStorage only (cleared on close).
 */
export function getRememberPreference(): boolean {
  try {
    return localStorage.getItem(REMEMBER_KEY) !== '0';
  } catch {
    return true; // default: remember
  }
}

export function setRememberPreference(remember: boolean): void {
  try {
    localStorage.setItem(REMEMBER_KEY, remember ? '1' : '0');
  } catch {
    // ignore
  }
}

/**
 * Store access token.
 * - remember=true  → localStorage (persists across browser restarts)
 * - remember=false → sessionStorage (cleared when browser closes)
 */
export function setAccessToken(token: string, remember?: boolean): void {
  rememberAuthIdentity(token);
  const persist = remember ?? getRememberPreference();
  try {
    if (persist) {
      localStorage.setItem(ACCESS_TOKEN_KEY, token);
      sessionStorage.removeItem(ACCESS_TOKEN_KEY);
    } else {
      sessionStorage.setItem(ACCESS_TOKEN_KEY, token);
      localStorage.removeItem(ACCESS_TOKEN_KEY);
    }
  } catch {
    // storage might be full or blocked
  }
}

export function getAccessToken(): string | null {
  try {
    return (
      localStorage.getItem(ACCESS_TOKEN_KEY) ??
      sessionStorage.getItem(ACCESS_TOKEN_KEY)
    );
  } catch {
    try {
      return sessionStorage.getItem(ACCESS_TOKEN_KEY);
    } catch {
      return null;
    }
  }
}

export function clearAccessToken(): void {
  try {
    localStorage.removeItem(ACCESS_TOKEN_KEY);
  } catch {
    // ignore
  }
  try {
    sessionStorage.removeItem(ACCESS_TOKEN_KEY);
  } catch {
    // ignore
  }
}

/**
 * Generate and store a CSRF token for the session
 */
export function generateCsrfToken(): string {
  const array = new Uint8Array(32);
  crypto.getRandomValues(array);
  const token = Array.from(array, (b) => b.toString(16).padStart(2, '0')).join('');
  try {
    sessionStorage.setItem(CSRF_TOKEN_KEY, token);
  } catch {
    // ignore
  }
  return token;
}

export function getCsrfToken(): string | null {
  try {
    return sessionStorage.getItem(CSRF_TOKEN_KEY);
  } catch {
    return null;
  }
}

// ===== Rate Limiting (client-side) =====
const rateLimitMap = new Map<string, number[]>();

/**
 * Simple client-side rate limiter
 * Returns true if the request is allowed
 */
export function checkRateLimit(key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  const timestamps = rateLimitMap.get(key) ?? [];
  
  // Remove old timestamps outside the window
  const validTimestamps = timestamps.filter((t) => now - t < windowMs);
  
  if (validTimestamps.length >= maxRequests) {
    return false;
  }
  
  validTimestamps.push(now);
  rateLimitMap.set(key, validTimestamps);
  return true;
}

// ===== Input Validation =====
/**
 * Validate that a string doesn't contain dangerous characters
 */
export function isSafeString(input: string, maxLength = 1000): boolean {
  if (input.length > maxLength) return false;
  // No null bytes
  if (input.includes('\0')) return false;
  return true;
}

/**
 * Validate email format
 */
export function isValidEmail(email: string): boolean {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email);
}

/**
 * Trim and normalize user input
 */
export function normalizeInput(input: string): string {
  return input.trim().replace(/\s+/g, ' ');
}

// ===== Content Security Policy =====
/**
 * Validate that a URL is safe for redirect (prevent open redirect)
 */
export function validateRedirectUrl(url: string): string {
  try {
    const parsed = new URL(url, window.location.origin);
    // Only allow same-origin redirects
    if (parsed.origin !== window.location.origin) {
      return '/dashboard';
    }
    return parsed.pathname + parsed.search;
  } catch {
    return '/dashboard';
  }
}

/**
 * Secure headers for fetch requests
 */
export function getSecureHeaders(): Record<string, string> {
  const token = getAccessToken();
  const csrfToken = getCsrfToken() ?? generateCsrfToken();
  
  const headers: Record<string, string> = {
    'X-CSRF-Token': csrfToken,
    'X-Requested-With': 'XMLHttpRequest',
    'X-Content-Type-Options': 'nosniff',
  };
  
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  
  return headers;
}

/**
 * Sanitize URL to prevent javascript: protocol injection
 */
export function sanitizeUrl(url: string): string {
  const trimmed = url.trim();
  if (/^(javascript|data|vbscript):/i.test(trimmed)) {
    return '#';
  }
  return trimmed;
}

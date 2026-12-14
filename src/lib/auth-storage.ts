import { AuthSession, AuthUser, isWebPortalRole } from '@/types/auth';

export const AUTH_TOKEN_KEY = 'pharmadcr_token';
export const AUTH_USER_KEY = 'pharmadcr_user';
export const AUTH_TOKEN_COOKIE = 'pharmadcr_token';
export const AUTH_ROLE_COOKIE = 'pharmadcr_role';

const COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 7; // 7 days

function setCookie(name: string, value: string, maxAgeSeconds: number): void {
  if (typeof document === 'undefined') return;
  const secure =
    typeof window !== 'undefined' && window.location.protocol === 'https:'
      ? '; Secure'
      : '';
  document.cookie = `${name}=${encodeURIComponent(value)}; Path=/; Max-Age=${maxAgeSeconds}; SameSite=Lax${secure}`;
}

function clearCookie(name: string): void {
  if (typeof document === 'undefined') return;
  document.cookie = `${name}=; Path=/; Max-Age=0; SameSite=Lax`;
}

export function getCookie(name: string): string | null {
  if (typeof document === 'undefined') return null;
  const prefix = `${name}=`;
  const parts = document.cookie.split(';');
  for (const part of parts) {
    const trimmed = part.trim();
    if (trimmed.startsWith(prefix)) {
      return decodeURIComponent(trimmed.slice(prefix.length));
    }
  }
  return null;
}

export function saveAuthSession(session: AuthSession): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(AUTH_TOKEN_KEY, session.token);
  window.localStorage.setItem(AUTH_USER_KEY, JSON.stringify(session.user));
  setCookie(AUTH_TOKEN_COOKIE, session.token, COOKIE_MAX_AGE_SECONDS);
  setCookie(AUTH_ROLE_COOKIE, session.user.role, COOKIE_MAX_AGE_SECONDS);
}

export function getStoredToken(): string | null {
  if (typeof window === 'undefined') return null;
  const localToken = window.localStorage.getItem(AUTH_TOKEN_KEY);
  if (localToken) return localToken;
  return getCookie(AUTH_TOKEN_COOKIE);
}

export function getStoredUser(): AuthUser | null {
  if (typeof window === 'undefined') return null;
  const raw = window.localStorage.getItem(AUTH_USER_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as AuthUser;
    if (!parsed || typeof parsed !== 'object' || !isWebPortalRole(parsed.role)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function getStoredSession(): AuthSession | null {
  const token = getStoredToken();
  const user = getStoredUser();
  if (!token || !user) return null;
  return { token, user };
}

export function clearAuthSession(): void {
  if (typeof window !== 'undefined') {
    window.localStorage.removeItem(AUTH_TOKEN_KEY);
    window.localStorage.removeItem(AUTH_USER_KEY);
  }
  clearCookie(AUTH_TOKEN_COOKIE);
  clearCookie(AUTH_ROLE_COOKIE);
}

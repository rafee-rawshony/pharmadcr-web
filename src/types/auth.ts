export type UserRole = 'ADMIN' | 'MANAGER' | 'MPO';

export type WebPortalRole = 'ADMIN' | 'MANAGER';

export interface AuthUser {
  mpo_id: number | string;
  full_name: string;
  username: string;
  role: UserRole;
  territory_name?: string | null;
  area_name?: string | null;
}

export interface LoginPayload {
  username: string;
  password: string;
  client_type: 'WEB';
}

export interface AuthSession {
  token: string;
  user: AuthUser;
}

export function isWebPortalRole(role: unknown): role is WebPortalRole {
  return role === 'ADMIN' || role === 'MANAGER';
}

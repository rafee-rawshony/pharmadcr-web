import {
  clearAuthSession,
  getStoredToken,
  saveAuthSession,
} from '@/lib/auth-storage';
import {
  AuthSession,
  AuthUser,
  isWebPortalRole,
  LoginPayload,
  UserRole,
} from '@/types/auth';
import {
  ActiveTourPlan,
  AssignTourPlanPayload,
  DashboardSummary,
  ManagerDashboardData,
  MasterDoctor,
  MpoChamberBreakdown,
  MpoChamberProgress,
  NotVisitedChamber,
  PendingDoctor,
  PendingDoctorRequest,
  VerifyDoctorPayload,
  VisitedChamber,
} from '@/types/dashboard';

// Read backend URL strictly from environment configuration
export const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_BASE_URL || ''
).replace(/\/+$/, '');

export const MPO_FORBIDDEN_MESSAGE =
  'Access denied. MPO accounts can only log in from the mobile app.';

export class ApiError extends Error {
  status: number;
  details?: unknown;

  constructor(message: string, status: number, details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.details = details;
  }
}

type RequestOptions = Omit<RequestInit, 'headers'> & {
  headers?: Record<string, string>;
  requiresAuth?: boolean;
  tokenOverride?: string;
};

// Resolve relative media paths against API_BASE_URL
export function resolveMediaUrl(url?: string | null): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  if (/^(https?:\/\/|data:|blob:)/i.test(trimmed)) {
    return trimmed;
  }
  if (!API_BASE_URL) return trimmed;
  return trimmed.startsWith('/')
    ? `${API_BASE_URL}${trimmed}`
    : `${API_BASE_URL}/${trimmed}`;
}

async function parseResponseBody(response: Response): Promise<unknown> {
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    try {
      return await response.json();
    } catch {
      return null;
    }
  }
  try {
    const text = await response.text();
    if (!text) return null;
    try {
      return JSON.parse(text);
    } catch {
      return text;
    }
  } catch {
    return null;
  }
}

function extractErrorMessage(payload: unknown, fallback: string): string {
  if (typeof payload === 'string' && payload.trim()) {
    return payload;
  }
  if (payload && typeof payload === 'object') {
    const record = payload as Record<string, unknown>;
    if (typeof record.message === 'string' && record.message.trim()) {
      return record.message;
    }
    if (typeof record.detail === 'string' && record.detail.trim()) {
      return record.detail;
    }
    if (typeof record.error === 'string' && record.error.trim()) {
      return record.error;
    }
  }
  return fallback;
}

// Core fetch wrapper attaching WEB client header and Bearer token
export async function apiRequest<T>(
  endpoint: string,
  options: RequestOptions = {},
): Promise<T> {
  const {
    requiresAuth = true,
    tokenOverride,
    headers: customHeaders = {},
    body,
    ...rest
  } = options;

  const headers: Record<string, string> = {
    'x-client-type': 'WEB',
    ...customHeaders,
  };

  if (body !== undefined && !(body instanceof FormData) && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }

  if (requiresAuth) {
    const token = tokenOverride ?? getStoredToken();
    if (!token) {
      throw new ApiError('Authentication required. Please log in.', 401);
    }
    headers.Authorization = `Bearer ${token}`;
  }

  if (!API_BASE_URL) {
    throw new ApiError(
      'API base URL is not configured. Set NEXT_PUBLIC_API_BASE_URL in .env.local or deployment environment variables.',
      500,
    );
  }

  const normalizedEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
  const url = `${API_BASE_URL}${normalizedEndpoint}`;

  let response: Response;
  try {
    response = await fetch(url, {
      ...rest,
      body,
      headers,
    });
  } catch (err) {
    throw new ApiError(
      'Unable to connect to PharmaDCR server. Please check your network and try again.',
      0,
      err,
    );
  }

  const payload = await parseResponseBody(response);

  if (!response.ok) {
    if (response.status === 401 && requiresAuth) {
      clearAuthSession();
      if (typeof window !== 'undefined' && window.location.pathname !== '/login') {
        window.location.assign('/login');
      }
    }

    const fallbackMsg =
      response.status === 403
        ? MPO_FORBIDDEN_MESSAGE
        : `Request failed with status ${response.status}`;

    throw new ApiError(
      extractErrorMessage(payload, fallbackMsg),
      response.status,
      payload,
    );
  }

  return payload as T;
}

function toNumber(value: unknown, fallback = 0): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

function toNullableNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function unwrapDataObject(payload: unknown): Record<string, unknown> {
  const root =
    payload && typeof payload === 'object'
      ? (payload as Record<string, unknown>)
      : {};
  return root.data && typeof root.data === 'object' && !Array.isArray(root.data)
    ? (root.data as Record<string, unknown>)
    : root;
}

function unwrapArray(payload: unknown, keys: string[]): unknown[] {
  if (Array.isArray(payload)) return payload;
  if (!payload || typeof payload !== 'object') return [];
  const root = payload as Record<string, unknown>;
  if (Array.isArray(root.data)) return root.data;
  const source = unwrapDataObject(payload);
  for (const key of keys) {
    if (Array.isArray(source[key])) {
      return source[key] as unknown[];
    }
  }
  return [];
}

function normalizeUser(raw: Record<string, unknown>): AuthUser {
  const roleRaw = String(raw.role ?? '').toUpperCase() as UserRole;
  return {
    mpo_id: (raw.mpo_id ?? raw.id ?? raw.user_id ?? '') as number | string,
    full_name: String(raw.full_name ?? raw.name ?? raw.username ?? 'Portal User'),
    username: String(raw.username ?? ''),
    role: roleRaw,
    territory_name:
      raw.territory_name !== undefined && raw.territory_name !== null
        ? String(raw.territory_name)
        : null,
    area_name:
      raw.area_name !== undefined && raw.area_name !== null
        ? String(raw.area_name)
        : null,
  };
}

function extractAuthSession(payload: unknown): AuthSession {
  if (!payload || typeof payload !== 'object') {
    throw new ApiError('Unexpected response format from authentication server.', 500);
  }

  const dataObj = unwrapDataObject(payload);
  const token = String(
    dataObj.token ?? dataObj.access_token ?? dataObj.jwt ?? '',
  );

  const userCandidate =
    dataObj.user && typeof dataObj.user === 'object'
      ? (dataObj.user as Record<string, unknown>)
      : dataObj;

  const user = normalizeUser(userCandidate);

  if (!token) {
    throw new ApiError('Authentication token missing in server response.', 500);
  }

  if (!isWebPortalRole(user.role)) {
    throw new ApiError(MPO_FORBIDDEN_MESSAGE, 403);
  }

  return { token, user };
}

// Normalize manager dashboard payload for both Overview and Phase 2 pages
function normalizeDashboard(payload: unknown): ManagerDashboardData {
  const source = unwrapDataObject(payload);

  const summarySource =
    source.summary && typeof source.summary === 'object'
      ? (source.summary as Record<string, unknown>)
      : source.stats && typeof source.stats === 'object'
        ? (source.stats as Record<string, unknown>)
        : source;

  const rawTeam = Array.isArray(source.team_activity)
    ? source.team_activity
    : Array.isArray(source.mpo_progress)
      ? source.mpo_progress
      : Array.isArray(source.team_mpo_progress)
        ? source.team_mpo_progress
        : Array.isArray(source.team_progress)
          ? source.team_progress
          : Array.isArray(source.mpos)
            ? source.mpos
            : [];

  const team_activity: MpoChamberProgress[] = rawTeam.map((item, idx) => {
    const row = (item && typeof item === 'object'
      ? item
      : {}) as Record<string, unknown>;
    const visited = toNumber(
      row.visited_chambers ?? row.visited ?? row.visited_count,
    );
    const assigned = toNumber(
      row.assigned_chambers ?? row.assigned ?? row.total_chambers ?? row.target_chambers,
    );
    const pending = toNumber(
      row.pending_chambers ?? row.not_visited_chambers,
      Math.max(0, assigned - visited),
    );
    const visitCount = toNumber(row.visit_count ?? row.calls ?? row.total_calls ?? row.visits);
    const rxCount = toNumber(
      row.prescription_count ?? row.prescriptions ?? row.total_prescriptions ?? row.rx_count,
    );

    return {
      mpo_id: toNumber(row.mpo_id ?? row.id, idx + 1),
      full_name: String(row.full_name ?? row.mpo_name ?? row.name ?? 'Unknown MPO'),
      username: row.username ? String(row.username) : undefined,
      territory_name: String(
        row.territory_name ?? row.territory ?? row.area_name ?? 'Unassigned',
      ),
      area_name: row.area_name ? String(row.area_name) : null,
      visited_chambers: visited,
      assigned_chambers: assigned,
      pending_chambers: pending,
      calls: visitCount,
      visit_count: visitCount,
      prescriptions: rxCount,
      prescription_count: rxCount,
    };
  });

  const rawTourPlans = Array.isArray(source.active_tour_plans)
    ? source.active_tour_plans
    : Array.isArray(source.tour_plans)
      ? source.tour_plans
      : [];

  const active_tour_plans: ActiveTourPlan[] = rawTourPlans.map((item, idx) => {
    const row = (item && typeof item === 'object'
      ? item
      : {}) as Record<string, unknown>;
    return {
      plan_id: toNumber(row.plan_id ?? row.id, idx + 1),
      doctor_id: toNumber(row.doctor_id),
      mpo_id: toNumber(row.mpo_id),
      mpo_name: String(row.mpo_name ?? row.full_name ?? 'Assigned MPO'),
      planned_date: row.planned_date ? String(row.planned_date) : null,
      status: String(row.status ?? 'PENDING').toUpperCase(),
    };
  });

  const rawPending = Array.isArray(source.pending_doctor_requests)
    ? source.pending_doctor_requests
    : Array.isArray(source.pending_doctors)
      ? source.pending_doctors
      : Array.isArray(source.recent_pending_doctors)
        ? source.recent_pending_doctors
        : Array.isArray(source.doctor_requests)
          ? source.doctor_requests
          : [];

  const pending_doctor_requests: PendingDoctorRequest[] = rawPending.map(
    (item, idx) => {
      const row = (item && typeof item === 'object'
        ? item
        : {}) as Record<string, unknown>;
      return {
        id: (row.id ?? row.doctor_id ?? row.request_id ?? idx + 1) as number | string,
        doctor_name: String(row.doctor_name ?? row.full_name ?? row.name ?? 'Doctor'),
        degree: row.degree ? String(row.degree) : null,
        specialty: row.specialty ? String(row.specialty) : null,
        chamber_name: row.chamber_name ? String(row.chamber_name) : null,
        territory_name: row.territory_name ? String(row.territory_name) : null,
        requested_by: row.requested_by_name
          ? String(row.requested_by_name)
          : row.requested_by
            ? String(row.requested_by)
            : row.mpo_name
              ? String(row.mpo_name)
              : null,
        created_at: row.created_at ? String(row.created_at) : null,
        status: String(row.status ?? 'PENDING').toUpperCase(),
      };
    },
  );

  const summary: DashboardSummary = {
    total_mpos: toNumber(
      summarySource.total_mpos ?? summarySource.mpo_count,
      team_activity.length,
    ),
    todays_visits: toNumber(
      summarySource.todays_visits ?? summarySource.today_visits ?? summarySource.visits_today,
    ),
    todays_prescriptions: toNumber(
      summarySource.todays_prescriptions ??
        summarySource.today_prescriptions ??
        summarySource.prescriptions_today,
    ),
    pending_doctor_approvals: toNumber(
      summarySource.pending_doctor_approvals ??
        summarySource.pending_approvals ??
        summarySource.pending_doctors_count,
      pending_doctor_requests.length,
    ),
    pending_tasks: toNumber(
      summarySource.pending_tasks ?? summarySource.open_tasks ?? summarySource.tasks_pending,
    ),
  };

  return {
    summary,
    mpo_progress: team_activity,
    team_activity,
    active_tour_plans,
    pending_doctor_requests,
  };
}

function normalizePendingDoctors(payload: unknown): PendingDoctor[] {
  const rows = unwrapArray(payload, ['doctors', 'pending_doctors', 'items']);
  return rows.map((item, idx) => {
    const row = (item && typeof item === 'object'
      ? item
      : {}) as Record<string, unknown>;
    const rawPhoto =
      row.nameplate_photo_url ??
      row.nameplate_url ??
      row.photo_url ??
      row.image_url ??
      row.nameplate_image;

    return {
      doctor_id: toNumber(row.doctor_id ?? row.id, idx + 1),
      doctor_name: String(row.doctor_name ?? row.full_name ?? row.name ?? 'Unnamed Doctor'),
      bmdc_reg_no: String(row.bmdc_reg_no ?? row.bmdc_no ?? row.bmdc ?? 'N/A'),
      degree: String(row.degree ?? row.qualification ?? 'N/A'),
      specialty: String(row.specialty ?? row.speciality ?? 'General'),
      category: String(row.category ?? row.tier ?? 'N/A'),
      chamber_name: row.chamber_name ? String(row.chamber_name) : null,
      chamber_address: String(
        row.chamber_address ?? row.address ?? row.location ?? 'Address not provided',
      ),
      latitude: toNullableNumber(row.latitude ?? row.lat),
      longitude: toNullableNumber(row.longitude ?? row.lng ?? row.lon),
      nameplate_photo_url: resolveMediaUrl(rawPhoto ? String(rawPhoto) : null),
      submitted_by_mpo: row.submitted_by_mpo
        ? String(row.submitted_by_mpo)
        : row.mpo_name
          ? String(row.mpo_name)
          : row.requested_by_name
            ? String(row.requested_by_name)
            : row.requested_by
              ? String(row.requested_by)
              : null,
      territory_name: row.territory_name
        ? String(row.territory_name)
        : row.territory
          ? String(row.territory)
          : null,
      created_at: row.created_at ? String(row.created_at) : null,
    };
  });
}

function normalizeMasterDoctors(payload: unknown): MasterDoctor[] {
  const rows = unwrapArray(payload, ['doctors', 'approved_doctors', 'items']);
  return rows.map((item, idx) => {
    const row = (item && typeof item === 'object'
      ? item
      : {}) as Record<string, unknown>;
    return {
      doctor_id: toNumber(row.doctor_id ?? row.id, idx + 1),
      doctor_name: String(row.doctor_name ?? row.full_name ?? row.name ?? 'Unnamed Doctor'),
      degree: row.degree ? String(row.degree) : null,
      specialty: row.specialty ? String(row.specialty) : null,
      category: row.category ? String(row.category) : null,
      chamber_name: row.chamber_name ? String(row.chamber_name) : null,
      chamber_address: String(row.chamber_address ?? row.address ?? 'Address not specified'),
      territory_name: row.territory_name ? String(row.territory_name) : null,
    };
  });
}

function normalizeMpoChambers(
  payload: unknown,
  mpoId: number,
): MpoChamberBreakdown {
  const source = unwrapDataObject(payload);
  const rawNotVisited = Array.isArray(source.not_visited_chambers)
    ? source.not_visited_chambers
    : Array.isArray(source.pending_chambers)
      ? source.pending_chambers
      : [];
  const rawVisited = Array.isArray(source.visited_chambers)
    ? source.visited_chambers
    : [];

  const not_visited_chambers: NotVisitedChamber[] = rawNotVisited.map((item, idx) => {
    const row = (item && typeof item === 'object'
      ? item
      : {}) as Record<string, unknown>;
    return {
      doctor_id: toNumber(row.doctor_id ?? row.id, idx + 1),
      doctor_name: String(row.doctor_name ?? row.full_name ?? row.name ?? 'Doctor'),
      degree: row.degree ? String(row.degree) : null,
      specialty: row.specialty ? String(row.specialty) : null,
      chamber_name: row.chamber_name ? String(row.chamber_name) : null,
      chamber_address: String(row.chamber_address ?? row.address ?? 'Address not provided'),
      planned_date: row.planned_date ? String(row.planned_date) : null,
      status: row.status ? String(row.status) : null,
    };
  });

  const visited_chambers: VisitedChamber[] = rawVisited.map((item, idx) => {
    const row = (item && typeof item === 'object'
      ? item
      : {}) as Record<string, unknown>;
    return {
      doctor_id: toNumber(row.doctor_id ?? row.id, idx + 1),
      doctor_name: String(row.doctor_name ?? row.full_name ?? row.name ?? 'Doctor'),
      chamber_name: row.chamber_name ? String(row.chamber_name) : null,
      chamber_address: row.chamber_address
        ? String(row.chamber_address)
        : row.address
          ? String(row.address)
          : null,
      visit_date: String(row.visit_date ?? row.visited_at ?? row.created_at ?? ''),
      shift: String(row.shift ?? row.visit_shift ?? 'MORNING').toUpperCase(),
      distance_meters: toNullableNumber(row.distance_meters ?? row.gps_distance),
      prescription_count: toNumber(row.prescription_count ?? row.prescriptions ?? row.rx_count),
      remarks: row.remarks ? String(row.remarks) : row.notes ? String(row.notes) : null,
    };
  });

  return {
    mpo_id: toNumber(source.mpo_id, mpoId),
    mpo_name: source.mpo_name
      ? String(source.mpo_name)
      : source.full_name
        ? String(source.full_name)
        : undefined,
    territory_name: source.territory_name ? String(source.territory_name) : undefined,
    visited_chambers,
    not_visited_chambers,
  };
}

export const authApi = {
  async login(username: string, password: string): Promise<AuthSession> {
    const body: LoginPayload = {
      username: username.trim(),
      password,
      client_type: 'WEB',
    };

    try {
      const response = await apiRequest<unknown>('/api/v1/auth/login', {
        method: 'POST',
        requiresAuth: false,
        body: JSON.stringify(body),
      });
      const session = extractAuthSession(response);
      saveAuthSession(session);
      return session;
    } catch (error) {
      if (error instanceof ApiError && error.status === 403) {
        clearAuthSession();
        throw new ApiError(MPO_FORBIDDEN_MESSAGE, 403, error.details);
      }
      throw error;
    }
  },
};

export const dashboardApi = {
  async getManagerDashboard(): Promise<ManagerDashboardData> {
    const response = await apiRequest<unknown>('/api/v1/manager/dashboard', {
      method: 'GET',
      requiresAuth: true,
      cache: 'no-store',
    });
    return normalizeDashboard(response);
  },

  async getMpoChambers(mpoId: number): Promise<MpoChamberBreakdown> {
    const response = await apiRequest<unknown>(
      `/api/v1/manager/mpo/${encodeURIComponent(String(mpoId))}/chambers`,
      {
        method: 'GET',
        requiresAuth: true,
        cache: 'no-store',
      },
    );
    return normalizeMpoChambers(response, mpoId);
  },
};

export const doctorsApi = {
  async getPendingDoctors(): Promise<PendingDoctor[]> {
    const response = await apiRequest<unknown>('/api/v1/doctors/pending', {
      method: 'GET',
      requiresAuth: true,
      cache: 'no-store',
    });
    return normalizePendingDoctors(response);
  },

  async verifyDoctor(payload: VerifyDoctorPayload): Promise<void> {
    await apiRequest<unknown>('/api/v1/doctors/verify', {
      method: 'POST',
      requiresAuth: true,
      body: JSON.stringify(payload),
    });
  },
};

export const tourPlansApi = {
  async getApprovedDoctors(): Promise<MasterDoctor[]> {
    const response = await apiRequest<unknown>('/api/v1/sync/master-data', {
      method: 'GET',
      requiresAuth: true,
      cache: 'no-store',
    });
    return normalizeMasterDoctors(response);
  },

  async assignTourPlan(payload: AssignTourPlanPayload): Promise<void> {
    await apiRequest<unknown>('/api/v1/manager/tour-plans', {
      method: 'POST',
      requiresAuth: true,
      body: JSON.stringify(payload),
    });
  },
};

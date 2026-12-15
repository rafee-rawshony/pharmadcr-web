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
  ActiveCallPlan,
  AssignCallPlanPayload,
  CallPlanPeriod,
  DashboardSummary,
  ManagerDashboardData,
  MasterDoctor,
  MpoChamberBreakdown,
  MpoChamberProgress,
  NotVisitedChamber,
  PendingDoctor,
  PendingDoctorRequest,
  PrescriptionMedicine,
  VerifyDoctorPayload,
  VisitedChamber,
  VisitedPrescription,
} from '@/types/dashboard';
import {
  ActivityLogEntry,
  ActivityLogsQuery,
  ActivityLogsResponse,
  AdminUser,
  AllocateStockPayload,
  CreateUserPayload,
  MpoGiftStock,
  MpoSampleStock,
  MpoStockSnapshot,
  PromotionalGift,
  PromotionalGiftPayload,
  SampleProduct,
  SampleProductPayload,
  Territory,
  TerritoryPayload,
  UpdateUserPayload,
  UsersQueryParams,
} from '@/types/admin';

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

function cleanString(value: unknown): string {
  if (value === null || value === undefined) return '';
  return String(value).trim();
}

function cleanNullableString(value: unknown): string | null {
  const str = cleanString(value);
  return str || null;
}

// Read object fields regardless of snake_case, UPPERCASE, or camelCase keys
function pickField(
  row: Record<string, unknown>,
  keys: string[],
): unknown {
  for (const key of keys) {
    if (key in row && row[key] !== undefined && row[key] !== null) {
      return row[key];
    }
  }
  const normalizedEntries = Object.entries(row);
  for (const key of keys) {
    const target = key.toLowerCase();
    for (const [entryKey, entryValue] of normalizedEntries) {
      if (
        entryKey.toLowerCase() === target &&
        entryValue !== undefined &&
        entryValue !== null
      ) {
        return entryValue;
      }
    }
  }
  return undefined;
}

function unwrapArray(payload: unknown, keys: string[]): unknown[] {
  if (Array.isArray(payload)) return payload;
  if (!payload || typeof payload !== 'object') return [];
  const root = payload as Record<string, unknown>;
  if (Array.isArray(root.data)) return root.data;
  const source = unwrapDataObject(payload);
  const found = pickField(source, keys);
  return Array.isArray(found) ? found : [];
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

  const rawTeam = unwrapArray(source, [
    'team_activity',
    'mpo_progress',
    'team_mpo_progress',
    'team_progress',
    'mpos',
  ]);

  const team_activity: MpoChamberProgress[] = rawTeam.map((item, idx) => {
    const row = (item && typeof item === 'object'
      ? item
      : {}) as Record<string, unknown>;
    const completed = toNumber(
      pickField(row, [
        'completed_calls',
        'visited_chambers',
        'visited',
        'visited_count',
      ]),
    );
    const assigned = toNumber(
      pickField(row, [
        'assigned_calls',
        'assigned_chambers',
        'assigned',
        'total_chambers',
        'target_chambers',
      ]),
    );
    const pending = toNumber(
      pickField(row, ['pending_chambers', 'pending_calls', 'not_visited_chambers']),
      Math.max(0, assigned - completed),
    );
    const visitCount = toNumber(
      pickField(row, [
        'visit_count',
        'doctor_calls',
        'calls',
        'total_calls',
        'visits',
      ]),
    );
    const rxCount = toNumber(
      pickField(row, [
        'prescription_count',
        'rx_count',
        'prescriptions',
        'total_prescriptions',
      ]),
    );

    return {
      mpo_id: toNumber(pickField(row, ['mpo_id', 'mpoId', 'id']), idx + 1),
      full_name:
        cleanString(pickField(row, ['full_name', 'fullName', 'mpo_name', 'name'])) ||
        'Unknown MPO',
      username: cleanNullableString(pickField(row, ['username', 'sap_employee_code'])) ?? undefined,
      territory_name:
        cleanString(pickField(row, ['territory_name', 'territoryName', 'territory', 'area_name'])) ||
        'Unassigned',
      area_name: cleanNullableString(pickField(row, ['area_name', 'areaName'])),
      completed_calls: completed,
      assigned_calls: assigned,
      visited_chambers: completed,
      assigned_chambers: assigned,
      pending_chambers: pending,
      calls: visitCount,
      visit_count: visitCount,
      prescriptions: rxCount,
      prescription_count: rxCount,
    };
  });

  // Read active_call_plans with fallback to active_tour_plans for backwards compatibility
  const rawCallPlans = unwrapArray(source, [
    'active_call_plans',
    'active_tour_plans',
    'call_plans',
    'tour_plans',
  ]);

  const active_call_plans: ActiveCallPlan[] = rawCallPlans.map((item, idx) => {
    const row = (item && typeof item === 'object'
      ? item
      : {}) as Record<string, unknown>;
    return {
      plan_id: toNumber(pickField(row, ['plan_id', 'planId', 'id']), idx + 1),
      doctor_id: toNumber(pickField(row, ['doctor_id', 'doctorId'])),
      mpo_id: toNumber(pickField(row, ['mpo_id', 'mpoId'])),
      mpo_name:
        cleanString(pickField(row, ['mpo_name', 'mpoName', 'full_name', 'fullName'])) ||
        'Assigned MPO',
      planned_date: cleanNullableString(pickField(row, ['planned_date', 'plannedDate'])),
      status: (cleanString(pickField(row, ['status'])) || 'PENDING').toUpperCase(),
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
      pickField(summarySource, ['total_mpos', 'mpo_count']),
      team_activity.length,
    ),
    todays_visits: toNumber(
      pickField(summarySource, [
        'todays_doctor_calls',
        'todays_visits',
        'today_visits',
        'visits_today',
      ]),
    ),
    todays_prescriptions: toNumber(
      pickField(summarySource, [
        'todays_rx_captures',
        'todays_prescriptions',
        'today_prescriptions',
        'prescriptions_today',
      ]),
    ),
    pending_doctor_approvals: toNumber(
      pickField(summarySource, [
        'pending_doctor_enlistments',
        'pending_doctor_approvals',
        'pending_approvals',
        'pending_doctors_count',
      ]),
      pending_doctor_requests.length,
    ),
    pending_tasks: toNumber(
      pickField(summarySource, [
        'pending_enlistment_tasks',
        'pending_tasks',
        'open_tasks',
        'tasks_pending',
      ]),
    ),
  };

  return {
    summary,
    mpo_progress: team_activity,
    team_activity,
    active_call_plans,
    active_tour_plans: active_call_plans,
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

// Normalize doctor records from Oracle UPPERCASE, camelCase, or snake_case payloads
function normalizeDoctor(
  raw: Record<string, unknown>,
  fallbackIndex: number,
): MasterDoctor {
  const title = cleanString(pickField(raw, ['title', 'TITLE']));
  const rawName = cleanString(
    pickField(raw, [
      'full_name',
      'FULL_NAME',
      'fullName',
      'doctor_name',
      'DOCTOR_NAME',
      'doctorName',
      'name',
      'NAME',
    ]),
  );

  // Prefix doctor title cleanly without duplicating if already included
  let displayName = rawName;
  if (title && rawName) {
    displayName = rawName.toLowerCase().startsWith(title.toLowerCase())
      ? rawName
      : `${title} ${rawName}`;
  } else if (title && !rawName) {
    displayName = title;
  }

  return {
    doctor_id: toNumber(
      pickField(raw, ['doctor_id', 'DOCTOR_ID', 'doctorId', 'id', 'ID']),
      fallbackIndex + 1,
    ),
    doctor_name: displayName || 'Unnamed Doctor',
    degree: cleanNullableString(pickField(raw, ['degree', 'DEGREE'])),
    specialty: cleanNullableString(
      pickField(raw, ['specialty', 'SPECIALTY', 'speciality', 'SPECIALITY']),
    ),
    category: cleanNullableString(pickField(raw, ['category', 'CATEGORY'])),
    chamber_name: cleanNullableString(
      pickField(raw, ['chamber_name', 'CHAMBER_NAME', 'chamberName']),
    ),
    chamber_address:
      cleanString(
        pickField(raw, [
          'chamber_address',
          'CHAMBER_ADDRESS',
          'chamberAddress',
          'address',
          'ADDRESS',
        ]),
      ) || 'Address not specified',
    territory_name: cleanNullableString(
      pickField(raw, [
        'territory_name',
        'TERRITORY_NAME',
        'territoryName',
        'territory',
        'TERRITORY',
      ]),
    ),
  };
}

function normalizeMasterDoctors(payload: unknown): MasterDoctor[] {
  const rows = unwrapArray(payload, ['doctors', 'approved_doctors', 'items']);
  return rows.map((item, idx) => {
    const row = (item && typeof item === 'object'
      ? item
      : {}) as Record<string, unknown>;
    return normalizeDoctor(row, idx);
  });
}

function normalizeMpoCallPlan(
  payload: unknown,
  mpoId: number,
  fallbackPeriod: CallPlanPeriod = 'all',
): MpoChamberBreakdown {
  const source = unwrapDataObject(payload);
  const rawNotVisited = unwrapArray(source, [
    'not_visited_chambers',
    'pending_chambers',
  ]);
  const rawVisited = unwrapArray(source, ['visited_chambers']);
  const mpoObj =
    source.mpo && typeof source.mpo === 'object'
      ? (source.mpo as Record<string, unknown>)
      : source;
  const summaryObj =
    source.summary && typeof source.summary === 'object'
      ? (source.summary as Record<string, unknown>)
      : null;

  const rawPeriod = cleanString(pickField(source, ['period']))?.toLowerCase();
  const period: CallPlanPeriod =
    rawPeriod === 'today' || rawPeriod === 'week' || rawPeriod === 'month' || rawPeriod === 'all'
      ? rawPeriod
      : fallbackPeriod;

  const not_visited_chambers: NotVisitedChamber[] = rawNotVisited.map((item, idx) => {
    const row = (item && typeof item === 'object'
      ? item
      : {}) as Record<string, unknown>;
    return {
      plan_id: toNullableNumber(pickField(row, ['plan_id'])),
      doctor_id: toNumber(pickField(row, ['doctor_id', 'id']), idx + 1),
      doctor_name:
        cleanString(pickField(row, ['doctor_name', 'full_name', 'name'])) || 'Doctor',
      degree: cleanNullableString(pickField(row, ['degree'])),
      specialty: cleanNullableString(pickField(row, ['specialty', 'speciality'])),
      chamber_name: cleanNullableString(pickField(row, ['chamber_name'])),
      chamber_address:
        cleanString(pickField(row, ['chamber_address', 'address'])) ||
        'Address not provided',
      planned_date: cleanNullableString(pickField(row, ['planned_date'])),
      status: cleanNullableString(pickField(row, ['status'])),
    };
  });

  const visited_chambers: VisitedChamber[] = rawVisited.map((item, idx) => {
    const row = (item && typeof item === 'object'
      ? item
      : {}) as Record<string, unknown>;
    const shiftValue = (
      cleanString(pickField(row, ['visit_shift', 'shift'])) || 'MORNING'
    ).toUpperCase();
    const rawPrescriptions = Array.isArray(row.prescriptions)
      ? row.prescriptions
      : [];
    const prescriptions: VisitedPrescription[] = rawPrescriptions.map(
      (rxItem, rxIdx) => {
        const rx = (rxItem && typeof rxItem === 'object'
          ? rxItem
          : {}) as Record<string, unknown>;
        const rawMeds = Array.isArray(rx.medicines) ? rx.medicines : [];
        const medicines: PrescriptionMedicine[] = rawMeds.map(
          (medItem, medIdx) => {
            const med = (medItem && typeof medItem === 'object'
              ? medItem
              : {}) as Record<string, unknown>;
            return {
              product_id: toNumber(pickField(med, ['product_id']), medIdx + 1),
              brand_name: cleanNullableString(pickField(med, ['brand_name'])),
              generic_name: cleanNullableString(pickField(med, ['generic_name'])),
              strength_dosage: cleanNullableString(
                pickField(med, ['strength_dosage']),
              ),
              quantity: toNullableNumber(pickField(med, ['quantity'])),
            };
          },
        );
        return {
          prescription_id:
            cleanString(pickField(rx, ['prescription_id'])) ||
            `rx-${idx + 1}-${rxIdx + 1}`,
          image_url: cleanNullableString(pickField(rx, ['image_url'])),
          pharmacy_name: cleanNullableString(pickField(rx, ['pharmacy_name'])),
          capture_time: cleanNullableString(pickField(rx, ['capture_time'])),
          medicines,
        };
      },
    );

    return {
      visit_id: cleanNullableString(pickField(row, ['visit_id'])),
      plan_id: toNullableNumber(pickField(row, ['plan_id'])),
      doctor_id: toNumber(pickField(row, ['doctor_id', 'id']), idx + 1),
      doctor_name:
        cleanString(pickField(row, ['doctor_name', 'full_name', 'name'])) || 'Doctor',
      chamber_name: cleanNullableString(pickField(row, ['chamber_name'])),
      chamber_address: cleanNullableString(
        pickField(row, ['chamber_address', 'address']),
      ),
      visit_date: cleanString(
        pickField(row, ['visit_date', 'visited_at', 'created_at']),
      ),
      shift: shiftValue,
      visit_shift: shiftValue,
      distance_meters: toNullableNumber(
        pickField(row, ['distance_meters', 'gps_distance']),
      ),
      prescription_count: toNumber(
        pickField(row, ['prescription_count', 'rx_count']),
        prescriptions.length,
      ),
      prescriptions,
      remarks: cleanNullableString(pickField(row, ['remarks', 'notes'])),
    };
  });

  return {
    mpo_id: toNumber(pickField(mpoObj, ['mpo_id']), mpoId),
    mpo_name:
      cleanNullableString(pickField(mpoObj, ['mpo_name', 'full_name'])) ?? undefined,
    territory_name:
      cleanNullableString(pickField(source, ['territory_name'])) ?? undefined,
    period,
    summary: summaryObj
      ? {
          total_assigned: toNumber(
            pickField(summaryObj, ['total_assigned']),
            visited_chambers.length + not_visited_chambers.length,
          ),
          visited_count: toNumber(
            pickField(summaryObj, ['visited_count']),
            visited_chambers.length,
          ),
          not_visited_count: toNumber(
            pickField(summaryObj, ['not_visited_count']),
            not_visited_chambers.length,
          ),
        }
      : {
          total_assigned: visited_chambers.length + not_visited_chambers.length,
          visited_count: visited_chambers.length,
          not_visited_count: not_visited_chambers.length,
        },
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

  async getMpoCallPlan(
    mpoId: number,
    period: CallPlanPeriod = 'all',
  ): Promise<MpoChamberBreakdown> {
    const response = await apiRequest<unknown>(
      `/api/v1/manager/mpo/${encodeURIComponent(String(mpoId))}/call-plan?period=${encodeURIComponent(period)}`,
      {
        method: 'GET',
        requiresAuth: true,
        cache: 'no-store',
      },
    );
    return normalizeMpoCallPlan(response, mpoId, period);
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

export const callPlansApi = {
  async getApprovedDoctors(): Promise<MasterDoctor[]> {
    const response = await apiRequest<unknown>('/api/v1/sync/master-data', {
      method: 'GET',
      requiresAuth: true,
      cache: 'no-store',
    });
    return normalizeMasterDoctors(response);
  },

  async assignCallPlan(payload: AssignCallPlanPayload): Promise<void> {
    await apiRequest<unknown>('/api/v1/manager/call-plans', {
      method: 'POST',
      requiresAuth: true,
      body: JSON.stringify(payload),
    });
  },
};

function toBoolean(value: unknown, fallback = true): boolean {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value !== 0;
  if (typeof value === 'string') {
    const normalized = value.trim().toUpperCase();
    if (normalized === 'Y' || normalized === 'TRUE' || normalized === '1') return true;
    if (normalized === 'N' || normalized === 'FALSE' || normalized === '0') return false;
  }
  return fallback;
}

function buildQueryString(params: Record<string, string | number | undefined | null>): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && String(value).trim() !== '') {
      query.set(key, String(value).trim());
    }
  }
  const str = query.toString();
  return str ? `?${str}` : '';
}

function normalizeTerritories(payload: unknown): Territory[] {
  const rows = unwrapArray(payload, ['territories', 'items']);
  return rows.map((item, idx) => {
    const row = (item && typeof item === 'object'
      ? item
      : {}) as Record<string, unknown>;
    return {
      territory_id: toNumber(row.territory_id ?? row.id, idx + 1),
      territory_name: String(row.territory_name ?? row.name ?? 'Unnamed Territory'),
      area_name: String(row.area_name ?? ''),
      region_name: String(row.region_name ?? ''),
      manager_id: toNullableNumber(row.manager_id),
      manager_name: row.manager_name ? String(row.manager_name) : null,
      manager_code: row.manager_code ? String(row.manager_code) : null,
      mpo_count: toNumber(row.mpo_count ?? row.total_mpos),
    };
  });
}

function normalizeAdminUsers(payload: unknown): AdminUser[] {
  const rows = unwrapArray(payload, ['users', 'items']);
  return rows.map((item, idx) => {
    const row = (item && typeof item === 'object'
      ? item
      : {}) as Record<string, unknown>;
    return {
      mpo_id: toNumber(row.mpo_id ?? row.id ?? row.user_id, idx + 1),
      sap_employee_code: String(row.sap_employee_code ?? row.username ?? row.employee_code ?? ''),
      full_name: String(row.full_name ?? row.name ?? 'Unknown User'),
      mobile: String(row.mobile ?? row.phone ?? ''),
      email: row.email ? String(row.email) : null,
      role: String(row.role ?? 'MPO').toUpperCase() as UserRole,
      is_active: toBoolean(row.is_active, true),
      manager_id: toNullableNumber(row.manager_id),
      manager_name: row.manager_name ? String(row.manager_name) : null,
      territory_id: toNullableNumber(row.territory_id),
      territory_name: row.territory_name ? String(row.territory_name) : null,
    };
  });
}

function normalizeProducts(payload: unknown): SampleProduct[] {
  const rows = unwrapArray(payload, ['products', 'items']);
  return rows.map((item, idx) => {
    const row = (item && typeof item === 'object'
      ? item
      : {}) as Record<string, unknown>;
    return {
      product_id: toNumber(row.product_id ?? row.id, idx + 1),
      sap_material_code: String(row.sap_material_code ?? row.material_code ?? ''),
      brand_name: String(row.brand_name ?? row.name ?? ''),
      generic_name: String(row.generic_name ?? ''),
      strength_dosage: String(row.strength_dosage ?? row.dosage ?? ''),
      therapeutic_class: String(row.therapeutic_class ?? ''),
      is_active: toBoolean(row.is_active, true),
    };
  });
}

function normalizeGifts(payload: unknown): PromotionalGift[] {
  const rows = unwrapArray(payload, ['promotional_items', 'gifts', 'items']);
  return rows.map((item, idx) => {
    const row = (item && typeof item === 'object'
      ? item
      : {}) as Record<string, unknown>;
    return {
      gift_id: toNumber(row.gift_id ?? row.item_id ?? row.id, idx + 1),
      gift_code: String(row.gift_code ?? row.code ?? ''),
      gift_name: String(row.gift_name ?? row.name ?? ''),
      category: String(row.category ?? ''),
      unit: String(row.unit ?? 'PCS'),
      is_active: toBoolean(row.is_active, true),
    };
  });
}

function normalizeMpoStocks(payload: unknown, mpoId: number): MpoStockSnapshot {
  const source = unwrapDataObject(payload);
  const rawSamples = Array.isArray(source.sample_stocks)
    ? source.sample_stocks
    : Array.isArray(source.mpo_sample_stocks)
      ? source.mpo_sample_stocks
      : [];
  const rawGifts = Array.isArray(source.gift_stocks)
    ? source.gift_stocks
    : Array.isArray(source.mpo_gift_stocks)
      ? source.mpo_gift_stocks
      : [];

  const sample_stocks: MpoSampleStock[] = rawSamples.map((item, idx) => {
    const row = (item && typeof item === 'object'
      ? item
      : {}) as Record<string, unknown>;
    return {
      product_id: toNumber(row.product_id ?? row.id, idx + 1),
      sap_material_code: row.sap_material_code ? String(row.sap_material_code) : null,
      brand_name: String(row.brand_name ?? row.product_name ?? 'Medicine'),
      strength_dosage: row.strength_dosage ? String(row.strength_dosage) : null,
      allocated_qty: toNumber(row.allocated_qty),
      available_qty: toNumber(row.available_qty),
    };
  });

  const gift_stocks: MpoGiftStock[] = rawGifts.map((item, idx) => {
    const row = (item && typeof item === 'object'
      ? item
      : {}) as Record<string, unknown>;
    return {
      gift_id: toNumber(row.gift_id ?? row.item_id ?? row.id, idx + 1),
      gift_code: row.gift_code ? String(row.gift_code) : null,
      gift_name: String(row.gift_name ?? row.item_name ?? 'Promotional Item'),
      unit: row.unit ? String(row.unit) : null,
      available_qty: toNumber(row.available_qty),
      updated_at: row.updated_at ? String(row.updated_at) : null,
    };
  });

  return {
    mpo_id: toNumber(source.mpo_id, mpoId),
    sample_stocks,
    gift_stocks,
  };
}

function normalizeLogsResponse(payload: unknown): ActivityLogsResponse {
  const source = unwrapDataObject(payload);
  const rawLogs = Array.isArray(source.logs)
    ? source.logs
    : Array.isArray(payload)
      ? payload
      : [];

  const logs: ActivityLogEntry[] = rawLogs.map((item, idx) => {
    const row = (item && typeof item === 'object'
      ? item
      : {}) as Record<string, unknown>;
    return {
      id: (row.log_id ?? row.id ?? idx + 1) as number | string,
      timestamp: String(row.created_at ?? row.timestamp ?? ''),
      source_platform: String(row.source_platform ?? row.platform ?? 'WEB').toUpperCase(),
      action_type: String(row.action_type ?? row.action ?? 'SYSTEM_EVENT').toUpperCase(),
      actor_name: String(row.actor_name ?? row.full_name ?? row.user_name ?? 'System'),
      actor_code: row.actor_code
        ? String(row.actor_code)
        : row.sap_employee_code
          ? String(row.sap_employee_code)
          : null,
      actor_role: row.actor_role
        ? String(row.actor_role).toUpperCase()
        : row.role
          ? String(row.role).toUpperCase()
          : null,
      territory_name: row.territory_name ? String(row.territory_name) : null,
      description: String(row.description ?? row.details ?? row.message ?? ''),
    };
  });

  const page = toNumber(source.page, 1);
  const limit = toNumber(source.limit, 20);
  const total = toNumber(source.total, logs.length);
  const total_pages = Math.max(
    1,
    toNumber(source.total_pages, Math.ceil(total / Math.max(1, limit))),
  );

  return {
    success: toBoolean(source.success, true),
    page,
    limit,
    total,
    total_pages,
    logs,
  };
}

export const territoriesApi = {
  async list(): Promise<Territory[]> {
    const response = await apiRequest<unknown>('/api/v1/admin/territories', {
      method: 'GET',
      requiresAuth: true,
      cache: 'no-store',
    });
    return normalizeTerritories(response);
  },

  async create(payload: TerritoryPayload): Promise<void> {
    await apiRequest<unknown>('/api/v1/admin/territories', {
      method: 'POST',
      requiresAuth: true,
      body: JSON.stringify(payload),
    });
  },

  async update(territoryId: number, payload: TerritoryPayload): Promise<void> {
    await apiRequest<unknown>(
      `/api/v1/admin/territories/${encodeURIComponent(String(territoryId))}`,
      {
        method: 'PUT',
        requiresAuth: true,
        body: JSON.stringify(payload),
      },
    );
  },
};

export const usersApi = {
  async list(params: UsersQueryParams = {}): Promise<AdminUser[]> {
    const qs = buildQueryString({
      role: params.role && params.role !== 'ALL' ? params.role : undefined,
      territory_id:
        params.territory_id && params.territory_id !== 'ALL'
          ? params.territory_id
          : undefined,
      search: params.search,
    });
    const response = await apiRequest<unknown>(`/api/v1/admin/users${qs}`, {
      method: 'GET',
      requiresAuth: true,
      cache: 'no-store',
    });
    return normalizeAdminUsers(response);
  },

  async create(payload: CreateUserPayload): Promise<void> {
    await apiRequest<unknown>('/api/v1/admin/users', {
      method: 'POST',
      requiresAuth: true,
      body: JSON.stringify(payload),
    });
  },

  async update(mpoId: number, payload: UpdateUserPayload): Promise<void> {
    await apiRequest<unknown>(
      `/api/v1/admin/users/${encodeURIComponent(String(mpoId))}`,
      {
        method: 'PATCH',
        requiresAuth: true,
        body: JSON.stringify(payload),
      },
    );
  },
};

export const inventoryApi = {
  async listProducts(): Promise<SampleProduct[]> {
    const response = await apiRequest<unknown>('/api/v1/admin/products', {
      method: 'GET',
      requiresAuth: true,
      cache: 'no-store',
    });
    return normalizeProducts(response);
  },

  async createProduct(payload: SampleProductPayload): Promise<void> {
    await apiRequest<unknown>('/api/v1/admin/products', {
      method: 'POST',
      requiresAuth: true,
      body: JSON.stringify(payload),
    });
  },

  async updateProduct(productId: number, payload: SampleProductPayload): Promise<void> {
    await apiRequest<unknown>(
      `/api/v1/admin/products/${encodeURIComponent(String(productId))}`,
      {
        method: 'PUT',
        requiresAuth: true,
        body: JSON.stringify(payload),
      },
    );
  },

  async listGifts(): Promise<PromotionalGift[]> {
    const response = await apiRequest<unknown>('/api/v1/admin/gifts', {
      method: 'GET',
      requiresAuth: true,
      cache: 'no-store',
    });
    return normalizeGifts(response);
  },

  async createGift(payload: PromotionalGiftPayload): Promise<void> {
    await apiRequest<unknown>('/api/v1/admin/gifts', {
      method: 'POST',
      requiresAuth: true,
      body: JSON.stringify(payload),
    });
  },

  async updateGift(giftId: number, payload: PromotionalGiftPayload): Promise<void> {
    await apiRequest<unknown>(
      `/api/v1/admin/gifts/${encodeURIComponent(String(giftId))}`,
      {
        method: 'PUT',
        requiresAuth: true,
        body: JSON.stringify(payload),
      },
    );
  },

  async getMpoStocks(mpoId: number): Promise<MpoStockSnapshot> {
    const response = await apiRequest<unknown>(
      `/api/v1/admin/stocks/${encodeURIComponent(String(mpoId))}`,
      {
        method: 'GET',
        requiresAuth: true,
        cache: 'no-store',
      },
    );
    return normalizeMpoStocks(response, mpoId);
  },

  async allocateStock(payload: AllocateStockPayload): Promise<void> {
    await apiRequest<unknown>('/api/v1/admin/allocate-stock', {
      method: 'POST',
      requiresAuth: true,
      body: JSON.stringify(payload),
    });
  },
};

export const logsApi = {
  async list(params: ActivityLogsQuery = {}): Promise<ActivityLogsResponse> {
    const qs = buildQueryString({
      source_platform:
        params.source_platform && params.source_platform !== 'ALL'
          ? params.source_platform
          : undefined,
      action_type:
        params.action_type && params.action_type !== 'ALL'
          ? params.action_type
          : undefined,
      mpo_id: params.mpo_id,
      territory_id: params.territory_id,
      search: params.search,
      page: params.page ?? 1,
      limit: params.limit ?? 20,
    });
    const response = await apiRequest<unknown>(`/api/v1/logs${qs}`, {
      method: 'GET',
      requiresAuth: true,
      cache: 'no-store',
    });
    return normalizeLogsResponse(response);
  },
};

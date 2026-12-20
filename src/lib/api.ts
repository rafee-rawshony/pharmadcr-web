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
  ApprovalCounts,
  ApprovalHistoryItem,
  ApprovalsHistoryResponse,
  ApprovalsQueryParams,
  BrandCallDetailItem,
  BrandCallDetailsResponse,
  BrandCallSummaryItem,
  BrandCallSummaryResponse,
  CallPrescriptionEntry,
  DashboardSummary,
  ManagerDashboardData,
  MpoCallDetailItem,
  MpoCallDetailsResponse,
  MpoCallEntry,
  MpoCallsQueryParams,
  MpoCallSummaryItem,
  MpoCallSummaryResponse,
  PendingApprovalItem,
  PendingDoctor,
  PendingDoctorRequest,
  PromotionalCallItem,
  QualifiedFilter,
  ReportFilterMpoOption,
  ReportFilterProductOption,
  RxCallReportItem,
  RxCallsQueryParams,
  RxCallsReportResponse,
  TargetBrandItem,
  VerifyDoctorPayload,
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

// Normalize manager dashboard payload for simplified Overview metrics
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
    'mpos',
  ]);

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
        request_type: 'DOCTOR',
        doctor_name: String(row.doctor_name ?? row.full_name ?? row.name ?? 'Doctor'),
        degree: row.degree ? String(row.degree) : null,
        specialty: row.specialty ? String(row.specialty) : null,
        chamber_name: row.chamber_name ? String(row.chamber_name) : null,
        territory_name: row.territory_name ? String(row.territory_name) : null,
        requested_by: row.submitted_by_name
          ? String(row.submitted_by_name)
          : row.requested_by_name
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
      rawTeam.length,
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
        'pending_doctors',
        'pending_doctors_count',
      ]),
      pending_doctor_requests.length,
    ),
    pending_chamber_approvals: toNumber(
      pickField(summarySource, ['pending_chambers', 'pending_chamber_approvals']),
    ),
  };

  return {
    summary,
    pending_doctor_requests,
  };
}

function parseTargetBrandsList(raw: unknown): TargetBrandItem[] {
  if (!Array.isArray(raw)) return [];
  const list: TargetBrandItem[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const product_id = toNullableNumber(pickField(obj, ['product_id', 'id']));
    const brand_name = cleanNullableString(pickField(obj, ['brand_name', 'name']));
    if (!product_id && !brand_name) continue;
    list.push({ product_id, brand_name });
  }
  return list;
}

function parseSpecializeDegreesList(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw.map((v) => String(v || '').trim()).filter(Boolean);
  }
  if (typeof raw === 'string' && raw.trim()) {
    return raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return [];
}

function mapPendingApprovalRow(
  row: Record<string, unknown>,
  requestType: 'DOCTOR' | 'CHAMBER',
  idx: number,
): PendingApprovalItem {
  const doctorId = toNumber(pickField(row, ['doctor_id', 'id']), idx + 1);
  const chamberId = toNullableNumber(pickField(row, ['chamber_id']));
  const rawNameplate = pickField(row, [
    'nameplate_photo_url',
    'nameplate_image_url',
    'nameplate_url',
    'photo_url',
    'image_url',
  ]);
  const rawVisitingCard = pickField(row, ['visiting_card_photo_url', 'visiting_card_url']);
  const bmdc = cleanNullableString(pickField(row, ['bmdc_code', 'bmdc_reg_no', 'bmdc_no', 'bmdc']));
  const doctorClass = cleanNullableString(pickField(row, ['doctor_class', 'category', 'tier']));

  return {
    key: requestType === 'CHAMBER' ? `chamber-${chamberId ?? idx}` : `doctor-${doctorId}`,
    request_type: requestType,
    doctor_id: doctorId,
    chamber_id: chamberId,
    doctor_name:
      cleanString(pickField(row, ['doctor_name', 'full_name', 'name'])) || 'Unnamed Doctor',
    phone_number:
      cleanString(pickField(row, ['phone_number', 'mobile'])) || 'N/A',
    bmdc_reg_no: bmdc || 'N/A',
    dob_day_month: cleanNullableString(pickField(row, ['dob_day_month'])),
    marriage_day_month: cleanNullableString(pickField(row, ['marriage_day_month'])),
    gender: cleanNullableString(pickField(row, ['gender'])),
    religion: cleanNullableString(pickField(row, ['religion'])),
    morning_institute: cleanNullableString(pickField(row, ['morning_institute'])),
    is_qualified: toNumber(pickField(row, ['is_qualified']), 1),
    degree: cleanString(pickField(row, ['degree', 'qualification'])) || 'N/A',
    specialize_degrees: parseSpecializeDegreesList(row.specialize_degrees),
    specialty: cleanString(pickField(row, ['specialty', 'speciality'])) || 'General',
    designation: cleanNullableString(pickField(row, ['designation'])),
    doctor_class: doctorClass,
    category: doctorClass || 'N/A',
    chamber_type: cleanNullableString(pickField(row, ['chamber_type'])) || 'Base/Regular',
    chamber_name: cleanNullableString(pickField(row, ['chamber_name', 'hospital_name'])),
    chamber_address:
      cleanString(pickField(row, ['chamber_address', 'address', 'location'])) ||
      'Address not provided',
    chamber_phone: cleanNullableString(pickField(row, ['chamber_phone'])),
    work_location: cleanNullableString(pickField(row, ['work_location'])),
    visiting_shift: cleanNullableString(pickField(row, ['visiting_shift', 'shift'])),
    visiting_days: cleanNullableString(pickField(row, ['visiting_days'])),
    patients_per_day: toNullableNumber(pickField(row, ['patients_per_day'])),
    chamber_category: cleanNullableString(pickField(row, ['chamber_category'])),
    target_brands: parseTargetBrandsList(row.target_brands),
    notes: cleanNullableString(pickField(row, ['notes'])),
    latitude: toNullableNumber(pickField(row, ['chamber_lat', 'latitude', 'lat'])),
    longitude: toNullableNumber(pickField(row, ['chamber_lng', 'longitude', 'lng', 'lon'])),
    gps_location_name: cleanNullableString(pickField(row, ['gps_location_name'])),
    gps_accuracy: toNullableNumber(pickField(row, ['gps_accuracy'])),
    gps_timestamp: cleanNullableString(pickField(row, ['gps_timestamp'])),
    nameplate_photo_url: resolveMediaUrl(rawNameplate ? String(rawNameplate) : null),
    visiting_card_photo_url: resolveMediaUrl(rawVisitingCard ? String(rawVisitingCard) : null),
    submitted_by_mpo: cleanNullableString(
      pickField(row, [
        'submitted_by_name',
        'submitted_by_mpo',
        'mpo_name',
        'requested_by_name',
        'requested_by',
      ]),
    ),
    territory_name: cleanNullableString(pickField(row, ['territory_name', 'territory'])),
    created_at: cleanNullableString(pickField(row, ['created_at'])),
    status: cleanNullableString(pickField(row, ['status'])) || 'PENDING',
  };
}

function normalizePendingDoctors(payload: unknown): PendingDoctor[] {
  const source =
    payload && typeof payload === 'object'
      ? (payload as Record<string, unknown>)
      : {};
  const doctorRows = unwrapArray(payload, ['doctors', 'pending_doctors', 'items']);
  const doctorItems = doctorRows.map((item, idx) =>
    mapPendingApprovalRow(
      (item && typeof item === 'object' ? item : {}) as Record<string, unknown>,
      'DOCTOR',
      idx,
    ),
  );

  // Include standalone pending additional chambers for already-approved doctors
  const coveredChamberIds = new Set(
    doctorItems
      .map((d) => d.chamber_id)
      .filter((id): id is number => id !== null && id !== undefined),
  );
  const coveredPendingDoctorIds = new Set(doctorItems.map((d) => d.doctor_id));

  const rawChambers = Array.isArray(source.chambers) ? source.chambers : [];
  const chamberItems: PendingDoctor[] = [];
  rawChambers.forEach((item, idx) => {
    const row = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
    const chamberId = toNullableNumber(row.chamber_id);
    const doctorId = toNumber(row.doctor_id, idx + 1);
    const parentStatus = cleanString(row.doctor_approval_status)?.toUpperCase();
    if (
      (chamberId !== null && coveredChamberIds.has(chamberId)) ||
      (parentStatus === 'PENDING' && coveredPendingDoctorIds.has(doctorId))
    ) {
      return;
    }
    chamberItems.push(mapPendingApprovalRow(row, 'CHAMBER', idx));
  });

  return [...doctorItems, ...chamberItems];
}

function normalizeApprovalsHistory(payload: unknown): ApprovalsHistoryResponse {
  const source =
    payload && typeof payload === 'object'
      ? (payload as Record<string, unknown>)
      : {};
  const rawCounts =
    source.counts && typeof source.counts === 'object'
      ? (source.counts as Record<string, unknown>)
      : {};

  const counts: ApprovalCounts = {
    pending: toNumber(rawCounts.pending, 0),
    approved: toNumber(rawCounts.approved, 0),
    rejected: toNumber(rawCounts.rejected, 0),
  };

  const rawItems = Array.isArray(source.items) ? source.items : [];
  const items: ApprovalHistoryItem[] = rawItems.map((entry, idx) => {
    const row = (entry && typeof entry === 'object'
      ? entry
      : {}) as Record<string, unknown>;
    const rawReqType = cleanString(pickField(row, ['request_type'])).toUpperCase();
    const requestType: 'NEW_DOCTOR' | 'ADD_CHAMBER' =
      rawReqType === 'ADD_CHAMBER' || rawReqType === 'CHAMBER'
        ? 'ADD_CHAMBER'
        : 'NEW_DOCTOR';
    const rawStatus = cleanString(pickField(row, ['status'])).toUpperCase();
    const status: 'PENDING' | 'APPROVED' | 'REJECTED' =
      rawStatus === 'APPROVED' || rawStatus === 'ACTIVE'
        ? 'APPROVED'
        : rawStatus === 'REJECTED'
          ? 'REJECTED'
          : 'PENDING';

    const mapped = mapPendingApprovalRow(
      row,
      requestType === 'ADD_CHAMBER' ? 'CHAMBER' : 'DOCTOR',
      idx,
    );
    const bmdcRaw = cleanNullableString(
      pickField(row, ['bmdc_reg_no', 'bmdc_code', 'bmdc_no', 'bmdc']),
    );

    return {
      key: `${requestType.toLowerCase()}-${mapped.chamber_id ?? mapped.doctor_id}-${idx}`,
      request_type: requestType,
      status,
      doctor_id: mapped.doctor_id,
      chamber_id: mapped.chamber_id ?? null,
      full_name: mapped.doctor_name,
      degree: mapped.degree,
      specialty: mapped.specialty,
      phone_number: mapped.phone_number,
      bmdc_reg_no: bmdcRaw,
      chamber_name: mapped.chamber_name ?? null,
      chamber_address: mapped.chamber_address,
      territory_name: mapped.territory_name ?? null,
      nameplate_image_url: mapped.nameplate_photo_url ?? null,
      visiting_card_photo_url: mapped.visiting_card_photo_url ?? null,
      submitted_by_name: mapped.submitted_by_mpo ?? null,
      created_at: mapped.created_at ?? null,
      reviewed_at: cleanNullableString(pickField(row, ['reviewed_at'])),
      reviewed_by_name: cleanNullableString(pickField(row, ['reviewed_by_name'])),
      decision_note: cleanNullableString(pickField(row, ['decision_note'])),
      dob_day_month: mapped.dob_day_month,
      marriage_day_month: mapped.marriage_day_month,
      gender: mapped.gender,
      religion: mapped.religion,
      morning_institute: mapped.morning_institute,
      is_qualified: mapped.is_qualified,
      specialize_degrees: mapped.specialize_degrees,
      designation: mapped.designation,
      doctor_class: mapped.doctor_class,
      category: mapped.category,
      chamber_type: mapped.chamber_type,
      chamber_phone: mapped.chamber_phone,
      work_location: mapped.work_location,
      visiting_shift: mapped.visiting_shift,
      visiting_days: mapped.visiting_days,
      patients_per_day: mapped.patients_per_day,
      chamber_category: mapped.chamber_category,
      target_brands: mapped.target_brands,
      notes: mapped.notes,
      latitude: mapped.latitude,
      longitude: mapped.longitude,
      gps_location_name: mapped.gps_location_name,
      gps_accuracy: mapped.gps_accuracy,
      gps_timestamp: mapped.gps_timestamp,
    };
  });

  return { counts, items };
}

function normalizePrescriptionEntries(
  rawPrescriptions: unknown,
  fallbackUrl: string | null = null,
): CallPrescriptionEntry[] {
  const list = Array.isArray(rawPrescriptions) ? rawPrescriptions : [];
  const prescriptions: CallPrescriptionEntry[] = [];

  for (const rx of list) {
    if (!rx || typeof rx !== 'object') continue;
    const rxObj = rx as Record<string, unknown>;
    const rxUrl = resolveMediaUrl(
      cleanNullableString(pickField(rxObj, ['image_url', 'photo_url'])),
    );
    if (!rxUrl) continue;

    const rawItems = Array.isArray(rxObj.items) ? rxObj.items : [];
    const items = rawItems
      .map((med) => {
        if (!med || typeof med !== 'object') return null;
        const mObj = med as Record<string, unknown>;
        const medName = cleanString(pickField(mObj, ['medicine_name', 'brand_name', 'name']));
        const productId = toNullableNumber(pickField(mObj, ['product_id', 'id']));
        if (!medName && productId === null) return null;
        const qty = toNullableNumber(pickField(mObj, ['quantity', 'qty']));
        return {
          product_id: productId ?? undefined,
          medicine_name: medName || `Product #${productId}`,
          quantity: qty ?? undefined,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    const rawRxId = pickField(rxObj, ['prescription_id', 'id']);
    const prescriptionId =
      typeof rawRxId === 'number' || typeof rawRxId === 'string'
        ? rawRxId
        : undefined;

    prescriptions.push({
      prescription_id: prescriptionId,
      image_url: rxUrl,
      capture_time: cleanNullableString(pickField(rxObj, ['capture_time'])) ?? undefined,
      items,
    });
  }

  if (prescriptions.length === 0 && fallbackUrl) {
    prescriptions.push({
      image_url: fallbackUrl,
      items: [],
    });
  }

  return prescriptions;
}

function normalizeMpoCalls(payload: unknown): MpoCallEntry[] {
  const rows = unwrapArray(payload, ['visits', 'calls', 'items']);
  return rows.map((item, idx) => {
    const row = (item && typeof item === 'object'
      ? item
      : {}) as Record<string, unknown>;
    const promoRaw = Array.isArray(row.promotional_items)
      ? row.promotional_items
      : [];
    const promotional_items: PromotionalCallItem[] = [];
    for (const p of promoRaw) {
      if (!p || typeof p !== 'object') continue;
      const pObj = p as Record<string, unknown>;
      promotional_items.push({
        item_id: toNullableNumber(pickField(pObj, ['item_id', 'gift_id', 'id'])),
        gift_id: toNullableNumber(pickField(pObj, ['gift_id', 'item_id', 'id'])),
        name: cleanNullableString(pickField(pObj, ['name', 'gift_name'])),
        quantity: toNumber(pickField(pObj, ['quantity', 'qty_given']), 1),
      });
    }

    const rawRx = pickField(row, ['prescription_photo_url', 'rx_photo_url']);
    const rawGiftImg = pickField(row, ['gift_image_url']);
    const fallbackRxUrl = resolveMediaUrl(rawRx ? String(rawRx) : null);
    const prescriptions = normalizePrescriptionEntries(row.prescriptions, fallbackRxUrl);
    const rxCount = toNullableNumber(row.rx_count) ?? prescriptions.length;

    const rawWorkWith = pickField(row, ['work_with', 'work_with_json']);
    let workWithItems: unknown[] = [];
    if (Array.isArray(rawWorkWith)) {
      workWithItems = rawWorkWith;
    } else if (typeof rawWorkWith === 'string') {
      const trimmedWorkWith = rawWorkWith.trim();
      if (trimmedWorkWith.startsWith('[')) {
        try {
          const parsed = JSON.parse(trimmedWorkWith);
          if (Array.isArray(parsed)) workWithItems = parsed;
        } catch {
          workWithItems = [];
        }
      } else if (trimmedWorkWith.length > 0) {
        workWithItems = trimmedWorkWith.split(',');
      }
    }
    const work_with = Array.from(
      new Set(
        workWithItems
          .map((item) => (typeof item === 'string' ? item.trim() : ''))
          .filter(Boolean),
      ),
    );

    return {
      visit_id: cleanString(pickField(row, ['visit_id', 'id'])) || `visit-${idx + 1}`,
      mpo_id: toNumber(pickField(row, ['mpo_id']), 0),
      mpo_name: cleanString(pickField(row, ['mpo_name', 'full_name'])) || 'Unknown MPO',
      mpo_username: cleanNullableString(pickField(row, ['mpo_username', 'username'])),
      doctor_id: toNumber(pickField(row, ['doctor_id']), 0),
      doctor_name: cleanString(pickField(row, ['doctor_name'])) || 'Doctor',
      doctor_degree: cleanNullableString(pickField(row, ['doctor_degree', 'degree'])),
      doctor_specialty: cleanNullableString(pickField(row, ['doctor_specialty', 'specialty'])),
      doctor_class: cleanNullableString(pickField(row, ['doctor_class'])),
      chamber_id: toNullableNumber(pickField(row, ['chamber_id'])),
      chamber_type: cleanNullableString(pickField(row, ['chamber_type'])),
      chamber_name: cleanNullableString(pickField(row, ['chamber_name', 'hospital_name'])),
      chamber_address: cleanNullableString(pickField(row, ['chamber_address'])),
      chamber_category: cleanNullableString(pickField(row, ['chamber_category'])),
      territory_name: cleanNullableString(pickField(row, ['territory_name'])),
      visit_date: cleanString(pickField(row, ['visit_date'])),
      check_in_time: cleanNullableString(pickField(row, ['check_in_time'])),
      visit_shift: cleanNullableString(pickField(row, ['visit_shift', 'shift'])),
      gps_lat: toNullableNumber(pickField(row, ['gps_lat', 'check_in_lat'])),
      gps_lng: toNullableNumber(pickField(row, ['gps_lng', 'check_in_lng'])),
      gps_location_name: cleanNullableString(pickField(row, ['gps_location_name'])),
      gps_accuracy: toNullableNumber(pickField(row, ['gps_accuracy'])),
      gps_timestamp: cleanNullableString(pickField(row, ['gps_timestamp'])),
      distance_meters: toNullableNumber(pickField(row, ['distance_meters'])),
      target_brands: parseTargetBrandsList(row.target_brands),
      promotional_items,
      work_with,
      prescription_photo_url: fallbackRxUrl || prescriptions[0]?.image_url || null,
      prescriptions,
      rx_count: rxCount,
      gift_image_url: resolveMediaUrl(rawGiftImg ? String(rawGiftImg) : null),
      remarks: cleanNullableString(pickField(row, ['remarks'])),
    };
  });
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

  async getApprovals(
    params: ApprovalsQueryParams = {},
  ): Promise<ApprovalsHistoryResponse> {
    const qs = buildQueryString({
      status: params.status || 'PENDING',
      type: params.type || 'ALL',
      from_date: params.from_date || undefined,
      to_date: params.to_date || undefined,
      search: params.search?.trim() || undefined,
    });
    const response = await apiRequest<unknown>(`/api/v1/doctors/approvals${qs}`, {
      method: 'GET',
      requiresAuth: true,
      cache: 'no-store',
    });
    return normalizeApprovalsHistory(response);
  },

  async verifyDoctor(payload: VerifyDoctorPayload): Promise<void> {
    const endpoint =
      payload.entity_type === 'CHAMBER'
        ? '/api/v1/doctors/chambers/verify'
        : '/api/v1/doctors/verify';
    await apiRequest<unknown>(endpoint, {
      method: 'POST',
      requiresAuth: true,
      body: JSON.stringify(payload),
    });
  },

  async getApprovedDoctorsCount(): Promise<number> {
    const response = await apiRequest<unknown>('/api/v1/sync/master-data', {
      method: 'GET',
      requiresAuth: true,
      cache: 'no-store',
    });
    return unwrapArray(response, ['doctors', 'approved_doctors', 'items']).length;
  },
};

export const callsApi = {
  async getManagerCalls(params: MpoCallsQueryParams = {}): Promise<MpoCallEntry[]> {
    const qs = buildQueryString({
      today_only: params.today_only ? 'true' : undefined,
      shift: params.shift || undefined,
      mpo_id: params.mpo_id,
      from_date: params.from_date || undefined,
      to_date: params.to_date || undefined,
      limit: params.limit,
    });
    const response = await apiRequest<unknown>(`/api/v1/manager/visits${qs}`, {
      method: 'GET',
      requiresAuth: true,
      cache: 'no-store',
    });
    return normalizeMpoCalls(response);
  },
};

export const reportsApi = {
  async getFilterMpos(): Promise<ReportFilterMpoOption[]> {
    const response = await apiRequest<unknown>('/api/v1/manager/mpos', {
      method: 'GET',
      requiresAuth: true,
      cache: 'no-store',
    });
    const rows = unwrapArray(response, ['mpos', 'items']);
    return rows.map((entry, idx) => {
      const row = (entry && typeof entry === 'object' ? entry : {}) as Record<string, unknown>;
      return {
        mpo_id: toNumber(pickField(row, ['mpo_id', 'MPO_ID']), idx + 1),
        full_name: cleanString(pickField(row, ['full_name', 'FULL_NAME'])) || 'MPO',
        sap_employee_code:
          cleanString(pickField(row, ['username', 'USERNAME', 'sap_employee_code', 'SAP_EMPLOYEE_CODE'])) ||
          '',
        territory_name: cleanNullableString(pickField(row, ['territory_name', 'TERRITORY_NAME'])),
      };
    });
  },

  async getFilterProducts(): Promise<ReportFilterProductOption[]> {
    const response = await apiRequest<unknown>('/api/v1/master/reference', {
      method: 'GET',
      requiresAuth: true,
      cache: 'no-store',
    });
    const dataObj = unwrapDataObject(response);
    const rows = Array.isArray(dataObj.products) ? dataObj.products : [];
    return rows.map((entry, idx) => {
      const row = (entry && typeof entry === 'object' ? entry : {}) as Record<string, unknown>;
      return {
        product_id: toNumber(pickField(row, ['product_id', 'PRODUCT_ID']), idx + 1),
        brand_name: cleanString(pickField(row, ['brand_name', 'BRAND_NAME'])) || 'Brand',
        strength_dosage: cleanNullableString(
          pickField(row, ['strength_dosage', 'STRENGTH_DOSAGE']),
        ),
      };
    });
  },

  async getRxCalls(params: RxCallsQueryParams = {}): Promise<RxCallsReportResponse> {
    const qs = buildQueryString({
      from_date: params.from_date || undefined,
      to_date: params.to_date || undefined,
      mpo_id: params.mpo_id,
      doctor_id: params.doctor_id,
      search: params.search?.trim() || undefined,
    });
    const response = await apiRequest<unknown>(`/api/v1/reports/rx-calls${qs}`, {
      method: 'GET',
      requiresAuth: true,
      cache: 'no-store',
    });
    const source = (response && typeof response === 'object' ? response : {}) as Record<string, unknown>;
    const rawSummary = (source.summary && typeof source.summary === 'object' ? source.summary : {}) as Record<string, unknown>;
    const rawItems = Array.isArray(source.items) ? source.items : [];

    const items: RxCallReportItem[] = rawItems.map((entry, idx) => {
      const row = (entry && typeof entry === 'object' ? entry : {}) as Record<string, unknown>;
      const rawBrands = Array.isArray(row.brands_tagged) ? row.brands_tagged : [];
      const prescriptions = normalizePrescriptionEntries(row.prescriptions);
      return {
        visit_id: cleanString(row.visit_id) || `rx-visit-${idx + 1}`,
        visit_date: cleanString(row.visit_date),
        mpo_id: toNumber(row.mpo_id, 0),
        mpo_name: cleanString(row.mpo_name) || 'Unknown MPO',
        employee_code: cleanString(row.employee_code),
        territory_name: cleanNullableString(row.territory_name),
        doctor_id: toNumber(row.doctor_id, 0),
        doctor_name: cleanString(row.doctor_name) || 'Doctor',
        degree: cleanNullableString(row.degree),
        specialty: cleanNullableString(row.specialty),
        is_qualified: Boolean(row.is_qualified),
        chamber_name: cleanNullableString(row.chamber_name),
        rx_count: toNumber(row.rx_count, prescriptions.length),
        brands_tagged: rawBrands.map((b) => {
          const bObj = (b && typeof b === 'object' ? b : {}) as Record<string, unknown>;
          return {
            product_id: toNullableNumber(bObj.product_id),
            brand_name: cleanString(bObj.brand_name) || 'Brand',
            count: toNumber(bObj.count, 1),
          };
        }),
        prescriptions,
      };
    });

    return {
      summary: {
        total_rx_calls: toNumber(rawSummary.total_rx_calls, items.length),
        total_rx_photos: toNumber(rawSummary.total_rx_photos, 0),
        unique_doctors: toNumber(rawSummary.unique_doctors, 0),
        unique_brands: toNumber(rawSummary.unique_brands, 0),
      },
      items,
    };
  },

  async getMpoCallSummary(params: {
    from_date?: string;
    to_date?: string;
    search?: string;
  } = {}): Promise<MpoCallSummaryResponse> {
    const qs = buildQueryString({
      from_date: params.from_date || undefined,
      to_date: params.to_date || undefined,
      search: params.search?.trim() || undefined,
    });
    const response = await apiRequest<unknown>(`/api/v1/reports/mpo-call-summary${qs}`, {
      method: 'GET',
      requiresAuth: true,
      cache: 'no-store',
    });
    const source = (response && typeof response === 'object' ? response : {}) as Record<string, unknown>;
    const rawTotals = (source.totals && typeof source.totals === 'object' ? source.totals : {}) as Record<string, unknown>;
    const rawItems = Array.isArray(source.items) ? source.items : [];

    const items: MpoCallSummaryItem[] = rawItems.map((entry, idx) => {
      const row = (entry && typeof entry === 'object' ? entry : {}) as Record<string, unknown>;
      return {
        mpo_id: toNumber(row.mpo_id, idx + 1),
        employee_code: cleanString(row.employee_code),
        mpo_name: cleanString(row.mpo_name) || 'MPO',
        territory_code: cleanString(row.territory_code),
        territory_name: cleanNullableString(row.territory_name),
        total_calls: toNumber(row.total_calls, 0),
        total_rx: toNumber(row.total_rx, 0),
        qualified_calls: toNumber(row.qualified_calls, 0),
        non_qualified_calls: toNumber(row.non_qualified_calls, 0),
        qualified_rx: toNumber(row.qualified_rx, 0),
        non_qualified_rx: toNumber(row.non_qualified_rx, 0),
      };
    });

    return {
      totals: {
        total_mpos: toNumber(rawTotals.total_mpos, items.length),
        total_calls: toNumber(rawTotals.total_calls, 0),
        total_rx: toNumber(rawTotals.total_rx, 0),
        qualified_calls: toNumber(rawTotals.qualified_calls, 0),
        non_qualified_calls: toNumber(rawTotals.non_qualified_calls, 0),
        qualified_rx: toNumber(rawTotals.qualified_rx, 0),
        non_qualified_rx: toNumber(rawTotals.non_qualified_rx, 0),
      },
      items,
    };
  },

  async getMpoCallDetails(params: {
    mpo_id?: number;
    from_date?: string;
    to_date?: string;
    qualified?: QualifiedFilter;
    search?: string;
  } = {}): Promise<MpoCallDetailsResponse> {
    const qs = buildQueryString({
      mpo_id: params.mpo_id,
      from_date: params.from_date || undefined,
      to_date: params.to_date || undefined,
      qualified: params.qualified && params.qualified !== 'ALL' ? params.qualified : undefined,
      search: params.search?.trim() || undefined,
    });
    const response = await apiRequest<unknown>(`/api/v1/reports/mpo-call-details${qs}`, {
      method: 'GET',
      requiresAuth: true,
      cache: 'no-store',
    });
    const source = (response && typeof response === 'object' ? response : {}) as Record<string, unknown>;
    const rawSummary = (source.summary && typeof source.summary === 'object' ? source.summary : {}) as Record<string, unknown>;
    const rawItems = Array.isArray(source.items) ? source.items : [];

    const items: MpoCallDetailItem[] = rawItems.map((entry, idx) => {
      const row = (entry && typeof entry === 'object' ? entry : {}) as Record<string, unknown>;
      const prescriptions = normalizePrescriptionEntries(row.prescriptions);
      return {
        visit_id: cleanString(row.visit_id) || `detail-${idx + 1}`,
        visit_date: cleanString(row.visit_date),
        check_in_time: cleanNullableString(row.check_in_time),
        visit_shift: cleanNullableString(row.visit_shift),
        mpo_id: toNumber(row.mpo_id, 0),
        mpo_name: cleanString(row.mpo_name) || 'MPO',
        employee_code: cleanString(row.employee_code),
        territory_code: cleanString(row.territory_code),
        territory_name: cleanNullableString(row.territory_name),
        doctor_id: toNumber(row.doctor_id, 0),
        doctor_name: cleanString(row.doctor_name) || 'Doctor',
        degree: cleanNullableString(row.degree),
        specialty: cleanNullableString(row.specialty),
        designation: cleanNullableString(row.designation),
        is_qualified: Boolean(row.is_qualified),
        chamber_name: cleanNullableString(row.chamber_name),
        chamber_address: cleanNullableString(row.chamber_address),
        location_text: cleanNullableString(row.location_text),
        check_in_lat: toNullableNumber(row.check_in_lat),
        check_in_lng: toNullableNumber(row.check_in_lng),
        distance_meters: toNullableNumber(row.distance_meters),
        work_with: Array.isArray(row.work_with)
          ? row.work_with.map((w) => String(w || '').trim()).filter(Boolean)
          : [],
        rx_count: toNumber(row.rx_count, prescriptions.length),
        prescriptions,
      };
    });

    return {
      summary: {
        total_calls: toNumber(rawSummary.total_calls, items.length),
        total_rx: toNumber(rawSummary.total_rx, 0),
        unique_doctors: toNumber(rawSummary.unique_doctors, 0),
        qualified_calls: toNumber(rawSummary.qualified_calls, 0),
        non_qualified_calls: toNumber(rawSummary.non_qualified_calls, 0),
        qualified_rx: toNumber(rawSummary.qualified_rx, 0),
        non_qualified_rx: toNumber(rawSummary.non_qualified_rx, 0),
      },
      items,
    };
  },

  async getBrandCallSummary(params: {
    from_date?: string;
    to_date?: string;
    mpo_id?: number;
    search?: string;
    include_zero?: boolean;
  } = {}): Promise<BrandCallSummaryResponse> {
    const qs = buildQueryString({
      from_date: params.from_date || undefined,
      to_date: params.to_date || undefined,
      mpo_id: params.mpo_id,
      search: params.search?.trim() || undefined,
      include_zero: params.include_zero ? 'true' : undefined,
    });
    const response = await apiRequest<unknown>(`/api/v1/reports/brand-call-summary${qs}`, {
      method: 'GET',
      requiresAuth: true,
      cache: 'no-store',
    });
    const source = (response && typeof response === 'object' ? response : {}) as Record<string, unknown>;
    const rawTotals = (source.totals && typeof source.totals === 'object' ? source.totals : {}) as Record<string, unknown>;
    const rawItems = Array.isArray(source.items) ? source.items : [];

    const items: BrandCallSummaryItem[] = rawItems.map((entry, idx) => {
      const row = (entry && typeof entry === 'object' ? entry : {}) as Record<string, unknown>;
      return {
        product_id: toNumber(row.product_id, idx + 1),
        sap_material_code: cleanString(row.sap_material_code),
        brand_name: cleanString(row.brand_name) || 'Brand',
        strength_dosage: cleanString(row.strength_dosage),
        generic_name: cleanString(row.generic_name),
        total_calls: toNumber(row.total_calls, 0),
        unique_doctors: toNumber(row.unique_doctors, 0),
        total_rx: toNumber(row.total_rx, 0),
        qualified_calls: toNumber(row.qualified_calls, 0),
        non_qualified_calls: toNumber(row.non_qualified_calls, 0),
        qualified_rx: toNumber(row.qualified_rx, 0),
        non_qualified_rx: toNumber(row.non_qualified_rx, 0),
      };
    });

    return {
      totals: {
        total_brands_active: toNumber(rawTotals.total_brands_active, items.length),
        total_calls: toNumber(rawTotals.total_calls, 0),
        total_rx: toNumber(rawTotals.total_rx, 0),
        unique_doctors: toNumber(rawTotals.unique_doctors, 0),
      },
      items,
    };
  },

  async getBrandCallDetails(params: {
    product_id?: number;
    from_date?: string;
    to_date?: string;
    mpo_id?: number;
    qualified?: QualifiedFilter;
    search?: string;
  } = {}): Promise<BrandCallDetailsResponse> {
    const qs = buildQueryString({
      product_id: params.product_id,
      from_date: params.from_date || undefined,
      to_date: params.to_date || undefined,
      mpo_id: params.mpo_id,
      qualified: params.qualified && params.qualified !== 'ALL' ? params.qualified : undefined,
      search: params.search?.trim() || undefined,
    });
    const response = await apiRequest<unknown>(`/api/v1/reports/brand-call-details${qs}`, {
      method: 'GET',
      requiresAuth: true,
      cache: 'no-store',
    });
    const source = (response && typeof response === 'object' ? response : {}) as Record<string, unknown>;
    const rawSummary = (source.summary && typeof source.summary === 'object' ? source.summary : {}) as Record<string, unknown>;
    const rawItems = Array.isArray(source.items) ? source.items : [];

    const items: BrandCallDetailItem[] = rawItems.map((entry, idx) => {
      const row = (entry && typeof entry === 'object' ? entry : {}) as Record<string, unknown>;
      const prescriptions = normalizePrescriptionEntries(row.prescriptions);
      const rawSource = cleanString(row.source).toUpperCase();
      const sourceKind: BrandCallDetailItem['source'] =
        rawSource === 'BOTH'
          ? 'BOTH'
          : rawSource === 'DETAILED_IN_CALL'
            ? 'DETAILED_IN_CALL'
            : 'TAGGED_IN_RX';

      return {
        visit_date: cleanString(row.visit_date),
        call_time: cleanNullableString(row.call_time),
        visit_id: cleanString(row.visit_id) || `brand-detail-${idx + 1}`,
        product_id: toNumber(row.product_id, 0),
        brand_name: cleanString(row.brand_name) || 'Brand',
        doctor_id: toNumber(row.doctor_id, 0),
        doctor_name: cleanString(row.doctor_name) || 'Doctor',
        degree: cleanNullableString(row.degree),
        specialty: cleanNullableString(row.specialty),
        designation: cleanNullableString(row.designation),
        is_qualified: Boolean(row.is_qualified),
        chamber_name: cleanNullableString(row.chamber_name),
        chamber_address: cleanNullableString(row.chamber_address),
        mpo_id: toNumber(row.mpo_id, 0),
        mpo_name: cleanString(row.mpo_name) || 'MPO',
        territory_name: cleanNullableString(row.territory_name),
        source: sourceKind,
        rx_count: toNumber(row.rx_count, prescriptions.length),
        prescriptions,
      };
    });

    return {
      summary: {
        total_calls: toNumber(rawSummary.total_calls, 0),
        unique_doctors: toNumber(rawSummary.unique_doctors, 0),
        total_rx: toNumber(rawSummary.total_rx, 0),
        qualified_calls: toNumber(rawSummary.qualified_calls, 0),
        non_qualified_calls: toNumber(rawSummary.non_qualified_calls, 0),
      },
      items,
    };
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
    const logId = (row.log_id ?? row.id ?? idx + 1) as number | string;
    const createdAt = String(row.created_at ?? row.timestamp ?? '');
    return {
      id: logId,
      log_id: logId,
      actor_id: toNullableNumber(row.actor_id),
      timestamp: createdAt,
      created_at: createdAt,
      source_platform: String(row.source_platform ?? row.platform ?? 'WEB').toUpperCase(),
      action_type: String(row.action_type ?? row.action ?? 'SYSTEM_EVENT').toUpperCase(),
      entity_type: row.entity_type ? String(row.entity_type) : null,
      entity_id: (row.entity_id ?? null) as number | string | null,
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

  async getLogs(params: ActivityLogsQuery = {}): Promise<ActivityLogsResponse> {
    return this.list(params);
  },
};

// Shared dashboard, approvals, and MPO call monitoring types

export interface DashboardSummary {
  total_mpos: number;
  todays_visits: number;
  todays_prescriptions: number;
  pending_doctor_approvals: number;
  pending_chamber_approvals: number;
}

export interface PendingDoctorRequest {
  id: number | string;
  request_type?: 'DOCTOR' | 'CHAMBER';
  doctor_name: string;
  degree?: string | null;
  specialty?: string | null;
  chamber_name?: string | null;
  territory_name?: string | null;
  requested_by?: string | null;
  created_at?: string | null;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | string;
}

export interface ManagerDashboardData {
  summary: DashboardSummary;
  pending_doctor_requests: PendingDoctorRequest[];
}

export interface TargetBrandItem {
  product_id?: number | null;
  brand_name?: string | null;
}

export interface PromotionalCallItem {
  item_id?: number | null;
  gift_id?: number | null;
  name?: string | null;
  quantity: number;
}

export interface PendingApprovalItem {
  key: string;
  request_type: 'DOCTOR' | 'CHAMBER';
  doctor_id: number;
  chamber_id?: number | null;
  doctor_name: string;
  phone_number: string;
  bmdc_reg_no: string;
  dob_day_month?: string | null;
  marriage_day_month?: string | null;
  gender?: string | null;
  religion?: string | null;
  morning_institute?: string | null;
  is_qualified: number;
  degree: string;
  specialize_degrees: string[];
  specialty: string;
  designation?: string | null;
  doctor_class?: string | null;
  category: string;
  chamber_type?: string | null;
  chamber_name?: string | null;
  chamber_address: string;
  chamber_phone?: string | null;
  work_location?: string | null;
  visiting_shift?: string | null;
  visiting_days?: string | null;
  patients_per_day?: number | null;
  chamber_category?: string | null;
  target_brands: TargetBrandItem[];
  notes?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  gps_location_name?: string | null;
  gps_accuracy?: number | null;
  gps_timestamp?: string | null;
  nameplate_photo_url?: string | null;
  visiting_card_photo_url?: string | null;
  submitted_by_mpo?: string | null;
  territory_name?: string | null;
  created_at?: string | null;
  status?: string | null;
}

export type PendingDoctor = PendingApprovalItem;

export type ApprovalStatusFilter = 'PENDING' | 'APPROVED' | 'REJECTED' | 'ALL';
export type ApprovalTypeFilter = 'ALL' | 'NEW_DOCTOR' | 'ADD_CHAMBER';

export interface ApprovalCounts {
  pending: number;
  approved: number;
  rejected: number;
}

export interface ApprovalHistoryItem {
  key: string;
  request_type: 'NEW_DOCTOR' | 'ADD_CHAMBER';
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  doctor_id: number;
  chamber_id?: number | null;
  full_name: string;
  degree: string;
  specialty: string;
  phone_number: string;
  bmdc_reg_no?: string | null;
  chamber_name?: string | null;
  chamber_address: string;
  territory_name?: string | null;
  nameplate_image_url?: string | null;
  visiting_card_photo_url?: string | null;
  submitted_by_name?: string | null;
  created_at?: string | null;
  reviewed_at?: string | null;
  reviewed_by_name?: string | null;
  decision_note?: string | null;
  // Extended inspection fields for Pending & detail views
  dob_day_month?: string | null;
  marriage_day_month?: string | null;
  gender?: string | null;
  religion?: string | null;
  morning_institute?: string | null;
  is_qualified: number;
  specialize_degrees: string[];
  designation?: string | null;
  doctor_class?: string | null;
  category: string;
  chamber_type?: string | null;
  chamber_phone?: string | null;
  work_location?: string | null;
  visiting_shift?: string | null;
  visiting_days?: string | null;
  patients_per_day?: number | null;
  chamber_category?: string | null;
  target_brands: TargetBrandItem[];
  notes?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  gps_location_name?: string | null;
  gps_accuracy?: number | null;
  gps_timestamp?: string | null;
}

export interface ApprovalsHistoryResponse {
  counts: ApprovalCounts;
  items: ApprovalHistoryItem[];
}

export interface ApprovalsQueryParams {
  status?: ApprovalStatusFilter;
  type?: ApprovalTypeFilter;
  from_date?: string;
  to_date?: string;
  search?: string;
}

export interface VerifyDoctorPayload {
  doctor_id?: number;
  chamber_id?: number;
  entity_type?: 'DOCTOR' | 'CHAMBER';
  action: 'APPROVED' | 'REJECTED';
  approval_note?: string;
  comment?: string;
  rejection_reason?: string;
  rejection_comment?: string;
}

export interface CallPrescriptionMedicineItem {
  product_id?: number;
  medicine_name: string;
  quantity?: number;
}

export interface CallPrescriptionEntry {
  prescription_id?: number | string;
  image_url: string;
  capture_time?: string;
  items?: CallPrescriptionMedicineItem[];
}

export interface MpoCallEntry {
  visit_id: string;
  mpo_id: number;
  mpo_name: string;
  mpo_username?: string | null;
  doctor_id: number;
  doctor_name: string;
  doctor_degree?: string | null;
  doctor_specialty?: string | null;
  doctor_class?: string | null;
  chamber_id?: number | null;
  chamber_type?: string | null;
  chamber_name?: string | null;
  chamber_address?: string | null;
  chamber_category?: string | null;
  territory_name?: string | null;
  visit_date: string;
  check_in_time?: string | null;
  visit_shift?: string | null;
  gps_lat?: number | null;
  gps_lng?: number | null;
  gps_location_name?: string | null;
  gps_accuracy?: number | null;
  gps_timestamp?: string | null;
  distance_meters?: number | null;
  target_brands: TargetBrandItem[];
  promotional_items: PromotionalCallItem[];
  work_with?: string[];
  prescription_photo_url?: string | null;
  prescriptions?: CallPrescriptionEntry[];
  rx_count?: number;
  gift_image_url?: string | null;
  remarks?: string | null;
}

export interface MpoCallsQueryParams {
  today_only?: boolean;
  shift?: 'MORNING' | 'EVENING' | '';
  from_date?: string;
  to_date?: string;
  limit?: number;
}

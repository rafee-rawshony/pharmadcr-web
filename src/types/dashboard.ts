// Shared dashboard, doctor enlistment, call plan, and MPO progress types

export interface DashboardSummary {
  total_mpos: number;
  todays_visits: number;
  todays_prescriptions: number;
  pending_doctor_approvals: number;
  pending_tasks: number;
}

export interface MpoChamberProgress {
  mpo_id: number;
  full_name: string;
  username?: string;
  territory_name: string;
  area_name?: string | null;
  completed_calls: number;
  assigned_calls: number;
  visited_chambers: number;
  assigned_chambers: number;
  pending_chambers: number;
  calls: number;
  visit_count: number;
  prescriptions: number;
  prescription_count: number;
}

export interface PendingDoctorRequest {
  id: number | string;
  doctor_name: string;
  degree?: string | null;
  specialty?: string | null;
  chamber_name?: string | null;
  territory_name?: string | null;
  requested_by?: string | null;
  created_at?: string | null;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | string;
}

export interface ActiveCallPlan {
  plan_id: number;
  doctor_id: number;
  mpo_id: number;
  mpo_name: string;
  planned_date?: string | null;
  status: string;
}

export type ActiveTourPlan = ActiveCallPlan;

export interface ManagerDashboardData {
  summary: DashboardSummary;
  mpo_progress: MpoChamberProgress[];
  team_activity: MpoChamberProgress[];
  active_call_plans: ActiveCallPlan[];
  active_tour_plans: ActiveCallPlan[];
  pending_doctor_requests: PendingDoctorRequest[];
}

export interface PendingDoctor {
  doctor_id: number;
  doctor_name: string;
  bmdc_reg_no: string;
  degree: string;
  specialty: string;
  category: string;
  chamber_name?: string | null;
  chamber_address: string;
  latitude?: number | null;
  longitude?: number | null;
  nameplate_photo_url?: string | null;
  submitted_by_mpo?: string | null;
  territory_name?: string | null;
  created_at?: string | null;
}

export interface VerifyDoctorPayload {
  doctor_id: number;
  action: 'APPROVED' | 'REJECTED';
  rejection_reason?: string;
}

export interface MasterDoctor {
  doctor_id: number;
  doctor_name: string;
  degree?: string | null;
  specialty?: string | null;
  category?: string | null;
  chamber_name?: string | null;
  chamber_address: string;
  territory_name?: string | null;
}

export interface AssignCallPlanPayload {
  mpo_id: number;
  planned_date: string;
  doctor_ids: number[];
}

export type CallPlanPeriod = 'all' | 'today' | 'week' | 'month';

export interface NotVisitedChamber {
  plan_id?: number | null;
  doctor_id: number;
  doctor_name: string;
  degree?: string | null;
  specialty?: string | null;
  chamber_name?: string | null;
  chamber_address: string;
  planned_date?: string | null;
  status?: string | null;
}

export interface PrescriptionMedicine {
  product_id: number;
  brand_name?: string | null;
  generic_name?: string | null;
  strength_dosage?: string | null;
  quantity?: number | null;
}

export interface VisitedPrescription {
  prescription_id: string;
  image_url?: string | null;
  pharmacy_name?: string | null;
  capture_time?: string | null;
  medicines: PrescriptionMedicine[];
}

export interface VisitedChamber {
  visit_id?: string | null;
  plan_id?: number | null;
  doctor_id: number;
  doctor_name: string;
  chamber_name?: string | null;
  chamber_address?: string | null;
  visit_date: string;
  shift: 'MORNING' | 'EVENING' | string;
  visit_shift: 'MORNING' | 'EVENING' | string;
  distance_meters?: number | null;
  prescription_count: number;
  prescriptions: VisitedPrescription[];
  remarks?: string | null;
}

export interface MpoChamberBreakdown {
  mpo_id: number;
  mpo_name?: string;
  territory_name?: string;
  period?: CallPlanPeriod;
  summary?: {
    total_assigned: number;
    visited_count: number;
    not_visited_count: number;
  };
  visited_chambers: VisitedChamber[];
  not_visited_chambers: NotVisitedChamber[];
}

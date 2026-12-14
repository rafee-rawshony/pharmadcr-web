export interface DashboardSummary {
  total_mpos: number;
  todays_visits: number;
  todays_prescriptions: number;
  pending_doctor_approvals: number;
  pending_tasks: number;
}

export interface MpoChamberProgress {
  mpo_id: number | string;
  full_name: string;
  username?: string;
  territory_name: string;
  area_name?: string | null;
  visited_chambers: number;
  assigned_chambers: number;
  calls: number;
  prescriptions: number;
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

export interface ManagerDashboardData {
  summary: DashboardSummary;
  mpo_progress: MpoChamberProgress[];
  pending_doctor_requests: PendingDoctorRequest[];
}

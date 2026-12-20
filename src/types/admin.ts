// Types for admin territories, users, inventory stock, and audit logs
import { UserRole } from '@/types/auth';

export interface Territory {
  territory_id: number;
  territory_name: string;
  area_name: string;
  region_name: string;
  manager_id: number | null;
  manager_name?: string | null;
  manager_code?: string | null;
  mpo_count: number;
}

export interface TerritoryPayload {
  territory_name: string;
  area_name: string;
  region_name: string;
  manager_id: number | null;
}

export interface AdminUser {
  mpo_id: number;
  sap_employee_code: string;
  full_name: string;
  mobile: string;
  email?: string | null;
  role: UserRole;
  is_active: boolean;
  manager_id?: number | null;
  manager_name?: string | null;
  territory_id?: number | null;
  territory_name?: string | null;
}

export interface CreateUserPayload {
  sap_employee_code: string;
  password: string;
  full_name: string;
  mobile: string;
  email?: string | null;
  role: UserRole;
  manager_id?: number | null;
  territory_id: number;
}

export interface UpdateUserPayload {
  full_name?: string;
  mobile?: string;
  email?: string | null;
  role?: UserRole;
  is_active?: boolean;
  manager_id?: number | null;
  territory_id?: number | null;
  new_password?: string;
}

export interface UsersQueryParams {
  role?: string;
  territory_id?: number | string;
  search?: string;
}

export interface SampleProduct {
  product_id: number;
  sap_material_code: string;
  brand_name: string;
  generic_name: string;
  strength_dosage: string;
  therapeutic_class: string;
  is_active: boolean;
}

export interface SampleProductPayload {
  sap_material_code: string;
  brand_name: string;
  generic_name: string;
  strength_dosage: string;
  therapeutic_class: string;
  is_active: boolean;
}

export interface PromotionalGift {
  gift_id: number;
  gift_code: string;
  gift_name: string;
  category: string;
  unit: string;
  is_active: boolean;
}

export interface PromotionalGiftPayload {
  gift_code: string;
  gift_name: string;
  category: string;
  unit: string;
  is_active: boolean;
}

export interface MpoSampleStock {
  product_id: number;
  sap_material_code?: string | null;
  brand_name: string;
  strength_dosage?: string | null;
  allocated_qty: number;
  available_qty: number;
}

export interface MpoGiftStock {
  gift_id: number;
  gift_code?: string | null;
  gift_name: string;
  unit?: string | null;
  available_qty: number;
  updated_at?: string | null;
}

export interface MpoStockSnapshot {
  mpo_id: number;
  sample_stocks: MpoSampleStock[];
  gift_stocks: MpoGiftStock[];
}

export interface AllocateStockPayload {
  mpo_id: number;
  item_type: 'SAMPLE' | 'GIFT';
  item_id: number;
  quantity: number;
}

export type LogPlatformFilter = 'ALL' | 'APP' | 'WEB';

export interface ActivityLogEntry {
  id: number | string;
  log_id: number | string;
  actor_id?: number | null;
  timestamp: string;
  created_at: string;
  source_platform: 'APP' | 'WEB' | string;
  action_type: string;
  entity_type?: string | null;
  entity_id?: number | string | null;
  actor_name: string;
  actor_code?: string | null;
  actor_role?: string | null;
  territory_name?: string | null;
  description: string;
}

export interface ActivityLogsQuery {
  source_platform?: LogPlatformFilter | string;
  action_type?: string;
  mpo_id?: number | string;
  territory_id?: number | string;
  search?: string;
  page?: number;
  limit?: number;
}

export interface ActivityLogsResponse {
  success: boolean;
  page: number;
  limit: number;
  total: number;
  total_pages: number;
  logs: ActivityLogEntry[];
}

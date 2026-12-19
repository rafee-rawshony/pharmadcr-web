'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  FileText,
  ImageOff,
  MapPin,
  Navigation,
  Phone,
  Pill,
  Search,
  Stethoscope,
  User,
  Users,
  X,
  ZoomIn,
} from 'lucide-react';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { ImageZoomModal } from '@/components/ui/ImageZoomModal';
import { Toast, ToastState } from '@/components/ui/Toast';
import { ApiError, doctorsApi } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { PendingDoctor } from '@/types/dashboard';

function classBadgeStyle(value?: string | null): string {
  const upper = String(value || '').trim().toUpperCase();
  if (upper === 'A') return 'border-blue-200 bg-blue-50 text-blue-700';
  if (upper === 'B') return 'border-emerald-200 bg-emerald-50 text-emerald-700';
  if (upper === 'C') return 'border-amber-200 bg-amber-50 text-amber-700';
  return 'border-slate-200 bg-slate-100 text-slate-600';
}

function formatDateTime(raw?: string | null): string {
  if (!raw) return 'Not recorded';
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return raw;
  return parsed.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatCoordinates(lat?: number | null, lng?: number | null): string {
  if (lat === null || lat === undefined || lng === null || lng === undefined) {
    return 'Not captured';
  }
  return `${lat.toFixed(6)}, ${lng.toFixed(6)}`;
}

// Doctor & Chamber Approvals queue with full MPO submission details, photo zoom, and mandatory rejection notes
export default function DoctorApprovalsPage() {
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const [items, setItems] = useState<PendingDoctor[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'ALL' | 'DOCTOR' | 'CHAMBER'>('ALL');
  const [collapsedKeys, setCollapsedKeys] = useState<Record<string, boolean>>({});
  const [processingKey, setProcessingKey] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);

  // Shared zoom modal state for nameplate & visiting card photos
  const [zoomPhoto, setZoomPhoto] = useState<{
    url: string;
    title: string;
    subtitle: string;
  } | null>(null);

  // Rejection modal state
  const [rejectTarget, setRejectTarget] = useState<PendingDoctor | null>(null);
  const [rejectionNote, setRejectionNote] = useState('');
  const [rejectError, setRejectError] = useState<string | null>(null);

  const showToast = useCallback((type: 'success' | 'error', message: string) => {
    setToast({ id: Date.now(), type, message });
  }, []);

  const notifySidebarPendingUpdated = () => {
    window.dispatchEvent(new Event('pharmadcr:pending-updated'));
  };

  const fetchPending = useCallback(async (isManualRefresh = false) => {
    if (isManualRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setError(null);

    try {
      const list = await doctorsApi.getPendingDoctors();
      setItems(list);
      notifySidebarPendingUpdated();
    } catch (err) {
      const msg =
        err instanceof ApiError || err instanceof Error
          ? err.message
          : 'Failed to load pending approvals.';
      setError(msg);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (authLoading || !isAuthenticated) return;
    void fetchPending(false);
  }, [authLoading, isAuthenticated, fetchPending]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && rejectTarget && processingKey === null) {
        setRejectTarget(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [rejectTarget, processingKey]);

  const filteredItems = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (typeFilter !== 'ALL' && item.request_type !== typeFilter) return false;
      if (!query) return true;
      return [
        item.doctor_name,
        item.phone_number,
        item.bmdc_reg_no,
        item.chamber_name,
        item.chamber_address,
        item.submitted_by_mpo,
        item.territory_name,
        item.specialty,
      ]
        .filter(Boolean)
        .some((field) => String(field).toLowerCase().includes(query));
    });
  }, [items, searchQuery, typeFilter]);

  const toggleDetails = (key: string) => {
    setCollapsedKeys((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleApprove = async (item: PendingDoctor) => {
    setProcessingKey(item.key);
    try {
      await doctorsApi.verifyDoctor({
        doctor_id: item.doctor_id,
        chamber_id: item.chamber_id ?? undefined,
        entity_type: item.request_type,
        action: 'APPROVED',
      });
      await fetchPending(true);
      showToast(
        'success',
        item.request_type === 'CHAMBER'
          ? `Additional chamber for ${item.doctor_name} approved.`
          : `${item.doctor_name} enlistment approved.`,
      );
    } catch (err) {
      const msg =
        err instanceof ApiError || err instanceof Error
          ? err.message
          : 'Unable to approve request.';
      showToast('error', msg);
    } finally {
      setProcessingKey(null);
    }
  };

  const openRejectModal = (item: PendingDoctor) => {
    setRejectTarget(item);
    setRejectionNote('');
    setRejectError(null);
  };

  const handleConfirmReject = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!rejectTarget) return;

    // Rejection note is required before confirming rejection
    const trimmedNote = rejectionNote.trim();
    if (!trimmedNote) {
      setRejectError('Please provide a rejection note explaining why.');
      return;
    }

    setRejectError(null);
    setProcessingKey(rejectTarget.key);
    try {
      await doctorsApi.verifyDoctor({
        doctor_id: rejectTarget.doctor_id,
        chamber_id: rejectTarget.chamber_id ?? undefined,
        entity_type: rejectTarget.request_type,
        action: 'REJECTED',
        comment: trimmedNote,
        rejection_comment: trimmedNote,
        rejection_reason: trimmedNote,
      });
      await fetchPending(true);
      showToast(
        'success',
        rejectTarget.request_type === 'CHAMBER'
          ? `Chamber proposal for ${rejectTarget.doctor_name} was rejected.`
          : `${rejectTarget.doctor_name} enlistment was rejected.`,
      );
      setRejectTarget(null);
      setRejectionNote('');
    } catch (err) {
      const msg =
        err instanceof ApiError || err instanceof Error
          ? err.message
          : 'Unable to reject request.';
      setRejectError(msg);
      showToast('error', msg);
    } finally {
      setProcessingKey(null);
    }
  };

  return (
    <DashboardShell
      title="Doctor & Chamber Approvals"
      subtitle="Inspect full qualifications, chamber details, GPS accuracy, and photo proof before verification"
      onRefresh={() => void fetchPending(true)}
      isRefreshing={refreshing || loading}
    >
      <div className="space-y-5">
        {/* Search & Type Filter Toolbar */}
        <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-1 flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative w-full sm:max-w-md">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search doctor, phone, BMDC, territory, or MPO..."
                className="h-10 w-full rounded-lg border border-slate-300 bg-white pl-10 pr-8 text-sm text-slate-900 placeholder:text-slate-400 outline-none transition-colors focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-700"
                  aria-label="Clear search"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-1">
              {(
                [
                  { id: 'ALL', label: 'All' },
                  { id: 'DOCTOR', label: 'New Doctors' },
                  { id: 'CHAMBER', label: 'Add Chambers' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setTypeFilter(tab.id)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                    typeFilter === tab.id
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-500">
            <span className="rounded-md border border-amber-200 bg-amber-50 px-2.5 py-1 font-semibold text-amber-700 tabular-nums">
              {filteredItems.length} Pending
            </span>
            {items.length !== filteredItems.length && (
              <span className="tabular-nums">of {items.length} total</span>
            )}
          </div>
        </div>

        {/* Loading / Error / Empty / List */}
        {loading && items.length === 0 ? (
          <div className="space-y-4">
            {Array.from({ length: 3 }).map((_, idx) => (
              <div
                key={idx}
                className="h-64 animate-pulse rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
              />
            ))}
          </div>
        ) : error && items.length === 0 ? (
          <div className="rounded-xl border border-red-200 bg-white p-6 shadow-sm">
            <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
              <div className="flex items-start gap-3">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">
                    Could not load pending approvals
                  </h2>
                  <p className="mt-1 text-sm text-slate-600">{error}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void fetchPending(false)}
                className="inline-flex h-9 shrink-0 items-center rounded-lg bg-blue-600 px-4 text-sm font-medium text-white hover:bg-blue-700"
              >
                Retry
              </button>
            </div>
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white px-6 py-14 text-center shadow-sm">
            <div className="flex h-12 w-12 items-center justify-center rounded-full border border-emerald-200 bg-emerald-50 text-emerald-600">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <h2 className="mt-4 text-base font-semibold text-slate-900">
              {searchQuery || typeFilter !== 'ALL'
                ? 'No matching approval requests'
                : 'No pending approvals'}
            </h2>
            <p className="mt-1 max-w-md text-sm text-slate-500">
              {searchQuery || typeFilter !== 'ALL'
                ? 'Try clearing filters or searching by another doctor, phone, or territory.'
                : 'All submitted doctor and chamber proposals have been verified.'}
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {filteredItems.map((item) => {
              const isBusy = processingKey === item.key;
              const isExpanded = !collapsedKeys[item.key];
              const isQualified = item.is_qualified === 1;
              const doctorClass = item.doctor_class || item.category;
              const chamberCategory = item.chamber_category || 'N/A';

              return (
                <article
                  key={item.key}
                  className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm transition-colors hover:border-slate-300"
                >
                  {/* Summary Header */}
                  <div className="flex flex-col gap-4 border-b border-slate-200 bg-slate-50/70 p-5 lg:flex-row lg:items-center lg:justify-between">
                    <div className="min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-base font-semibold text-slate-900 sm:text-lg">
                          {item.doctor_name}
                        </h2>
                        <span
                          className={`rounded border px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${
                            item.request_type === 'CHAMBER'
                              ? 'border-indigo-200 bg-indigo-50 text-indigo-700'
                              : 'border-amber-200 bg-amber-50 text-amber-700'
                          }`}
                        >
                          {item.request_type === 'CHAMBER' ? 'Add Chamber' : 'New Doctor'}
                        </span>
                        <span
                          className={`rounded border px-2 py-0.5 text-[11px] font-semibold ${
                            isQualified
                              ? 'border-blue-200 bg-blue-50 text-blue-700'
                              : 'border-slate-200 bg-slate-100 text-slate-700'
                          }`}
                        >
                          {isQualified ? 'Qualified' : 'Non-Qualified'}
                        </span>
                        <span
                          className={`rounded border px-2 py-0.5 text-[11px] font-semibold ${classBadgeStyle(doctorClass)}`}
                        >
                          Class: {doctorClass || 'N/A'}
                        </span>
                        <span
                          className={`rounded border px-2 py-0.5 text-[11px] font-semibold ${classBadgeStyle(chamberCategory)}`}
                        >
                          Cat: {chamberCategory}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                        <span className="inline-flex items-center gap-1 font-medium text-slate-700">
                          <Phone className="h-3.5 w-3.5 text-slate-400" />
                          <span>{item.phone_number}</span>
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Award className="h-3.5 w-3.5 text-amber-600" />
                          <span>BMDC: {item.bmdc_reg_no || 'N/A'}</span>
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Stethoscope className="h-3.5 w-3.5 text-slate-400" />
                          <span>
                            {item.degree} · {item.specialty}
                          </span>
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <User className="h-3.5 w-3.5 text-slate-400" />
                          <span>
                            By {item.submitted_by_mpo || 'MPO'}
                            {item.territory_name ? ` (${item.territory_name})` : ''}
                          </span>
                        </span>
                      </div>
                    </div>

                    {/* Header Actions */}
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => toggleDetails(item.key)}
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        {isExpanded ? (
                          <>
                            <ChevronUp className="h-3.5 w-3.5" />
                            <span>Hide Details</span>
                          </>
                        ) : (
                          <>
                            <ChevronDown className="h-3.5 w-3.5" />
                            <span>Show Details</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => openRejectModal(item)}
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3.5 text-xs font-semibold text-red-700 transition-colors hover:bg-red-600 hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <X className="h-3.5 w-3.5" />
                        <span>Reject</span>
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleApprove(item)}
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-emerald-600 px-4 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {isBusy ? (
                          <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" />
                        ) : (
                          <Check className="h-3.5 w-3.5" />
                        )}
                        <span>Approve</span>
                      </button>
                    </div>
                  </div>

                  {/* Expandable Complete Submission Details */}
                  {isExpanded && (
                    <div className="grid grid-cols-1 gap-5 p-5 lg:grid-cols-3">
                      {/* 1. Personal & Qualification Info */}
                      <section className="space-y-3 rounded-lg border border-slate-200 bg-[#F8FAFC] p-4">
                        <h3 className="flex items-center gap-1.5 border-b border-slate-200 pb-2 text-xs font-semibold uppercase tracking-wider text-slate-600">
                          <Users className="h-3.5 w-3.5 text-blue-600" />
                          <span>Personal & Qualification Info</span>
                        </h3>

                        <dl className="grid grid-cols-2 gap-x-3 gap-y-2.5 text-xs">
                          <div className="col-span-2">
                            <dt className="text-[11px] text-slate-500">Full Name</dt>
                            <dd className="font-semibold text-slate-900">{item.doctor_name}</dd>
                          </div>
                          <div>
                            <dt className="text-[11px] text-slate-500">Phone Number</dt>
                            <dd className="font-medium text-slate-800">{item.phone_number}</dd>
                          </div>
                          <div>
                            <dt className="text-[11px] text-slate-500">BMDC Code</dt>
                            <dd className="font-medium text-slate-800">{item.bmdc_reg_no || 'N/A'}</dd>
                          </div>
                          <div>
                            <dt className="text-[11px] text-slate-500">Birth Date (Day/Month)</dt>
                            <dd className="text-slate-800">{item.dob_day_month || 'N/A'}</dd>
                          </div>
                          <div>
                            <dt className="text-[11px] text-slate-500">Marriage Date (Day/Month)</dt>
                            <dd className="text-slate-800">{item.marriage_day_month || 'N/A'}</dd>
                          </div>
                          <div>
                            <dt className="text-[11px] text-slate-500">Gender</dt>
                            <dd className="text-slate-800">{item.gender || 'N/A'}</dd>
                          </div>
                          <div>
                            <dt className="text-[11px] text-slate-500">Religion</dt>
                            <dd className="text-slate-800">{item.religion || 'N/A'}</dd>
                          </div>
                          <div className="col-span-2">
                            <dt className="text-[11px] text-slate-500">Morning Institute</dt>
                            <dd className="text-slate-800">{item.morning_institute || 'N/A'}</dd>
                          </div>
                          <div>
                            <dt className="text-[11px] text-slate-500">Degree</dt>
                            <dd className="font-medium text-slate-800">{item.degree}</dd>
                          </div>
                          <div>
                            <dt className="text-[11px] text-slate-500">Designation</dt>
                            <dd className="text-slate-800">{item.designation || 'N/A'}</dd>
                          </div>
                          <div className="col-span-2">
                            <dt className="text-[11px] text-slate-500">Speciality</dt>
                            <dd className="text-slate-800">{item.specialty}</dd>
                          </div>
                          <div className="col-span-2">
                            <dt className="text-[11px] text-slate-500">Specialized Degrees</dt>
                            <dd className="mt-1 flex flex-wrap gap-1.5">
                              {item.specialize_degrees.length > 0 ? (
                                item.specialize_degrees.map((deg) => (
                                  <span
                                    key={deg}
                                    className="rounded border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700"
                                  >
                                    {deg}
                                  </span>
                                ))
                              ) : (
                                <span className="text-slate-500">None</span>
                              )}
                            </dd>
                          </div>
                        </dl>
                      </section>

                      {/* 2. Chamber Info */}
                      <section className="space-y-3 rounded-lg border border-slate-200 bg-[#F8FAFC] p-4">
                        <h3 className="flex items-center gap-1.5 border-b border-slate-200 pb-2 text-xs font-semibold uppercase tracking-wider text-slate-600">
                          <Building2 className="h-3.5 w-3.5 text-blue-600" />
                          <span>Chamber Info</span>
                        </h3>

                        <dl className="grid grid-cols-2 gap-x-3 gap-y-2.5 text-xs">
                          <div>
                            <dt className="text-[11px] text-slate-500">Chamber Type</dt>
                            <dd className="font-medium text-slate-800">
                              {item.chamber_type || 'Base/Regular'}
                            </dd>
                          </div>
                          <div>
                            <dt className="text-[11px] text-slate-500">Work Location</dt>
                            <dd className="text-slate-800">{item.work_location || 'N/A'}</dd>
                          </div>
                          <div className="col-span-2">
                            <dt className="text-[11px] text-slate-500">Chamber Name</dt>
                            <dd className="font-semibold text-slate-900">
                              {item.chamber_name || 'N/A'}
                            </dd>
                          </div>
                          <div className="col-span-2">
                            <dt className="text-[11px] text-slate-500">Chamber Address</dt>
                            <dd className="flex items-start gap-1 text-slate-800">
                              <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                              <span>{item.chamber_address}</span>
                            </dd>
                          </div>
                          <div>
                            <dt className="text-[11px] text-slate-500">Chamber Phone</dt>
                            <dd className="font-medium text-slate-800">
                              {item.chamber_phone || 'N/A'}
                            </dd>
                          </div>
                          <div>
                            <dt className="text-[11px] text-slate-500">Territory</dt>
                            <dd className="text-slate-800">{item.territory_name || 'N/A'}</dd>
                          </div>
                          <div>
                            <dt className="text-[11px] text-slate-500">Visiting Shift</dt>
                            <dd className="inline-flex items-center gap-1 font-medium text-slate-800">
                              <Clock className="h-3 w-3 text-slate-400" />
                              <span>{item.visiting_shift || 'N/A'}</span>
                            </dd>
                          </div>
                          <div>
                            <dt className="text-[11px] text-slate-500">Patients / Day</dt>
                            <dd className="font-semibold text-slate-900 tabular-nums">
                              {item.patients_per_day ?? 'N/A'}
                            </dd>
                          </div>
                          <div className="col-span-2">
                            <dt className="text-[11px] text-slate-500">Visiting Days</dt>
                            <dd className="text-slate-800">{item.visiting_days || 'N/A'}</dd>
                          </div>
                          <div className="col-span-2">
                            <dt className="text-[11px] text-slate-500">Target Brands</dt>
                            <dd className="mt-1 flex flex-wrap gap-1.5">
                              {item.target_brands.length > 0 ? (
                                item.target_brands.map((brand, bIdx) => (
                                  <span
                                    key={`${brand.product_id ?? 'b'}-${bIdx}`}
                                    className="inline-flex items-center gap-1 rounded border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-700"
                                  >
                                    <Pill className="h-3 w-3" />
                                    <span>
                                      {brand.brand_name || `Product #${brand.product_id}`}
                                    </span>
                                  </span>
                                ))
                              ) : (
                                <span className="text-slate-500">None specified</span>
                              )}
                            </dd>
                          </div>
                          {item.notes && (
                            <div className="col-span-2">
                              <dt className="text-[11px] text-slate-500">MPO Notes</dt>
                              <dd className="mt-1 rounded-md border border-slate-200 bg-white px-2.5 py-2 text-slate-700">
                                {item.notes}
                              </dd>
                            </div>
                          )}
                        </dl>
                      </section>

                      {/* 3. GPS & Photo Proof */}
                      <section className="space-y-3 rounded-lg border border-slate-200 bg-[#F8FAFC] p-4">
                        <h3 className="flex items-center gap-1.5 border-b border-slate-200 pb-2 text-xs font-semibold uppercase tracking-wider text-slate-600">
                          <Navigation className="h-3.5 w-3.5 text-blue-600" />
                          <span>GPS & Photo Proof</span>
                        </h3>

                        <dl className="space-y-2 text-xs">
                          <div>
                            <dt className="text-[11px] text-slate-500">GPS Location Name</dt>
                            <dd className="text-slate-800">
                              {item.gps_location_name || 'Not recorded'}
                            </dd>
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <dt className="text-[11px] text-slate-500">Accuracy</dt>
                              <dd className="font-semibold text-slate-800 tabular-nums">
                                {item.gps_accuracy !== null && item.gps_accuracy !== undefined
                                  ? `${item.gps_accuracy.toFixed(1)}m`
                                  : 'N/A'}
                              </dd>
                            </div>
                            <div>
                              <dt className="text-[11px] text-slate-500">Submitted</dt>
                              <dd className="text-slate-800">{item.created_at || 'N/A'}</dd>
                            </div>
                          </div>
                          <div>
                            <dt className="text-[11px] text-slate-500">Coordinates</dt>
                            <dd className="font-mono text-[11px] text-slate-700">
                              {formatCoordinates(item.latitude, item.longitude)}
                            </dd>
                          </div>
                          <div>
                            <dt className="text-[11px] text-slate-500">GPS Timestamp</dt>
                            <dd className="flex items-center gap-1 text-[11px] text-slate-700">
                              <Calendar className="h-3 w-3 text-slate-400" />
                              <span>{formatDateTime(item.gps_timestamp)}</span>
                            </dd>
                          </div>
                        </dl>

                        <div className="grid grid-cols-2 gap-3 pt-1">
                          <div>
                            <p className="mb-1 text-[11px] font-medium text-slate-600">
                              Nameplate / Signboard
                            </p>
                            {item.nameplate_photo_url ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setZoomPhoto({
                                    url: item.nameplate_photo_url!,
                                    title: `${item.doctor_name} — Nameplate Photo`,
                                    subtitle: item.chamber_name || item.chamber_address,
                                  })
                                }
                                className="group relative block h-24 w-full overflow-hidden rounded-lg border border-slate-200 bg-white transition-colors hover:border-blue-500"
                              >
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={item.nameplate_photo_url}
                                  alt={`${item.doctor_name} nameplate`}
                                  className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                                />
                                <span className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-1 bg-slate-900/75 py-0.5 text-[10px] font-medium text-white">
                                  <ZoomIn className="h-3 w-3 text-blue-300" />
                                  <span>Zoom</span>
                                </span>
                              </button>
                            ) : (
                              <div className="flex h-24 flex-col items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-400">
                                <ImageOff className="h-4 w-4" />
                                <span className="mt-1 text-[10px]">No photo</span>
                              </div>
                            )}
                          </div>

                          <div>
                            <p className="mb-1 text-[11px] font-medium text-slate-600">
                              Visiting Card / RX Pad
                            </p>
                            {item.visiting_card_photo_url ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setZoomPhoto({
                                    url: item.visiting_card_photo_url!,
                                    title: `${item.doctor_name} — Visiting Card / RX Pad`,
                                    subtitle: item.chamber_name || item.chamber_address,
                                  })
                                }
                                className="group relative block h-24 w-full overflow-hidden rounded-lg border border-slate-200 bg-white transition-colors hover:border-blue-500"
                              >
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={item.visiting_card_photo_url}
                                  alt={`${item.doctor_name} visiting card`}
                                  className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                                />
                                <span className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-1 bg-slate-900/75 py-0.5 text-[10px] font-medium text-white">
                                  <ZoomIn className="h-3 w-3 text-blue-300" />
                                  <span>Zoom</span>
                                </span>
                              </button>
                            ) : (
                              <div className="flex h-24 flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 bg-white text-slate-400">
                                <FileText className="h-4 w-4" />
                                <span className="mt-1 text-[10px]">Optional (Not provided)</span>
                              </div>
                            )}
                          </div>
                        </div>
                      </section>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Shared Photo Zoom Viewer */}
      <ImageZoomModal
        isOpen={zoomPhoto !== null}
        imageUrl={zoomPhoto?.url}
        title={zoomPhoto?.title ?? 'Photo'}
        subtitle={zoomPhoto?.subtitle}
        onClose={() => setZoomPhoto(null)}
      />

      {/* Reject Confirmation Modal with Mandatory Rejection Note */}
      {rejectTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => {
            if (processingKey === null) setRejectTarget(null);
          }}
        >
          <div
            className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-4">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  {rejectTarget.request_type === 'CHAMBER'
                    ? 'Reject Chamber Proposal'
                    : 'Reject Doctor Enlistment'}
                </h3>
                <p className="mt-1 text-xs text-slate-500">
                  {rejectTarget.doctor_name} (Phone: {rejectTarget.phone_number})
                </p>
              </div>
              <button
                type="button"
                disabled={processingKey !== null}
                onClick={() => setRejectTarget(null)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                aria-label="Close reject dialog"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmReject} className="mt-4 space-y-4">
              <div>
                <label
                  htmlFor="rejection-note"
                  className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-600"
                >
                  Rejection Note / Reason <span className="text-red-600">*</span>
                </label>
                <textarea
                  id="rejection-note"
                  rows={4}
                  value={rejectionNote}
                  onChange={(e) => setRejectionNote(e.target.value)}
                  disabled={processingKey !== null}
                  placeholder="e.g., Blurry nameplate photo, GPS accuracy mismatch, or duplicate chamber..."
                  className="w-full rounded-lg border border-slate-300 bg-white p-3 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-red-500 focus:ring-2 focus:ring-red-500/20"
                />
                {rejectError && (
                  <p className="mt-1.5 text-xs font-medium text-red-600">{rejectError}</p>
                )}
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  disabled={processingKey !== null}
                  onClick={() => setRejectTarget(null)}
                  className="h-9 rounded-lg border border-slate-300 bg-white px-4 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={processingKey !== null}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-red-600 px-4 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                >
                  {processingKey !== null && (
                    <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" />
                  )}
                  <span>Confirm Reject</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </DashboardShell>
  );
}

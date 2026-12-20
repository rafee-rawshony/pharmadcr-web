'use client';

import React, { useCallback, useEffect, useState } from 'react';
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
  MessageSquare,
  Navigation,
  Phone,
  Pill,
  Search,
  Stethoscope,
  User,
  Users,
  X,
  XCircle,
  ZoomIn,
} from 'lucide-react';
import { DateRangeFilter, DateRangeValue } from '@/components/DateRangeFilter';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { ImageZoomModal } from '@/components/ui/ImageZoomModal';
import { Toast, ToastState } from '@/components/ui/Toast';
import { ApiError, doctorsApi } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import {
  ApprovalCounts,
  ApprovalHistoryItem,
  ApprovalTypeFilter,
} from '@/types/dashboard';

type ActiveTabStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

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

// Doctor & Chamber Approvals workspace with Pending, Approved, and Rejected tabs, date range filter, and decision notes
export default function DoctorApprovalsPage() {
  const { isAuthenticated, isLoading: authLoading } = useAuth();

  const [activeTab, setActiveTab] = useState<ActiveTabStatus>('PENDING');
  const [typeFilter, setTypeFilter] = useState<ApprovalTypeFilter>('ALL');
  const [dateRange, setDateRange] = useState<DateRangeValue>({
    fromDate: '',
    toDate: '',
  });
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  const [items, setItems] = useState<ApprovalHistoryItem[]>([]);
  const [counts, setCounts] = useState<ApprovalCounts>({
    pending: 0,
    approved: 0,
    rejected: 0,
  });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [collapsedKeys, setCollapsedKeys] = useState<Record<string, boolean>>({});
  const [processingKey, setProcessingKey] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);

  // Photo zoom modal
  const [zoomPhoto, setZoomPhoto] = useState<{
    url: string;
    title: string;
    subtitle?: string;
  } | null>(null);

  // Approve confirmation modal with optional note
  const [approveTarget, setApproveTarget] = useState<ApprovalHistoryItem | null>(null);
  const [approvalNote, setApprovalNote] = useState('');

  // Reject confirmation modal with mandatory reason
  const [rejectTarget, setRejectTarget] = useState<ApprovalHistoryItem | null>(null);
  const [rejectionNote, setRejectionNote] = useState('');
  const [rejectError, setRejectError] = useState<string | null>(null);

  // Debounce search input to prevent unnecessary requests while typing
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const showToast = useCallback((type: 'success' | 'error', message: string) => {
    setToast({ id: Date.now(), type, message });
  }, []);

  const notifySidebarPendingUpdated = () => {
    window.dispatchEvent(new Event('pharmadcr:pending-updated'));
  };

  const fetchApprovals = useCallback(
    async (isManualRefresh = false) => {
      if (isManualRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);

      try {
        const res = await doctorsApi.getApprovals({
          status: activeTab,
          type: typeFilter,
          from_date: dateRange.fromDate || undefined,
          to_date: dateRange.toDate || undefined,
          search: debouncedSearch || undefined,
        });
        setItems(res.items);
        setCounts(res.counts);
        notifySidebarPendingUpdated();
      } catch (err) {
        const msg =
          err instanceof ApiError || err instanceof Error
            ? err.message
            : 'Failed to load approvals data.';
        setError(msg);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [activeTab, typeFilter, dateRange.fromDate, dateRange.toDate, debouncedSearch],
  );

  useEffect(() => {
    if (authLoading || !isAuthenticated) return;
    void fetchApprovals(false);
  }, [authLoading, isAuthenticated, fetchApprovals]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || processingKey !== null || zoomPhoto !== null) return;
      if (rejectTarget) setRejectTarget(null);
      if (approveTarget) setApproveTarget(null);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [rejectTarget, approveTarget, processingKey, zoomPhoto]);

  const toggleDetails = (key: string) => {
    setCollapsedKeys((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const openApproveModal = (item: ApprovalHistoryItem) => {
    setApproveTarget(item);
    setApprovalNote('');
  };

  const handleConfirmApprove = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!approveTarget) return;

    const trimmedNote = approvalNote.trim();
    const entityType = approveTarget.request_type === 'ADD_CHAMBER' ? 'CHAMBER' : 'DOCTOR';
    setProcessingKey(approveTarget.key);

    try {
      await doctorsApi.verifyDoctor({
        doctor_id: approveTarget.doctor_id,
        chamber_id: approveTarget.chamber_id ?? undefined,
        entity_type: entityType,
        action: 'APPROVED',
        approval_note: trimmedNote || undefined,
      });
      await fetchApprovals(true);
      showToast(
        'success',
        approveTarget.request_type === 'ADD_CHAMBER'
          ? `Additional chamber for ${approveTarget.full_name} approved.`
          : `${approveTarget.full_name} enlistment approved.`,
      );
      setApproveTarget(null);
      setApprovalNote('');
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

  const openRejectModal = (item: ApprovalHistoryItem) => {
    setRejectTarget(item);
    setRejectionNote('');
    setRejectError(null);
  };

  const handleConfirmReject = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!rejectTarget) return;

    const trimmedNote = rejectionNote.trim();
    if (!trimmedNote) {
      setRejectError('Please provide a rejection reason explaining why.');
      return;
    }

    setRejectError(null);
    const entityType = rejectTarget.request_type === 'ADD_CHAMBER' ? 'CHAMBER' : 'DOCTOR';
    setProcessingKey(rejectTarget.key);

    try {
      await doctorsApi.verifyDoctor({
        doctor_id: rejectTarget.doctor_id,
        chamber_id: rejectTarget.chamber_id ?? undefined,
        entity_type: entityType,
        action: 'REJECTED',
        comment: trimmedNote,
        rejection_comment: trimmedNote,
        rejection_reason: trimmedNote,
      });
      await fetchApprovals(true);
      showToast(
        'success',
        rejectTarget.request_type === 'ADD_CHAMBER'
          ? `Chamber proposal for ${rejectTarget.full_name} was rejected.`
          : `${rejectTarget.full_name} enlistment was rejected.`,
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

  const hasActiveFilters = Boolean(
    debouncedSearch || typeFilter !== 'ALL' || dateRange.fromDate || dateRange.toDate,
  );

  return (
    <DashboardShell
      title="Doctor & Chamber Approvals"
      subtitle="Verify pending submissions and audit approved or rejected doctor and chamber decisions"
      onRefresh={() => void fetchApprovals(true)}
      isRefreshing={refreshing || loading}
    >
      <div className="space-y-5">
        {/* Status Tabs + Unified Filters */}
        <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          {/* Segmented Status Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3.5">
            <div className="inline-flex flex-wrap rounded-lg border border-slate-200 bg-slate-50 p-1">
              {(
                [
                  {
                    id: 'PENDING' as const,
                    label: 'Pending',
                    count: counts.pending,
                    badgeClass:
                      activeTab === 'PENDING'
                        ? 'bg-amber-400/20 text-white'
                        : 'bg-amber-100 text-amber-800',
                  },
                  {
                    id: 'APPROVED' as const,
                    label: 'Approved',
                    count: counts.approved,
                    badgeClass:
                      activeTab === 'APPROVED'
                        ? 'bg-white/20 text-white'
                        : 'bg-emerald-100 text-emerald-800',
                  },
                  {
                    id: 'REJECTED' as const,
                    label: 'Rejected',
                    count: counts.rejected,
                    badgeClass:
                      activeTab === 'REJECTED'
                        ? 'bg-white/20 text-white'
                        : 'bg-red-100 text-red-700',
                  },
                ]
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-2 rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                    activeTab === tab.id
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${tab.badgeClass}`}
                  >
                    {tab.count}
                  </span>
                </button>
              ))}
            </div>

            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-1">
              {(
                [
                  { id: 'ALL', label: 'All Types' },
                  { id: 'NEW_DOCTOR', label: 'New Doctor' },
                  { id: 'ADD_CHAMBER', label: 'Add Chamber' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTypeFilter(t.id)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                    typeFilter === t.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {/* Search & Reusable Date Range Bar */}
          <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
            <div className="relative w-full xl:max-w-sm">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search doctor, phone, BMDC, chamber, or MPO..."
                className="h-10 w-full rounded-lg border border-slate-300 bg-white pl-10 pr-8 text-sm text-slate-900 placeholder:text-slate-400 outline-none transition-colors focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
              />
              {searchInput && (
                <button
                  type="button"
                  onClick={() => setSearchInput('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-700"
                  aria-label="Clear search"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <DateRangeFilter
              value={dateRange}
              defaultPreset="ALL_TIME"
              allowAllTime
              onChange={setDateRange}
            />
          </div>
        </div>

        {/* Content States */}
        {loading && items.length === 0 ? (
          <div className="space-y-4">
            {Array.from({ length: 3 }).map((_, idx) => (
              <div
                key={idx}
                className="h-44 animate-pulse rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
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
                    Could not load approvals list
                  </h2>
                  <p className="mt-1 text-sm text-slate-600">{error}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void fetchApprovals(false)}
                className="inline-flex h-9 shrink-0 items-center rounded-lg bg-blue-600 px-4 text-sm font-medium text-white hover:bg-blue-700"
              >
                Retry
              </button>
            </div>
          </div>
        ) : items.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white px-6 py-14 text-center shadow-sm">
            <div className="flex h-12 w-12 items-center justify-center rounded-full border border-emerald-200 bg-emerald-50 text-emerald-600">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <h2 className="mt-4 text-base font-semibold text-slate-900">
              {hasActiveFilters
                ? `No ${activeTab.toLowerCase()} proposals match the current filters`
                : `No ${activeTab.toLowerCase()} proposals`}
            </h2>
            <p className="mt-1 max-w-md text-sm text-slate-500">
              {hasActiveFilters
                ? 'Try switching the date range to All Time, clearing search, or checking another tab.'
                : activeTab === 'PENDING'
                  ? 'All submitted doctor and chamber proposals have been reviewed.'
                  : `No doctor or chamber proposals are marked as ${activeTab.toLowerCase()} yet.`}
            </p>
          </div>
        ) : activeTab === 'PENDING' ? (
          /* ================= PENDING TAB: Full Expandable Inspection Cards ================= */
          <div className="space-y-4">
            {items.map((item) => {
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
                          {item.full_name}
                        </h2>
                        <span
                          className={`rounded border px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${
                            item.request_type === 'ADD_CHAMBER'
                              ? 'border-indigo-200 bg-indigo-50 text-indigo-700'
                              : 'border-amber-200 bg-amber-50 text-amber-700'
                          }`}
                        >
                          {item.request_type === 'ADD_CHAMBER' ? 'Add Chamber' : 'New Doctor'}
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
                            By {item.submitted_by_name || 'MPO'}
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
                        onClick={() => openApproveModal(item)}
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
                            <dd className="font-semibold text-slate-900">{item.full_name}</dd>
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
                              <dd className="text-slate-800">{formatDateTime(item.created_at)}</dd>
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
                            {item.nameplate_image_url ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setZoomPhoto({
                                    url: item.nameplate_image_url!,
                                    title: `${item.full_name} — Nameplate Photo`,
                                    subtitle: item.chamber_name || item.chamber_address,
                                  })
                                }
                                className="group relative block h-24 w-full overflow-hidden rounded-lg border border-slate-200 bg-white transition-colors hover:border-blue-500"
                              >
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={item.nameplate_image_url}
                                  alt={`${item.full_name} nameplate`}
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
                                    title: `${item.full_name} — Visiting Card / RX Pad`,
                                    subtitle: item.chamber_name || item.chamber_address,
                                  })
                                }
                                className="group relative block h-24 w-full overflow-hidden rounded-lg border border-slate-200 bg-white transition-colors hover:border-blue-500"
                              >
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={item.visiting_card_photo_url}
                                  alt={`${item.full_name} visiting card`}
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
        ) : (
          /* ================= APPROVED / REJECTED TABS: Scannable History Table & Cards ================= */
          <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            {/* Desktop Table */}
            <div className="hidden overflow-x-auto lg:block">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                    <th className="px-4 py-3">Doctor &amp; Type</th>
                    <th className="px-4 py-3">Degree &amp; Specialty</th>
                    <th className="px-4 py-3">Chamber &amp; Territory</th>
                    <th className="px-4 py-3">Submitted By</th>
                    <th className="px-4 py-3">Photos</th>
                    <th className="px-4 py-3">Review &amp; Decision Note</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 align-top">
                  {items.map((item) => {
                    const isRejected = item.status === 'REJECTED';

                    return (
                      <tr key={item.key} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="font-semibold text-slate-900">{item.full_name}</p>
                            <span
                              className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                                item.request_type === 'ADD_CHAMBER'
                                  ? 'border-indigo-200 bg-indigo-50 text-indigo-700'
                                  : 'border-slate-200 bg-slate-100 text-slate-700'
                              }`}
                            >
                              {item.request_type === 'ADD_CHAMBER' ? 'Add Chamber' : 'New Doctor'}
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-slate-600">{item.phone_number}</p>
                          <p className="text-[11px] text-slate-500">
                            BMDC: {item.bmdc_reg_no || 'N/A'}
                          </p>
                        </td>

                        <td className="px-4 py-3.5">
                          <p className="text-xs font-medium text-slate-800">{item.degree}</p>
                          <p className="mt-0.5 text-xs text-slate-500">{item.specialty}</p>
                        </td>

                        <td className="px-4 py-3.5">
                          <p className="text-xs font-medium text-slate-800">
                            {item.chamber_name || 'Chamber'}
                          </p>
                          <p className="mt-0.5 max-w-xs text-xs text-slate-500">
                            {item.chamber_address}
                          </p>
                          {item.territory_name && (
                            <p className="mt-1 inline-flex items-center gap-1 text-[11px] text-slate-600">
                              <MapPin className="h-3 w-3 text-slate-400" />
                              <span>{item.territory_name}</span>
                            </p>
                          )}
                        </td>

                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <p className="text-xs font-medium text-slate-800">
                            {item.submitted_by_name || 'MPO'}
                          </p>
                          <p className="mt-0.5 text-[11px] text-slate-500">
                            {formatDateTime(item.created_at)}
                          </p>
                        </td>

                        <td className="px-4 py-3.5">
                          <div className="flex items-center gap-2">
                            {item.nameplate_image_url ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setZoomPhoto({
                                    url: item.nameplate_image_url!,
                                    title: `${item.full_name} — Nameplate Photo`,
                                    subtitle: item.chamber_name || item.chamber_address,
                                  })
                                }
                                className="group relative h-11 w-14 overflow-hidden rounded-md border border-slate-200 bg-slate-100 hover:border-blue-500"
                                title="Zoom Nameplate Photo"
                              >
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={item.nameplate_image_url}
                                  alt="Nameplate thumbnail"
                                  className="h-full w-full object-cover"
                                />
                                <span className="absolute inset-x-0 bottom-0 bg-slate-900/70 py-0.5 text-center text-[9px] font-medium text-white">
                                  Sign
                                </span>
                              </button>
                            ) : null}

                            {item.visiting_card_photo_url ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setZoomPhoto({
                                    url: item.visiting_card_photo_url!,
                                    title: `${item.full_name} — Visiting Card / RX Pad`,
                                    subtitle: item.chamber_name || item.chamber_address,
                                  })
                                }
                                className="group relative h-11 w-14 overflow-hidden rounded-md border border-slate-200 bg-slate-100 hover:border-blue-500"
                                title="Zoom Visiting Card Photo"
                              >
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={item.visiting_card_photo_url}
                                  alt="Visiting card thumbnail"
                                  className="h-full w-full object-cover"
                                />
                                <span className="absolute inset-x-0 bottom-0 bg-slate-900/70 py-0.5 text-center text-[9px] font-medium text-white">
                                  Card
                                </span>
                              </button>
                            ) : null}

                            {!item.nameplate_image_url && !item.visiting_card_photo_url && (
                              <span className="text-xs text-slate-400">No photos</span>
                            )}
                          </div>
                        </td>

                        <td className="px-4 py-3.5">
                          <div className="space-y-1.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <span
                                className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-semibold uppercase ${
                                  isRejected
                                    ? 'border-red-200 bg-red-50 text-red-700'
                                    : 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                }`}
                              >
                                {isRejected ? (
                                  <XCircle className="h-3 w-3" />
                                ) : (
                                  <CheckCircle2 className="h-3 w-3" />
                                )}
                                <span>{isRejected ? 'Rejected' : 'Approved'}</span>
                              </span>
                            </div>

                            <p className="text-xs text-slate-700">
                              <span className="text-slate-500">Reviewed by: </span>
                              <span className="font-medium text-slate-900">
                                {item.reviewed_by_name || 'Auto-approved / System'}
                              </span>
                            </p>
                            <p className="text-[11px] text-slate-500">
                              {formatDateTime(item.reviewed_at)}
                            </p>

                            {item.decision_note && (
                              <div
                                className={`mt-1.5 max-w-xs rounded-md border px-2.5 py-1.5 text-xs ${
                                  isRejected
                                    ? 'border-red-200 bg-red-50/70 text-red-800'
                                    : 'border-emerald-200 bg-emerald-50/60 text-emerald-800'
                                }`}
                              >
                                <span className="font-semibold">
                                  {isRejected ? 'Rejection Reason: ' : 'Approval Note: '}
                                </span>
                                <span>{item.decision_note}</span>
                              </div>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile & Tablet History Cards */}
            <div className="divide-y divide-slate-200 lg:hidden">
              {items.map((item) => {
                const isRejected = item.status === 'REJECTED';

                return (
                  <div key={item.key} className="space-y-3 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <h3 className="text-sm font-semibold text-slate-900">
                            {item.full_name}
                          </h3>
                          <span
                            className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                              item.request_type === 'ADD_CHAMBER'
                                ? 'border-indigo-200 bg-indigo-50 text-indigo-700'
                                : 'border-slate-200 bg-slate-100 text-slate-700'
                            }`}
                          >
                            {item.request_type === 'ADD_CHAMBER' ? 'Add Chamber' : 'New Doctor'}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs text-slate-600">
                          {item.degree} · {item.specialty}
                        </p>
                      </div>

                      <span
                        className={`inline-flex shrink-0 items-center gap-1 rounded border px-2 py-0.5 text-[10px] font-semibold uppercase ${
                          isRejected
                            ? 'border-red-200 bg-red-50 text-red-700'
                            : 'border-emerald-200 bg-emerald-50 text-emerald-700'
                        }`}
                      >
                        {isRejected ? 'Rejected' : 'Approved'}
                      </span>
                    </div>

                    <div className="space-y-1 text-xs text-slate-600">
                      <p>
                        {item.chamber_name ? `${item.chamber_name} · ` : ''}
                        {item.chamber_address}
                        {item.territory_name ? ` (${item.territory_name})` : ''}
                      </p>
                      <p>
                        Submitted by <span className="font-medium text-slate-800">{item.submitted_by_name || 'MPO'}</span>
                      </p>
                      <p>
                        Reviewed by{' '}
                        <span className="font-medium text-slate-800">
                          {item.reviewed_by_name || 'Auto-approved / System'}
                        </span>{' '}
                        · {formatDateTime(item.reviewed_at)}
                      </p>
                    </div>

                    {item.decision_note && (
                      <div
                        className={`rounded-md border px-2.5 py-2 text-xs ${
                          isRejected
                            ? 'border-red-200 bg-red-50/70 text-red-800'
                            : 'border-emerald-200 bg-emerald-50/60 text-emerald-800'
                        }`}
                      >
                        <span className="font-semibold">
                          {isRejected ? 'Rejection Reason: ' : 'Approval Note: '}
                        </span>
                        <span>{item.decision_note}</span>
                      </div>
                    )}

                    {(item.nameplate_image_url || item.visiting_card_photo_url) && (
                      <div className="flex flex-wrap gap-2">
                        {item.nameplate_image_url && (
                          <button
                            type="button"
                            onClick={() =>
                              setZoomPhoto({
                                url: item.nameplate_image_url!,
                                title: `${item.full_name} — Nameplate Photo`,
                                subtitle: item.chamber_name || item.chamber_address,
                              })
                            }
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-blue-400"
                          >
                            <ZoomIn className="h-3 w-3 text-blue-600" />
                            <span>Nameplate</span>
                          </button>
                        )}
                        {item.visiting_card_photo_url && (
                          <button
                            type="button"
                            onClick={() =>
                              setZoomPhoto({
                                url: item.visiting_card_photo_url!,
                                title: `${item.full_name} — Visiting Card / RX Pad`,
                                subtitle: item.chamber_name || item.chamber_address,
                              })
                            }
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-blue-400"
                          >
                            <ZoomIn className="h-3 w-3 text-blue-600" />
                            <span>Visiting Card</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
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

      {/* Approve Confirmation Modal with Optional Approval Note */}
      {approveTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => {
            if (processingKey === null) setApproveTarget(null);
          }}
        >
          <div
            className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-4">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  {approveTarget.request_type === 'ADD_CHAMBER'
                    ? 'Approve Chamber Proposal'
                    : 'Approve Doctor Enlistment'}
                </h3>
                <p className="mt-1 text-xs text-slate-500">
                  {approveTarget.full_name} · {approveTarget.chamber_name || approveTarget.chamber_address}
                </p>
              </div>
              <button
                type="button"
                disabled={processingKey !== null}
                onClick={() => setApproveTarget(null)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                aria-label="Close approve dialog"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmApprove} className="mt-4 space-y-4">
              <div>
                <label
                  htmlFor="approval-note"
                  className="mb-1.5 flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-slate-600"
                >
                  <MessageSquare className="h-3.5 w-3.5 text-slate-400" />
                  <span>Approval Note (Optional)</span>
                </label>
                <textarea
                  id="approval-note"
                  rows={3}
                  value={approvalNote}
                  onChange={(e) => setApprovalNote(e.target.value)}
                  disabled={processingKey !== null}
                  placeholder="Optional verification note (e.g., Verified BMDC & chamber signboard)..."
                  className="w-full rounded-lg border border-slate-300 bg-white p-3 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  disabled={processingKey !== null}
                  onClick={() => setApproveTarget(null)}
                  className="h-9 rounded-lg border border-slate-300 bg-white px-4 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={processingKey !== null}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-emerald-600 px-4 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  {processingKey !== null && (
                    <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" />
                  )}
                  <Check className="h-3.5 w-3.5" />
                  <span>Confirm Approve</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reject Confirmation Modal with Mandatory Rejection Reason */}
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
                  {rejectTarget.request_type === 'ADD_CHAMBER'
                    ? 'Reject Chamber Proposal'
                    : 'Reject Doctor Enlistment'}
                </h3>
                <p className="mt-1 text-xs text-slate-500">
                  {rejectTarget.full_name} (Phone: {rejectTarget.phone_number})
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
                  Rejection Reason <span className="text-red-600">*</span>
                </label>
                <textarea
                  id="rejection-note"
                  rows={4}
                  value={rejectionNote}
                  onChange={(e) => {
                    setRejectionNote(e.target.value);
                    if (rejectError) setRejectError(null);
                  }}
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

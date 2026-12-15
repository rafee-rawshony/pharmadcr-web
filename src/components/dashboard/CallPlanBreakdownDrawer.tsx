'use client';

import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  Eye,
  FileText,
  MapPin,
  MessageSquare,
  Navigation,
  Stethoscope,
} from 'lucide-react';
import { PrescriptionViewerModal } from '@/components/dashboard/PrescriptionViewerModal';
import {
  CallPlanPeriod,
  MpoChamberBreakdown,
  MpoChamberProgress,
  VisitedChamber,
} from '@/types/dashboard';

const PERIOD_OPTIONS: { value: CallPlanPeriod; label: string }[] = [
  { value: 'all', label: 'All Time' },
  { value: 'today', label: 'Today' },
  { value: 'week', label: 'This Week' },
  { value: 'month', label: 'This Month' },
];

function formatVisitDate(rawDate: string): string {
  if (!rawDate) return 'Date N/A';
  const parsed = new Date(rawDate);
  if (Number.isNaN(parsed.getTime())) return rawDate;
  return parsed.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

interface CallPlanBreakdownDrawerProps {
  selectedMpo: MpoChamberProgress | null;
  breakdown: MpoChamberBreakdown | null;
  loading: boolean;
  error: string | null;
  activeTab: 'PENDING' | 'VISITED';
  onTabChange: (tab: 'PENDING' | 'VISITED') => void;
  period: CallPlanPeriod;
  onPeriodChange: (period: CallPlanPeriod) => void;
  onRetry: () => void;
  onClose: () => void;
  backLabel?: string;
}

// Full-page Call Plan detail view showing pending chambers and persistent visited history
export function CallPlanBreakdownDrawer({
  selectedMpo,
  breakdown,
  loading,
  error,
  activeTab,
  onTabChange,
  period,
  onPeriodChange,
  onRetry,
  onClose,
  backLabel = 'Back to List',
}: CallPlanBreakdownDrawerProps) {
  const [viewerState, setViewerState] = useState<{
    visit: VisitedChamber;
    initialIndex: number;
  } | null>(null);

  useEffect(() => {
    setViewerState(null);
  }, [selectedMpo?.mpo_id]);

  useEffect(() => {
    if (!selectedMpo || viewerState) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedMpo, viewerState, onClose]);

  if (!selectedMpo) return null;

  const pendingCount =
    breakdown?.not_visited_chambers.length ?? selectedMpo.pending_chambers;
  const visitedCount =
    breakdown?.visited_chambers.length ?? selectedMpo.completed_calls;
  const totalAssigned =
    breakdown?.summary?.total_assigned ??
    Math.max(selectedMpo.assigned_calls, pendingCount + visitedCount);
  const shownRxCount = breakdown
    ? breakdown.visited_chambers.reduce(
        (sum, visit) => sum + Number(visit.prescription_count || 0),
        0,
      )
    : selectedMpo.prescription_count;

  return (
    <div className="space-y-5">
      {/* Top MPO Header & Summary Bar */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0 space-y-2">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900"
            >
              <ArrowLeft className="h-3.5 w-3.5 text-slate-500" />
              <span>{backLabel}</span>
            </button>

            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="text-lg font-semibold text-slate-900 sm:text-xl">
                  {breakdown?.mpo_name || selectedMpo.full_name}
                </h2>
                {selectedMpo.username && (
                  <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-medium text-slate-600">
                    @{selectedMpo.username}
                  </span>
                )}
              </div>
              <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-500">
                <MapPin className="h-3.5 w-3.5 text-slate-400" />
                <span>{breakdown?.territory_name || selectedMpo.territory_name}</span>
              </p>
            </div>
          </div>

          {/* Summary Metrics */}
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5">
              <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                Assigned
              </p>
              <p className="mt-0.5 text-lg font-semibold text-slate-900 tabular-nums">
                {totalAssigned.toLocaleString()}
              </p>
            </div>

            <div className="rounded-lg border border-amber-200 bg-amber-50/70 px-3.5 py-2.5">
              <p className="text-[11px] font-medium uppercase tracking-wider text-amber-700">
                Pending
              </p>
              <p className="mt-0.5 text-lg font-semibold text-amber-800 tabular-nums">
                {pendingCount.toLocaleString()}
              </p>
            </div>

            <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5">
              <p className="text-[11px] font-medium uppercase tracking-wider text-emerald-700">
                Visited
              </p>
              <p className="mt-0.5 text-lg font-semibold text-emerald-800 tabular-nums">
                {visitedCount.toLocaleString()}
              </p>
            </div>

            <div className="rounded-lg border border-blue-200 bg-blue-50/70 px-3.5 py-2.5">
              <p className="text-[11px] font-medium uppercase tracking-wider text-blue-700">
                Rx Captures
              </p>
              <p className="mt-0.5 text-lg font-semibold text-blue-800 tabular-nums">
                {shownRxCount.toLocaleString()}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Main Full-Width Call Plan Tabs & Chambers Container */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        {/* Tabs: Pending Chambers & Visited Chambers */}
        <div className="grid grid-cols-2 border-b border-slate-200 bg-slate-50 px-5 pt-3">
          <button
            type="button"
            onClick={() => onTabChange('PENDING')}
            className={`flex items-center justify-center gap-2 border-b-2 pb-3 text-xs font-semibold transition-colors sm:text-sm ${
              activeTab === 'PENDING'
                ? 'border-amber-600 text-slate-900'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Clock className="h-4 w-4 text-amber-600" />
            <span>Pending Chambers</span>
            <span className="rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[11px] text-amber-700 tabular-nums">
              {pendingCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onTabChange('VISITED')}
            className={`flex items-center justify-center gap-2 border-b-2 pb-3 text-xs font-semibold transition-colors sm:text-sm ${
              activeTab === 'VISITED'
                ? 'border-emerald-600 text-slate-900'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            <span>Visited Chambers</span>
            <span className="rounded border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[11px] text-emerald-700 tabular-nums">
              {visitedCount}
            </span>
          </button>
        </div>

        {/* Visited Chambers Period Filter Bar (matches light corporate UI) */}
        {activeTab === 'VISITED' && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/70 px-5 py-3">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Visit History
            </span>
            <div
              className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-slate-200 bg-white p-1"
              role="group"
              aria-label="Filter visited chambers by period"
            >
              {PERIOD_OPTIONS.map((option) => {
                const isActive = period === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => {
                      if (option.value !== period) {
                        onPeriodChange(option.value);
                      }
                    }}
                    disabled={loading}
                    className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                      isActive
                        ? 'bg-blue-600 text-white shadow-sm'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    } disabled:opacity-60`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Chambers Content Area */}
        <div className="bg-[#F8FAFC] p-5">
          {loading ? (
            <div className="grid grid-cols-1 gap-4 animate-pulse lg:grid-cols-2">
              {Array.from({ length: 4 }).map((_, idx) => (
                <div
                  key={idx}
                  className="h-28 rounded-xl border border-slate-200 bg-white"
                />
              ))}
            </div>
          ) : error ? (
            <div className="rounded-xl border border-red-200 bg-white p-6 text-center shadow-sm">
              <AlertTriangle className="mx-auto h-6 w-6 text-red-600" />
              <p className="mt-2 text-sm font-medium text-slate-900">
                Could not load Call Plan details
              </p>
              <p className="mt-1 text-xs text-slate-600">{error}</p>
              <button
                type="button"
                onClick={onRetry}
                className="mt-4 inline-flex h-8 items-center rounded-lg bg-blue-600 px-3.5 text-xs font-medium text-white hover:bg-blue-700"
              >
                Retry
              </button>
            </div>
          ) : activeTab === 'PENDING' ? (
            (breakdown?.not_visited_chambers.length ?? 0) === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white py-12 text-center">
                <CheckCircle2 className="h-8 w-8 text-emerald-600" />
                <p className="mt-3 text-sm font-medium text-slate-900">
                  All Call Plan chambers completed
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  This MPO has no pending chambers left in the active Call Plan.
                </p>
              </div>
            ) : (
              <ul className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                {breakdown?.not_visited_chambers.map((item, idx) => (
                  <li
                    key={item.plan_id ?? `${item.doctor_id}-${idx}`}
                    className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-slate-900">
                          {item.doctor_name}
                        </p>
                        {(item.degree || item.specialty) && (
                          <p className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-600">
                            <Stethoscope className="h-3.5 w-3.5 text-slate-400" />
                            <span>
                              {[item.degree, item.specialty]
                                .filter(Boolean)
                                .join(' · ')}
                            </span>
                          </p>
                        )}
                      </div>
                      <span className="shrink-0 rounded border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold uppercase text-amber-700">
                        {item.status || 'PENDING'}
                      </span>
                    </div>

                    <p className="mt-3 flex items-start gap-1.5 text-xs text-slate-600">
                      <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                      <span>
                        {item.chamber_name ? `${item.chamber_name} — ` : ''}
                        {item.chamber_address}
                      </span>
                    </p>

                    {item.planned_date && (
                      <p className="mt-2 flex items-center gap-1.5 text-[11px] text-slate-500">
                        <Calendar className="h-3.5 w-3.5 text-slate-400" />
                        <span>Planned: {item.planned_date}</span>
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            )
          ) : (breakdown?.visited_chambers.length ?? 0) === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white py-12 text-center">
              <Building2 className="h-8 w-8 text-slate-400" />
              <p className="mt-3 text-sm font-medium text-slate-800">
                {period === 'all'
                  ? 'No visited chambers yet'
                  : 'No visited chambers in this period'}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Completed Doctor Calls will appear here once synced.
              </p>
            </div>
          ) : (
            <ul className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {breakdown?.visited_chambers.map((visit, idx) => {
                const shiftLabel = visit.visit_shift || visit.shift || 'MORNING';
                const isMorning = shiftLabel === 'MORNING';
                return (
                  <li
                    key={visit.visit_id || `${visit.doctor_id}-${idx}`}
                    className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-slate-900">
                          {visit.doctor_name}
                        </p>
                        {(visit.chamber_name || visit.chamber_address) && (
                          <p className="mt-0.5 text-xs text-slate-500">
                            {[visit.chamber_name, visit.chamber_address]
                              .filter(Boolean)
                              .join(' — ')}
                          </p>
                        )}
                      </div>

                      <span
                        className={`rounded border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                          isMorning
                            ? 'border-blue-200 bg-blue-50 text-blue-700'
                            : 'border-amber-200 bg-amber-50 text-amber-700'
                        }`}
                      >
                        {shiftLabel}
                      </span>
                    </div>

                    <div className="mt-3 grid grid-cols-1 gap-2 border-t border-slate-200 pt-3 text-xs sm:grid-cols-3">
                      <div className="flex items-center gap-1.5 text-slate-600">
                        <Calendar className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                        <span>{formatVisitDate(visit.visit_date)}</span>
                      </div>

                      <div className="flex items-center gap-1.5 text-slate-600 tabular-nums">
                        <Navigation className="h-3.5 w-3.5 shrink-0 text-blue-600" />
                        <span>
                          {visit.distance_meters !== null &&
                          visit.distance_meters !== undefined
                            ? `${Math.round(visit.distance_meters)} m GPS`
                            : 'GPS N/A'}
                        </span>
                      </div>

                      <div className="flex items-center justify-start sm:justify-end">
                        <span className="inline-flex items-center gap-1.5 rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700 tabular-nums">
                          <FileText className="h-3.5 w-3.5 shrink-0" />
                          <span>Rx: {visit.prescription_count}</span>
                        </span>
                      </div>
                    </div>

                    {visit.prescriptions.length > 0 && (
                      <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50/80 p-3">
                        <div className="mb-2 flex items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                            Submitted Prescriptions
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setViewerState({ visit, initialIndex: 0 })
                            }
                            className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-blue-700 transition-colors hover:border-blue-300 hover:bg-blue-50"
                          >
                            <Eye className="h-3 w-3" />
                            <span>View Rx ({visit.prescriptions.length})</span>
                          </button>
                        </div>

                        <div className="flex flex-wrap gap-2">
                          {visit.prescriptions.map((rx, rxIdx) => {
                            const primaryMed = rx.medicines[0]?.brand_name;
                            return (
                              <button
                                key={rx.prescription_id}
                                type="button"
                                onClick={() =>
                                  setViewerState({ visit, initialIndex: rxIdx })
                                }
                                className="group inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white p-1.5 pr-2.5 text-left transition-colors hover:border-blue-300 hover:bg-blue-50/60"
                              >
                                {rx.image_url ? (
                                  /* eslint-disable-next-line @next/next/no-img-element */
                                  <img
                                    src={rx.image_url}
                                    alt={`Rx ${rxIdx + 1} preview`}
                                    className="h-8 w-8 shrink-0 rounded border border-slate-200 object-cover"
                                  />
                                ) : (
                                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded border border-slate-200 bg-slate-100 text-slate-500">
                                    <FileText className="h-3.5 w-3.5" />
                                  </span>
                                )}
                                <div className="min-w-0">
                                  <p className="text-xs font-semibold text-slate-800 group-hover:text-blue-700">
                                    Rx #{rxIdx + 1}
                                  </p>
                                  <p className="max-w-[140px] truncate text-[11px] text-slate-500">
                                    {primaryMed ||
                                      rx.pharmacy_name ||
                                      `${rx.medicines.length} medicine(s)`}
                                  </p>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {visit.remarks && (
                      <div className="mt-2.5 flex items-start gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">
                        <MessageSquare className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                        <span>{visit.remarks}</span>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>

      <PrescriptionViewerModal
        isOpen={viewerState !== null}
        prescriptions={viewerState?.visit.prescriptions ?? []}
        initialIndex={viewerState?.initialIndex ?? 0}
        doctorName={viewerState?.visit.doctor_name ?? 'Doctor'}
        mpoName={breakdown?.mpo_name || selectedMpo.full_name}
        visitDate={viewerState?.visit.visit_date}
        onClose={() => setViewerState(null)}
      />
    </div>
  );
}

'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  AlertTriangle,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  FileText,
  Filter,
  MapPin,
  MessageSquare,
  Navigation,
  Search,
  Stethoscope,
  Users,
  X,
} from 'lucide-react';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { ApiError, dashboardApi } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { MpoChamberBreakdown, MpoChamberProgress } from '@/types/dashboard';

function getProgressPercent(completed: number, assigned: number): number {
  if (assigned <= 0) return 0;
  return Math.min(100, Math.round((completed / assigned) * 100));
}

function CallPlanProgressBar({
  completed,
  assigned,
}: {
  completed: number;
  assigned: number;
}) {
  const percent = getProgressPercent(completed, assigned);
  const isComplete = assigned > 0 && completed >= assigned;

  return (
    <div className="w-full min-w-[150px]">
      <div className="mb-1.5 flex items-center justify-between text-xs tabular-nums">
        <span className="font-medium text-slate-700">
          {completed} / {assigned}
        </span>
        <span
          className={
            isComplete ? 'font-semibold text-emerald-700' : 'text-slate-500'
          }
        >
          {percent}%
        </span>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
        <div
          className={`h-full rounded-full transition-all duration-300 ${
            isComplete ? 'bg-emerald-600' : 'bg-blue-600'
          }`}
          style={{ width: `${percent}%` }}
        />
      </div>
    </div>
  );
}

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

// MPO Call Plan progress list with Pending/Visited chamber breakdown drawer
function MpoProgressContent() {
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const searchParams = useSearchParams();
  const initialMpoIdParam = searchParams.get('mpoId');
  const initialMpoNameParam = searchParams.get('name');

  const [mpos, setMpos] = useState<MpoChamberProgress[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [territoryFilter, setTerritoryFilter] = useState('ALL');

  // Call Plan breakdown drawer state
  const [selectedMpo, setSelectedMpo] = useState<MpoChamberProgress | null>(null);
  const [breakdown, setBreakdown] = useState<MpoChamberBreakdown | null>(null);
  const [breakdownLoading, setBreakdownLoading] = useState(false);
  const [breakdownError, setBreakdownError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'PENDING' | 'VISITED'>('PENDING');
  const [autoOpenedFromQuery, setAutoOpenedFromQuery] = useState(false);

  const fetchMpoSummary = useCallback(async (isManualRefresh = false) => {
    if (isManualRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setError(null);

    try {
      const data = await dashboardApi.getManagerDashboard();
      setMpos(data.team_activity);
    } catch (err) {
      const msg =
        err instanceof ApiError || err instanceof Error
          ? err.message
          : 'Failed to load Call Plan progress summary.';
      setError(msg);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  const loadMpoCallPlan = useCallback(async (mpo: MpoChamberProgress) => {
    setSelectedMpo(mpo);
    setActiveTab('PENDING');
    setBreakdown(null);
    setBreakdownError(null);
    setBreakdownLoading(true);

    try {
      const result = await dashboardApi.getMpoCallPlan(mpo.mpo_id);
      setBreakdown(result);
    } catch (err) {
      const msg =
        err instanceof ApiError || err instanceof Error
          ? err.message
          : 'Failed to load Call Plan details.';
      setBreakdownError(msg);
    } finally {
      setBreakdownLoading(false);
    }
  }, []);

  useEffect(() => {
    if (authLoading || !isAuthenticated) return;
    void fetchMpoSummary(false);
  }, [authLoading, isAuthenticated, fetchMpoSummary]);

  // Auto-open drawer when navigated from Overview "Inspect Call Plan" link
  useEffect(() => {
    if (autoOpenedFromQuery || !initialMpoIdParam || loading) return;
    const numericId = Number(initialMpoIdParam);
    if (!Number.isFinite(numericId)) return;

    const matched = mpos.find((m) => m.mpo_id === numericId) ?? {
      mpo_id: numericId,
      full_name: initialMpoNameParam || `MPO #${numericId}`,
      territory_name: 'Assigned Territory',
      completed_calls: 0,
      assigned_calls: 0,
      visited_chambers: 0,
      assigned_chambers: 0,
      pending_chambers: 0,
      calls: 0,
      visit_count: 0,
      prescriptions: 0,
      prescription_count: 0,
    };

    setAutoOpenedFromQuery(true);
    void loadMpoCallPlan(matched);
  }, [
    autoOpenedFromQuery,
    initialMpoIdParam,
    initialMpoNameParam,
    loading,
    mpos,
    loadMpoCallPlan,
  ]);

  // Close drawer on Escape key
  useEffect(() => {
    if (!selectedMpo) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setSelectedMpo(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedMpo]);

  const territories = useMemo(() => {
    const unique = new Set<string>();
    for (const mpo of mpos) {
      if (mpo.territory_name) unique.add(mpo.territory_name);
    }
    return Array.from(unique).sort((a, b) => a.localeCompare(b));
  }, [mpos]);

  const filteredMpos = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return mpos.filter((mpo) => {
      const matchesTerritory =
        territoryFilter === 'ALL' || mpo.territory_name === territoryFilter;
      if (!matchesTerritory) return false;
      if (!q) return true;
      return [mpo.full_name, mpo.username, mpo.territory_name]
        .filter(Boolean)
        .some((field) => String(field).toLowerCase().includes(q));
    });
  }, [mpos, searchQuery, territoryFilter]);

  const handleManualRefresh = () => {
    void fetchMpoSummary(true);
    if (selectedMpo) {
      void loadMpoCallPlan(selectedMpo);
    }
  };

  return (
    <DashboardShell
      title="Call Plan Progress"
      subtitle="Monitor subordinate MPO Call Plan completion, GPS distances, and Rx captures"
      onRefresh={handleManualRefresh}
      isRefreshing={refreshing || loading}
    >
      <div className="space-y-5">
        {/* Search and Territory Filter Bar */}
        <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-1 flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative w-full sm:max-w-xs">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search MPO by name..."
                className="h-10 w-full rounded-lg border border-slate-300 bg-white pl-10 pr-8 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                  aria-label="Clear search"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="relative w-full sm:w-56">
              <Filter className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <select
                value={territoryFilter}
                onChange={(e) => setTerritoryFilter(e.target.value)}
                aria-label="Filter by territory"
                className="h-10 w-full appearance-none rounded-lg border border-slate-300 bg-white pl-9 pr-8 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
              >
                <option value="ALL">All Territories</option>
                {territories.map((territory) => (
                  <option key={territory} value={territory}>
                    {territory}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <span className="self-start rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 tabular-nums sm:self-auto">
            {filteredMpos.length} MPO{filteredMpos.length === 1 ? '' : 's'}
          </span>
        </div>

        {/* Content */}
        {loading && mpos.length === 0 ? (
          <div className="h-80 animate-pulse rounded-xl border border-slate-200 bg-white shadow-sm" />
        ) : error && mpos.length === 0 ? (
          <div className="rounded-xl border border-red-200 bg-white p-6 shadow-sm">
            <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
              <div className="flex items-start gap-3">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">
                    Unable to load MPO Call Plan summary
                  </h2>
                  <p className="mt-1 text-sm text-slate-600">{error}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void fetchMpoSummary(false)}
                className="inline-flex h-9 shrink-0 items-center rounded-lg bg-blue-600 px-4 text-sm font-medium text-white hover:bg-blue-700"
              >
                Retry
              </button>
            </div>
          </div>
        ) : filteredMpos.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white px-6 py-14 text-center shadow-sm">
            <Users className="h-8 w-8 text-slate-400" />
            <p className="mt-3 text-sm font-medium text-slate-800">
              No MPOs match your current filters
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Adjust your search query or territory filter to inspect Call Plan progress.
            </p>
          </div>
        ) : (
          <section className="rounded-xl border border-slate-200 bg-white shadow-sm">
            {/* Desktop & Tablet Table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                    <th className="px-5 py-3">MPO</th>
                    <th className="px-4 py-3">Territory</th>
                    <th className="px-4 py-3">Completed / Assigned Calls</th>
                    <th className="px-4 py-3 text-right">Pending</th>
                    <th className="px-4 py-3 text-right">Doctor Calls</th>
                    <th className="px-4 py-3 text-right">Rx</th>
                    <th className="px-5 py-3 text-right">Call Plan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredMpos.map((mpo) => {
                    const isSelected = selectedMpo?.mpo_id === mpo.mpo_id;
                    return (
                      <tr
                        key={mpo.mpo_id}
                        onClick={() => void loadMpoCallPlan(mpo)}
                        className={`cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-blue-50/70'
                            : 'hover:bg-slate-50/80'
                        }`}
                      >
                        <td className="px-5 py-3.5">
                          <p className="font-medium text-slate-900">{mpo.full_name}</p>
                          {mpo.username && (
                            <p className="text-xs text-slate-500">@{mpo.username}</p>
                          )}
                        </td>
                        <td className="px-4 py-3.5 text-slate-600">
                          <span className="inline-flex items-center gap-1.5">
                            <MapPin className="h-3.5 w-3.5 text-slate-400" />
                            <span>{mpo.territory_name}</span>
                          </span>
                        </td>
                        <td className="px-4 py-3.5">
                          <CallPlanProgressBar
                            completed={mpo.completed_calls}
                            assigned={mpo.assigned_calls}
                          />
                        </td>
                        <td className="px-4 py-3.5 text-right tabular-nums">
                          <span
                            className={`inline-flex rounded border px-2 py-0.5 text-xs font-semibold ${
                              mpo.pending_chambers > 0
                                ? 'border-amber-200 bg-amber-50 text-amber-700'
                                : 'border-emerald-200 bg-emerald-50 text-emerald-700'
                            }`}
                          >
                            {mpo.pending_chambers}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-right font-medium text-slate-700 tabular-nums">
                          {mpo.visit_count.toLocaleString()}
                        </td>
                        <td className="px-4 py-3.5 text-right font-semibold text-emerald-700 tabular-nums">
                          {mpo.prescription_count.toLocaleString()}
                        </td>
                        <td
                          className="px-5 py-3.5 text-right"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() => void loadMpoCallPlan(mpo)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
                          >
                            <Building2 className="h-3.5 w-3.5 text-blue-600" />
                            <span>Inspect Call Plan</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards */}
            <div className="divide-y divide-slate-200 md:hidden">
              {filteredMpos.map((mpo) => (
                <div
                  key={mpo.mpo_id}
                  onClick={() => void loadMpoCallPlan(mpo)}
                  className="cursor-pointer space-y-3 p-4 transition-colors hover:bg-slate-50"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-slate-900">
                        {mpo.full_name}
                      </p>
                      <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-500">
                        <MapPin className="h-3 w-3 text-slate-400" />
                        <span>{mpo.territory_name}</span>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void loadMpoCallPlan(mpo);
                      }}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700"
                    >
                      <Building2 className="h-3.5 w-3.5 text-blue-600" />
                      <span>Inspect Call Plan</span>
                    </button>
                  </div>

                  <CallPlanProgressBar
                    completed={mpo.completed_calls}
                    assigned={mpo.assigned_calls}
                  />

                  <div className="grid grid-cols-3 gap-2 text-xs">
                    <div className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2">
                      <span className="text-slate-500">Pending</span>
                      <p className="mt-0.5 font-semibold text-amber-700 tabular-nums">
                        {mpo.pending_chambers}
                      </p>
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2">
                      <span className="text-slate-500">Doctor Calls</span>
                      <p className="mt-0.5 font-semibold text-slate-900 tabular-nums">
                        {mpo.visit_count}
                      </p>
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2">
                      <span className="text-slate-500">Rx</span>
                      <p className="mt-0.5 font-semibold text-emerald-700 tabular-nums">
                        {mpo.prescription_count}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>

      {/* Call Plan Breakdown Slide-over Drawer */}
      {selectedMpo && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-slate-900/50"
          role="dialog"
          aria-modal="true"
          onClick={() => setSelectedMpo(null)}
        >
          <aside
            className="flex h-full w-full max-w-2xl flex-col border-l border-slate-200 bg-white shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Drawer Header */}
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4">
              <div className="min-w-0">
                <h2 className="truncate text-base font-semibold text-slate-900">
                  {breakdown?.mpo_name || selectedMpo.full_name}
                </h2>
                <p className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500">
                  <MapPin className="h-3.5 w-3.5 text-slate-400" />
                  <span>{breakdown?.territory_name || selectedMpo.territory_name}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedMpo(null)}
                className="rounded-lg border border-slate-300 bg-white p-1.5 text-slate-500 hover:bg-slate-50 hover:text-slate-900"
                aria-label="Close Call Plan breakdown"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Tabs: Pending Chambers & Visited Chambers */}
            <div className="grid grid-cols-2 border-b border-slate-200 bg-slate-50 px-5 pt-3">
              <button
                type="button"
                onClick={() => setActiveTab('PENDING')}
                className={`flex items-center justify-center gap-2 border-b-2 pb-3 text-xs font-semibold transition-colors ${
                  activeTab === 'PENDING'
                    ? 'border-amber-600 text-slate-900'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <Clock className="h-3.5 w-3.5 text-amber-600" />
                <span>Pending Chambers</span>
                <span className="rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[11px] text-amber-700 tabular-nums">
                  {breakdown?.not_visited_chambers.length ??
                    selectedMpo.pending_chambers}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('VISITED')}
                className={`flex items-center justify-center gap-2 border-b-2 pb-3 text-xs font-semibold transition-colors ${
                  activeTab === 'VISITED'
                    ? 'border-emerald-600 text-slate-900'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                <span>Visited Chambers</span>
                <span className="rounded border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[11px] text-emerald-700 tabular-nums">
                  {breakdown?.visited_chambers.length ??
                    selectedMpo.completed_calls}
                </span>
              </button>
            </div>

            {/* Drawer Body */}
            <div className="flex-1 overflow-y-auto bg-[#F8FAFC] p-5">
              {breakdownLoading ? (
                <div className="space-y-3 animate-pulse">
                  {Array.from({ length: 4 }).map((_, idx) => (
                    <div
                      key={idx}
                      className="h-24 rounded-xl border border-slate-200 bg-white"
                    />
                  ))}
                </div>
              ) : breakdownError ? (
                <div className="rounded-xl border border-red-200 bg-white p-5 text-center shadow-sm">
                  <AlertTriangle className="mx-auto h-6 w-6 text-red-600" />
                  <p className="mt-2 text-sm font-medium text-slate-900">
                    Could not load Call Plan details
                  </p>
                  <p className="mt-1 text-xs text-slate-600">{breakdownError}</p>
                  <button
                    type="button"
                    onClick={() => void loadMpoCallPlan(selectedMpo)}
                    className="mt-4 inline-flex h-8 items-center rounded-lg bg-blue-600 px-3.5 text-xs font-medium text-white hover:bg-blue-700"
                  >
                    Retry
                  </button>
                </div>
              ) : activeTab === 'PENDING' ? (
                (breakdown?.not_visited_chambers.length ?? 0) === 0 ? (
                  <div className="flex flex-col items-center justify-center py-12 text-center">
                    <CheckCircle2 className="h-8 w-8 text-emerald-600" />
                    <p className="mt-3 text-sm font-medium text-slate-900">
                      All Call Plan chambers completed
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      This MPO has no pending chambers left in the active Call Plan.
                    </p>
                  </div>
                ) : (
                  <ul className="space-y-3">
                    {breakdown?.not_visited_chambers.map((item, idx) => (
                      <li
                        key={`${item.doctor_id}-${idx}`}
                        className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="text-sm font-semibold text-slate-900">
                              {item.doctor_name}
                            </p>
                            {(item.degree || item.specialty) && (
                              <p className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-600">
                                <Stethoscope className="h-3 w-3 text-slate-400" />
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

                        <p className="mt-2.5 flex items-start gap-1.5 text-xs text-slate-600">
                          <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                          <span>
                            {item.chamber_name ? `${item.chamber_name} — ` : ''}
                            {item.chamber_address}
                          </span>
                        </p>

                        {item.planned_date && (
                          <p className="mt-1.5 flex items-center gap-1.5 text-[11px] text-slate-500">
                            <Calendar className="h-3 w-3 text-slate-400" />
                            <span>Planned: {item.planned_date}</span>
                          </p>
                        )}
                      </li>
                    ))}
                  </ul>
                )
              ) : (breakdown?.visited_chambers.length ?? 0) === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 text-center">
                  <Building2 className="h-8 w-8 text-slate-400" />
                  <p className="mt-3 text-sm font-medium text-slate-800">
                    No visited chambers yet
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Completed Doctor Calls will appear here once synced.
                  </p>
                </div>
              ) : (
                <ul className="space-y-3">
                  {breakdown?.visited_chambers.map((visit, idx) => {
                    const shiftLabel = visit.visit_shift || visit.shift || 'MORNING';
                    const isMorning = shiftLabel === 'MORNING';
                    return (
                      <li
                        key={`${visit.doctor_id}-${idx}`}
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

                          <div className="flex items-center gap-1.5 font-semibold text-emerald-700 tabular-nums">
                            <FileText className="h-3.5 w-3.5 shrink-0" />
                            <span>{visit.prescription_count} Rx</span>
                          </div>
                        </div>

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
          </aside>
        </div>
      )}
    </DashboardShell>
  );
}

export default function MpoProgressPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC]">
          <div className="h-5 w-5 animate-spin rounded-full border-2 border-blue-600 border-t-transparent" />
        </div>
      }
    >
      <MpoProgressContent />
    </Suspense>
  );
}

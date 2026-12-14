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

function getProgressPercent(visited: number, assigned: number): number {
  if (assigned <= 0) return 0;
  return Math.min(100, Math.round((visited / assigned) * 100));
}

function ChamberProgressBar({
  visited,
  assigned,
}: {
  visited: number;
  assigned: number;
}) {
  const percent = getProgressPercent(visited, assigned);
  const isComplete = assigned > 0 && visited >= assigned;

  return (
    <div className="w-full min-w-[150px]">
      <div className="mb-1.5 flex items-center justify-between text-xs tabular-nums">
        <span className="font-medium text-slate-200">
          {visited} / {assigned}
        </span>
        <span
          className={
            isComplete ? 'font-semibold text-[#10B981]' : 'text-slate-400'
          }
        >
          {percent}%
        </span>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-[#0B0F19]">
        <div
          className={`h-full rounded-full transition-all duration-300 ${
            isComplete ? 'bg-[#10B981]' : 'bg-[#3B82F6]'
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

  // Chamber breakdown drawer state
  const [selectedMpo, setSelectedMpo] = useState<MpoChamberProgress | null>(null);
  const [breakdown, setBreakdown] = useState<MpoChamberBreakdown | null>(null);
  const [breakdownLoading, setBreakdownLoading] = useState(false);
  const [breakdownError, setBreakdownError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'NOT_VISITED' | 'VISITED'>('NOT_VISITED');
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
          : 'Failed to load MPO progress summary.';
      setError(msg);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  const loadMpoBreakdown = useCallback(async (mpo: MpoChamberProgress) => {
    setSelectedMpo(mpo);
    setActiveTab('NOT_VISITED');
    setBreakdown(null);
    setBreakdownError(null);
    setBreakdownLoading(true);

    try {
      const result = await dashboardApi.getMpoChambers(mpo.mpo_id);
      setBreakdown(result);
    } catch (err) {
      const msg =
        err instanceof ApiError || err instanceof Error
          ? err.message
          : 'Failed to load chamber breakdown.';
      setBreakdownError(msg);
    } finally {
      setBreakdownLoading(false);
    }
  }, []);

  useEffect(() => {
    if (authLoading || !isAuthenticated) return;
    void fetchMpoSummary(false);
  }, [authLoading, isAuthenticated, fetchMpoSummary]);

  // Auto-open drawer when navigated from Overview "View Chambers" link
  useEffect(() => {
    if (autoOpenedFromQuery || !initialMpoIdParam || loading) return;
    const numericId = Number(initialMpoIdParam);
    if (!Number.isFinite(numericId)) return;

    const matched = mpos.find((m) => m.mpo_id === numericId) ?? {
      mpo_id: numericId,
      full_name: initialMpoNameParam || `MPO #${numericId}`,
      territory_name: 'Assigned Territory',
      visited_chambers: 0,
      assigned_chambers: 0,
      pending_chambers: 0,
      calls: 0,
      visit_count: 0,
      prescriptions: 0,
      prescription_count: 0,
    };

    setAutoOpenedFromQuery(true);
    void loadMpoBreakdown(matched);
  }, [
    autoOpenedFromQuery,
    initialMpoIdParam,
    initialMpoNameParam,
    loading,
    mpos,
    loadMpoBreakdown,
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
      void loadMpoBreakdown(selectedMpo);
    }
  };

  return (
    <DashboardShell
      title="MPO Chamber Progress"
      subtitle="Monitor subordinate MPO chamber visits, GPS distances, and prescriptions"
      onRefresh={handleManualRefresh}
      isRefreshing={refreshing || loading}
    >
      <div className="space-y-5">
        {/* Search and Territory Filter Bar */}
        <div className="flex flex-col gap-3 rounded-xl border border-[#1F2937] bg-[#131A29] p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-1 flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative w-full sm:max-w-xs">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search MPO by name..."
                className="h-10 w-full rounded-lg border border-[#1F2937] bg-[#0B0F19] pl-10 pr-8 text-sm text-white placeholder-slate-500 outline-none focus:border-[#3B82F6] focus:ring-1 focus:ring-[#3B82F6]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                  aria-label="Clear search"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="relative w-full sm:w-56">
              <Filter className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <select
                value={territoryFilter}
                onChange={(e) => setTerritoryFilter(e.target.value)}
                aria-label="Filter by territory"
                className="h-10 w-full appearance-none rounded-lg border border-[#1F2937] bg-[#0B0F19] pl-9 pr-8 text-sm text-white outline-none focus:border-[#3B82F6] focus:ring-1 focus:ring-[#3B82F6]"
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

          <span className="self-start rounded-md border border-[#1F2937] bg-[#0B0F19] px-2.5 py-1 text-xs font-medium text-slate-300 tabular-nums sm:self-auto">
            {filteredMpos.length} MPO{filteredMpos.length === 1 ? '' : 's'}
          </span>
        </div>

        {/* Content */}
        {loading && mpos.length === 0 ? (
          <div className="h-80 animate-pulse rounded-xl border border-[#1F2937] bg-[#131A29]" />
        ) : error && mpos.length === 0 ? (
          <div className="rounded-xl border border-[#EF4444]/30 bg-[#131A29] p-6">
            <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
              <div className="flex items-start gap-3">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#EF4444]" />
                <div>
                  <h2 className="text-sm font-semibold text-white">
                    Unable to load MPO summary
                  </h2>
                  <p className="mt-1 text-sm text-slate-400">{error}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void fetchMpoSummary(false)}
                className="inline-flex h-9 shrink-0 items-center rounded-lg bg-[#3B82F6] px-4 text-sm font-medium text-white hover:bg-blue-600"
              >
                Retry
              </button>
            </div>
          </div>
        ) : filteredMpos.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-[#1F2937] bg-[#131A29] px-6 py-14 text-center">
            <Users className="h-8 w-8 text-slate-600" />
            <p className="mt-3 text-sm font-medium text-slate-300">
              No MPOs match your current filters
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Adjust your search query or territory filter to inspect team progress.
            </p>
          </div>
        ) : (
          <section className="rounded-xl border border-[#1F2937] bg-[#131A29]">
            {/* Desktop & Tablet Table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-[#1F2937] bg-[#0B0F19]/40 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    <th className="px-5 py-3">MPO</th>
                    <th className="px-4 py-3">Territory</th>
                    <th className="px-4 py-3">Visited / Assigned</th>
                    <th className="px-4 py-3 text-right">Pending</th>
                    <th className="px-4 py-3 text-right">Visits</th>
                    <th className="px-4 py-3 text-right">Prescriptions</th>
                    <th className="px-5 py-3 text-right">Chambers</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1F2937]">
                  {filteredMpos.map((mpo) => {
                    const isSelected = selectedMpo?.mpo_id === mpo.mpo_id;
                    return (
                      <tr
                        key={mpo.mpo_id}
                        onClick={() => void loadMpoBreakdown(mpo)}
                        className={`cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-[#3B82F6]/10'
                            : 'hover:bg-[#0B0F19]/40'
                        }`}
                      >
                        <td className="px-5 py-3.5">
                          <p className="font-medium text-white">{mpo.full_name}</p>
                          {mpo.username && (
                            <p className="text-xs text-slate-400">@{mpo.username}</p>
                          )}
                        </td>
                        <td className="px-4 py-3.5 text-slate-300">
                          <span className="inline-flex items-center gap-1.5">
                            <MapPin className="h-3.5 w-3.5 text-slate-500" />
                            <span>{mpo.territory_name}</span>
                          </span>
                        </td>
                        <td className="px-4 py-3.5">
                          <ChamberProgressBar
                            visited={mpo.visited_chambers}
                            assigned={mpo.assigned_chambers}
                          />
                        </td>
                        <td className="px-4 py-3.5 text-right tabular-nums">
                          <span
                            className={`inline-flex rounded border px-2 py-0.5 text-xs font-semibold ${
                              mpo.pending_chambers > 0
                                ? 'border-[#F59E0B]/40 bg-[#F59E0B]/10 text-[#F59E0B]'
                                : 'border-[#10B981]/30 bg-[#10B981]/10 text-[#10B981]'
                            }`}
                          >
                            {mpo.pending_chambers}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-right font-medium text-slate-200 tabular-nums">
                          {mpo.visit_count.toLocaleString()}
                        </td>
                        <td className="px-4 py-3.5 text-right font-medium text-[#10B981] tabular-nums">
                          {mpo.prescription_count.toLocaleString()}
                        </td>
                        <td
                          className="px-5 py-3.5 text-right"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() => void loadMpoBreakdown(mpo)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[#1F2937] bg-[#0B0F19] px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-[#3B82F6] hover:text-white"
                          >
                            <Building2 className="h-3.5 w-3.5 text-[#3B82F6]" />
                            <span>Inspect</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards */}
            <div className="divide-y divide-[#1F2937] md:hidden">
              {filteredMpos.map((mpo) => (
                <div
                  key={mpo.mpo_id}
                  onClick={() => void loadMpoBreakdown(mpo)}
                  className="cursor-pointer space-y-3 p-4 transition-colors hover:bg-[#0B0F19]/40"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-white">
                        {mpo.full_name}
                      </p>
                      <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-400">
                        <MapPin className="h-3 w-3 text-slate-500" />
                        <span>{mpo.territory_name}</span>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void loadMpoBreakdown(mpo);
                      }}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#1F2937] bg-[#0B0F19] px-2.5 py-1.5 text-xs font-medium text-slate-200"
                    >
                      <Building2 className="h-3.5 w-3.5 text-[#3B82F6]" />
                      <span>Inspect</span>
                    </button>
                  </div>

                  <ChamberProgressBar
                    visited={mpo.visited_chambers}
                    assigned={mpo.assigned_chambers}
                  />

                  <div className="grid grid-cols-3 gap-2 text-xs">
                    <div className="rounded-lg border border-[#1F2937] bg-[#0B0F19]/60 px-2.5 py-2">
                      <span className="text-slate-400">Pending</span>
                      <p className="mt-0.5 font-semibold text-[#F59E0B] tabular-nums">
                        {mpo.pending_chambers}
                      </p>
                    </div>
                    <div className="rounded-lg border border-[#1F2937] bg-[#0B0F19]/60 px-2.5 py-2">
                      <span className="text-slate-400">Visits</span>
                      <p className="mt-0.5 font-semibold text-white tabular-nums">
                        {mpo.visit_count}
                      </p>
                    </div>
                    <div className="rounded-lg border border-[#1F2937] bg-[#0B0F19]/60 px-2.5 py-2">
                      <span className="text-slate-400">Rx</span>
                      <p className="mt-0.5 font-semibold text-[#10B981] tabular-nums">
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

      {/* Chamber Breakdown Slide-over Drawer */}
      {selectedMpo && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/75"
          role="dialog"
          aria-modal="true"
          onClick={() => setSelectedMpo(null)}
        >
          <aside
            className="flex h-full w-full max-w-2xl flex-col border-l border-[#1F2937] bg-[#131A29] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Drawer Header */}
            <div className="flex items-start justify-between gap-3 border-b border-[#1F2937] px-5 py-4">
              <div className="min-w-0">
                <h2 className="truncate text-base font-semibold text-white">
                  {breakdown?.mpo_name || selectedMpo.full_name}
                </h2>
                <p className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-400">
                  <MapPin className="h-3.5 w-3.5 text-slate-500" />
                  <span>{breakdown?.territory_name || selectedMpo.territory_name}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedMpo(null)}
                className="rounded-lg border border-[#1F2937] bg-[#0B0F19] p-1.5 text-slate-400 hover:text-white"
                aria-label="Close chamber breakdown"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Tabs */}
            <div className="grid grid-cols-2 border-b border-[#1F2937] bg-[#0B0F19]/40 px-5 pt-3">
              <button
                type="button"
                onClick={() => setActiveTab('NOT_VISITED')}
                className={`flex items-center justify-center gap-2 border-b-2 pb-3 text-xs font-semibold transition-colors ${
                  activeTab === 'NOT_VISITED'
                    ? 'border-[#F59E0B] text-white'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                <Clock className="h-3.5 w-3.5 text-[#F59E0B]" />
                <span>Not Visited</span>
                <span className="rounded bg-[#F59E0B]/15 px-1.5 py-0.5 text-[11px] text-[#F59E0B] tabular-nums">
                  {breakdown?.not_visited_chambers.length ??
                    selectedMpo.pending_chambers}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('VISITED')}
                className={`flex items-center justify-center gap-2 border-b-2 pb-3 text-xs font-semibold transition-colors ${
                  activeTab === 'VISITED'
                    ? 'border-[#10B981] text-white'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                <CheckCircle2 className="h-3.5 w-3.5 text-[#10B981]" />
                <span>Visited</span>
                <span className="rounded bg-[#10B981]/15 px-1.5 py-0.5 text-[11px] text-[#10B981] tabular-nums">
                  {breakdown?.visited_chambers.length ??
                    selectedMpo.visited_chambers}
                </span>
              </button>
            </div>

            {/* Drawer Body */}
            <div className="flex-1 overflow-y-auto p-5">
              {breakdownLoading ? (
                <div className="space-y-3 animate-pulse">
                  {Array.from({ length: 4 }).map((_, idx) => (
                    <div
                      key={idx}
                      className="h-24 rounded-xl border border-[#1F2937] bg-[#0B0F19]/60"
                    />
                  ))}
                </div>
              ) : breakdownError ? (
                <div className="rounded-xl border border-[#EF4444]/30 bg-[#0B0F19]/60 p-5 text-center">
                  <AlertTriangle className="mx-auto h-6 w-6 text-[#EF4444]" />
                  <p className="mt-2 text-sm font-medium text-white">
                    Could not load chamber details
                  </p>
                  <p className="mt-1 text-xs text-slate-400">{breakdownError}</p>
                  <button
                    type="button"
                    onClick={() => void loadMpoBreakdown(selectedMpo)}
                    className="mt-4 inline-flex h-8 items-center rounded-lg bg-[#3B82F6] px-3.5 text-xs font-medium text-white hover:bg-blue-600"
                  >
                    Retry
                  </button>
                </div>
              ) : activeTab === 'NOT_VISITED' ? (
                (breakdown?.not_visited_chambers.length ?? 0) === 0 ? (
                  <div className="flex flex-col items-center justify-center py-12 text-center">
                    <CheckCircle2 className="h-8 w-8 text-[#10B981]" />
                    <p className="mt-3 text-sm font-medium text-white">
                      All assigned chambers visited
                    </p>
                    <p className="mt-1 text-xs text-slate-400">
                      This MPO has no pending chambers left in the active cycle.
                    </p>
                  </div>
                ) : (
                  <ul className="space-y-3">
                    {breakdown?.not_visited_chambers.map((item, idx) => (
                      <li
                        key={`${item.doctor_id}-${idx}`}
                        className="rounded-xl border border-[#1F2937] bg-[#0B0F19]/70 p-4"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="text-sm font-semibold text-white">
                              {item.doctor_name}
                            </p>
                            {(item.degree || item.specialty) && (
                              <p className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-400">
                                <Stethoscope className="h-3 w-3 text-slate-500" />
                                <span>
                                  {[item.degree, item.specialty]
                                    .filter(Boolean)
                                    .join(' · ')}
                                </span>
                              </p>
                            )}
                          </div>
                          <span className="shrink-0 rounded border border-[#F59E0B]/40 bg-[#F59E0B]/10 px-2 py-0.5 text-[10px] font-semibold uppercase text-[#F59E0B]">
                            {item.status || 'PENDING'}
                          </span>
                        </div>

                        <p className="mt-2.5 flex items-start gap-1.5 text-xs text-slate-300">
                          <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-500" />
                          <span>
                            {item.chamber_name ? `${item.chamber_name} — ` : ''}
                            {item.chamber_address}
                          </span>
                        </p>

                        {item.planned_date && (
                          <p className="mt-1.5 flex items-center gap-1.5 text-[11px] text-slate-400">
                            <Calendar className="h-3 w-3 text-slate-500" />
                            <span>Planned: {item.planned_date}</span>
                          </p>
                        )}
                      </li>
                    ))}
                  </ul>
                )
              ) : (breakdown?.visited_chambers.length ?? 0) === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 text-center">
                  <Building2 className="h-8 w-8 text-slate-600" />
                  <p className="mt-3 text-sm font-medium text-slate-200">
                    No visited chambers yet
                  </p>
                  <p className="mt-1 text-xs text-slate-400">
                    Completed chamber visits will appear here once synced.
                  </p>
                </div>
              ) : (
                <ul className="space-y-3">
                  {breakdown?.visited_chambers.map((visit, idx) => {
                    const isMorning = visit.shift === 'MORNING';
                    return (
                      <li
                        key={`${visit.doctor_id}-${idx}`}
                        className="rounded-xl border border-[#1F2937] bg-[#0B0F19]/70 p-4"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <p className="text-sm font-semibold text-white">
                              {visit.doctor_name}
                            </p>
                            {(visit.chamber_name || visit.chamber_address) && (
                              <p className="mt-0.5 text-xs text-slate-400">
                                {[visit.chamber_name, visit.chamber_address]
                                  .filter(Boolean)
                                  .join(' — ')}
                              </p>
                            )}
                          </div>

                          <span
                            className={`rounded border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                              isMorning
                                ? 'border-[#3B82F6]/40 bg-[#3B82F6]/15 text-[#3B82F6]'
                                : 'border-[#F59E0B]/40 bg-[#F59E0B]/15 text-[#F59E0B]'
                            }`}
                          >
                            {visit.shift || 'MORNING'}
                          </span>
                        </div>

                        <div className="mt-3 grid grid-cols-1 gap-2 border-t border-[#1F2937] pt-3 text-xs sm:grid-cols-3">
                          <div className="flex items-center gap-1.5 text-slate-300">
                            <Calendar className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                            <span>{formatVisitDate(visit.visit_date)}</span>
                          </div>

                          <div className="flex items-center gap-1.5 text-slate-300 tabular-nums">
                            <Navigation className="h-3.5 w-3.5 shrink-0 text-[#3B82F6]" />
                            <span>
                              {visit.distance_meters !== null &&
                              visit.distance_meters !== undefined
                                ? `${Math.round(visit.distance_meters)} m GPS`
                                : 'GPS N/A'}
                            </span>
                          </div>

                          <div className="flex items-center gap-1.5 font-medium text-[#10B981] tabular-nums">
                            <FileText className="h-3.5 w-3.5 shrink-0" />
                            <span>{visit.prescription_count} Prescriptions</span>
                          </div>
                        </div>

                        {visit.remarks && (
                          <div className="mt-2.5 flex items-start gap-1.5 rounded-lg border border-[#1F2937] bg-[#131A29] px-3 py-2 text-xs text-slate-300">
                            <MessageSquare className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-500" />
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
        <div className="flex min-h-screen items-center justify-center bg-[#0B0F19]">
          <div className="h-5 w-5 animate-spin rounded-full border-2 border-[#3B82F6] border-t-transparent" />
        </div>
      }
    >
      <MpoProgressContent />
    </Suspense>
  );
}

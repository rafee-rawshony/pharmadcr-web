'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  AlertTriangle,
  Building2,
  Filter,
  MapPin,
  Search,
  Users,
  X,
} from 'lucide-react';
import { CallPlanBreakdownDrawer } from '@/components/dashboard/CallPlanBreakdownDrawer';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { useCallPlanDrawer } from '@/hooks/useCallPlanDrawer';
import { ApiError, dashboardApi } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { MpoChamberProgress } from '@/types/dashboard';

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
  const {
    selectedMpo,
    breakdown,
    loading: breakdownLoading,
    error: breakdownError,
    activeTab,
    setActiveTab,
    period,
    openCallPlan,
    changePeriod,
    reloadCurrent,
    close,
  } = useCallPlanDrawer();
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
    openCallPlan(matched);
  }, [
    autoOpenedFromQuery,
    initialMpoIdParam,
    initialMpoNameParam,
    loading,
    mpos,
    openCallPlan,
  ]);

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
      reloadCurrent();
    }
  };

  return (
    <DashboardShell
      title="Call Plan Progress"
      subtitle="Monitor subordinate MPO Call Plan completion, GPS distances, and Rx captures"
      onRefresh={handleManualRefresh}
      isRefreshing={refreshing || loading}
    >
      {selectedMpo ? (
        <CallPlanBreakdownDrawer
          selectedMpo={selectedMpo}
          breakdown={breakdown}
          loading={breakdownLoading}
          error={breakdownError}
          activeTab={activeTab}
          onTabChange={setActiveTab}
          period={period}
          onPeriodChange={changePeriod}
          onRetry={reloadCurrent}
          onClose={close}
          backLabel="Back to Call Plan Progress"
        />
      ) : (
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
                  {filteredMpos.map((mpo) => (
                    <tr
                      key={mpo.mpo_id}
                      onClick={() => openCallPlan(mpo)}
                      className="cursor-pointer transition-colors hover:bg-slate-50/80"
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
                            onClick={() => openCallPlan(mpo)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
                          >
                            <Building2 className="h-3.5 w-3.5 text-blue-600" />
                            <span>Inspect Call Plan</span>
                          </button>
                        </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards */}
            <div className="divide-y divide-slate-200 md:hidden">
              {filteredMpos.map((mpo) => (
                <div
                  key={mpo.mpo_id}
                  onClick={() => openCallPlan(mpo)}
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
                        openCallPlan(mpo);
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

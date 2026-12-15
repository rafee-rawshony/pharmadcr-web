'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  ListTodo,
  MapPin,
  Stethoscope,
  UserCheck,
  Users,
} from 'lucide-react';
import { CallPlanBreakdownDrawer } from '@/components/dashboard/CallPlanBreakdownDrawer';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { useCallPlanDrawer } from '@/hooks/useCallPlanDrawer';
import { ApiError, dashboardApi } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { ManagerDashboardData, MpoChamberProgress } from '@/types/dashboard';

interface StatCardConfig {
  label: string;
  value: number;
  icon: React.ComponentType<{ className?: string }>;
  accentClass: string;
  iconBgClass: string;
}

function getProgressPercent(completed: number, assigned: number): number {
  if (assigned <= 0) return 0;
  return Math.min(100, Math.round((completed / assigned) * 100));
}

function ProgressBar({
  completed,
  assigned,
}: {
  completed: number;
  assigned: number;
}) {
  const percent = getProgressPercent(completed, assigned);
  const isComplete = assigned > 0 && completed >= assigned;

  return (
    <div className="w-full min-w-[140px]">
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

function DashboardSkeleton() {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {Array.from({ length: 5 }).map((_, idx) => (
          <div
            key={idx}
            className="h-28 rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
          >
            <div className="h-3.5 w-24 rounded bg-slate-200" />
            <div className="mt-4 h-7 w-16 rounded bg-slate-200" />
          </div>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="h-80 rounded-xl border border-slate-200 bg-white p-5 shadow-sm xl:col-span-2" />
        <div className="h-80 rounded-xl border border-slate-200 bg-white p-5 shadow-sm" />
      </div>
    </div>
  );
}

// Manager and Admin overview displaying daily Doctor Calls, Rx Captures, and Call Plan progress
export default function DashboardOverviewPage() {
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const [data, setData] = useState<ManagerDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const drawer = useCallPlanDrawer();

  const fetchDashboard = useCallback(async (isManualRefresh = false) => {
    if (isManualRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setError(null);

    try {
      const result = await dashboardApi.getManagerDashboard();
      setData(result);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else if (err instanceof Error) {
        setError(err.message);
      } else {
        setError('Failed to load dashboard metrics.');
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (authLoading || !isAuthenticated) return;
    void fetchDashboard(false);
  }, [authLoading, isAuthenticated, fetchDashboard]);

  const summary = data?.summary;
  const statCards: StatCardConfig[] = [
    {
      label: 'Total MPOs',
      value: summary?.total_mpos ?? 0,
      icon: Users,
      accentClass: 'text-blue-600',
      iconBgClass: 'border-blue-200 bg-blue-50',
    },
    {
      label: "Today's Doctor Calls",
      value: summary?.todays_visits ?? 0,
      icon: ClipboardCheck,
      accentClass: 'text-emerald-600',
      iconBgClass: 'border-emerald-200 bg-emerald-50',
    },
    {
      label: "Today's Rx Captures",
      value: summary?.todays_prescriptions ?? 0,
      icon: FileText,
      accentClass: 'text-blue-600',
      iconBgClass: 'border-blue-200 bg-blue-50',
    },
    {
      label: 'Pending Doctor Enlistments',
      value: summary?.pending_doctor_approvals ?? 0,
      icon: UserCheck,
      accentClass: 'text-amber-600',
      iconBgClass: 'border-amber-200 bg-amber-50',
    },
    {
      label: 'Pending Enlistment Tasks',
      value: summary?.pending_tasks ?? 0,
      icon: ListTodo,
      accentClass: 'text-amber-600',
      iconBgClass: 'border-amber-200 bg-amber-50',
    },
  ];

  const mpoProgress: MpoChamberProgress[] = data?.mpo_progress ?? [];
  const pendingRequests = data?.pending_doctor_requests ?? [];

  return (
    <DashboardShell
      title="Operations Overview"
      subtitle="Real-time field force performance, Call Plan coverage, and Doctor Enlistments"
      onRefresh={() => {
        void fetchDashboard(true);
        if (drawer.selectedMpo) {
          drawer.reloadCurrent();
        }
      }}
      isRefreshing={refreshing || loading}
    >
      {drawer.selectedMpo ? (
        <CallPlanBreakdownDrawer
          selectedMpo={drawer.selectedMpo}
          breakdown={drawer.breakdown}
          loading={drawer.loading}
          error={drawer.error}
          activeTab={drawer.activeTab}
          onTabChange={drawer.setActiveTab}
          period={drawer.period}
          onPeriodChange={drawer.changePeriod}
          onRetry={drawer.reloadCurrent}
          onClose={drawer.close}
          backLabel="Back to Overview"
        />
      ) : loading && !data ? (
        <DashboardSkeleton />
      ) : error && !data ? (
        <div className="rounded-xl border border-red-200 bg-white p-6 shadow-sm">
          <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-red-200 bg-red-50 text-red-600">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Unable to load dashboard data
                </h2>
                <p className="mt-1 text-sm text-slate-600">{error}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void fetchDashboard(false)}
              className="inline-flex h-9 shrink-0 items-center rounded-lg bg-blue-600 px-4 text-sm font-medium text-white transition-colors hover:bg-blue-700"
            >
              Retry
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {error && (
            <div className="flex items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              <div className="flex items-center gap-2.5">
                <AlertTriangle className="h-4 w-4 shrink-0 text-red-600" />
                <span>{error}</span>
              </div>
              <button
                type="button"
                onClick={() => void fetchDashboard(true)}
                className="text-xs font-semibold text-red-800 underline underline-offset-2"
              >
                Retry
              </button>
            </div>
          )}

          {/* Top Summary Stat Cards */}
          <section aria-label="Key Metrics">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
              {statCards.map((card) => {
                const Icon = card.icon;
                return (
                  <div
                    key={card.label}
                    className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition-colors hover:border-slate-300"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                        {card.label}
                      </p>
                      <div
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${card.iconBgClass} ${card.accentClass}`}
                      >
                        <Icon className="h-4 w-4" />
                      </div>
                    </div>
                    <p className="mt-3 text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">
                      {card.value.toLocaleString()}
                    </p>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Main Grid: Team MPO Call Plan Progress + Pending Doctor Enlistments */}
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
            {/* Team MPO Call Plan Progress */}
            <section className="rounded-xl border border-slate-200 bg-white shadow-sm xl:col-span-2">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    Team MPO Call Plan Progress
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Completed vs. assigned Call Plan chambers and Rx capture
                  </p>
                </div>
                <span className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 tabular-nums">
                  {mpoProgress.length} Active MPO{mpoProgress.length === 1 ? '' : 's'}
                </span>
              </div>

              {mpoProgress.length === 0 ? (
                <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
                  <Users className="h-8 w-8 text-slate-400" />
                  <p className="mt-3 text-sm font-medium text-slate-700">
                    No MPO Call Plan records available
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    MPO Doctor Calls and Call Plan metrics will appear here once field activity is synced.
                  </p>
                </div>
              ) : (
                <>
                  {/* Desktop & Tablet Table */}
                  <div className="hidden overflow-x-auto md:block">
                    <table className="w-full border-collapse text-left text-sm">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                          <th className="px-5 py-3">MPO</th>
                          <th className="px-4 py-3">Territory</th>
                          <th className="px-4 py-3">Completed / Assigned Calls</th>
                          <th className="px-4 py-3 text-right">Doctor Calls</th>
                          <th className="px-4 py-3 text-right">Rx</th>
                          <th className="px-5 py-3 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {mpoProgress.map((mpo) => (
                          <tr
                            key={String(mpo.mpo_id)}
                            onClick={() => drawer.openCallPlan(mpo)}
                            className="cursor-pointer transition-colors hover:bg-slate-50/80"
                          >
                            <td className="px-5 py-3.5">
                              <p className="font-medium text-slate-900">{mpo.full_name}</p>
                              {mpo.username && (
                                <p className="text-xs text-slate-500">@{mpo.username}</p>
                              )}
                            </td>
                            <td className="px-4 py-3.5 text-slate-600">
                              <div className="inline-flex items-center gap-1.5">
                                <MapPin className="h-3.5 w-3.5 text-slate-400" />
                                <span>{mpo.territory_name}</span>
                              </div>
                            </td>
                            <td className="px-4 py-3.5">
                              <ProgressBar
                                completed={mpo.completed_calls}
                                assigned={mpo.assigned_calls}
                              />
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
                                onClick={() => drawer.openCallPlan(mpo)}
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
                    {mpoProgress.map((mpo) => (
                      <div
                        key={String(mpo.mpo_id)}
                        onClick={() => drawer.openCallPlan(mpo)}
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
                              drawer.openCallPlan(mpo);
                            }}
                            className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            <Building2 className="h-3.5 w-3.5 text-blue-600" />
                            <span>Inspect Call Plan</span>
                          </button>
                        </div>

                        <ProgressBar
                          completed={mpo.completed_calls}
                          assigned={mpo.assigned_calls}
                        />

                        <div className="grid grid-cols-2 gap-2 pt-1 text-xs">
                          <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                            <span className="text-slate-500">Doctor Calls</span>
                            <p className="mt-0.5 text-sm font-semibold text-slate-900 tabular-nums">
                              {mpo.visit_count.toLocaleString()}
                            </p>
                          </div>
                          <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                            <span className="text-slate-500">Rx</span>
                            <p className="mt-0.5 text-sm font-semibold text-emerald-700 tabular-nums">
                              {mpo.prescription_count.toLocaleString()}
                            </p>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </section>

            {/* Recent Pending Doctor Enlistments Preview Card */}
            <section className="flex flex-col rounded-xl border border-slate-200 bg-white shadow-sm">
              <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    Pending Doctor Enlistments
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    New doctors awaiting manager verification
                  </p>
                </div>
                {(summary?.pending_doctor_approvals ?? pendingRequests.length) > 0 && (
                  <span className="rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-700 tabular-nums">
                    {summary?.pending_doctor_approvals ?? pendingRequests.length}
                  </span>
                )}
              </div>

              <div className="flex-1 p-4">
                {pendingRequests.length === 0 ? (
                  <div className="flex h-full min-h-[200px] flex-col items-center justify-center text-center">
                    <div className="flex h-10 w-10 items-center justify-center rounded-full border border-emerald-200 bg-emerald-50 text-emerald-600">
                      <CheckCircle2 className="h-5 w-5" />
                    </div>
                    <p className="mt-3 text-sm font-medium text-slate-800">
                      All caught up
                    </p>
                    <p className="mt-1 max-w-[240px] text-xs text-slate-500">
                      {(summary?.pending_doctor_approvals ?? 0) > 0
                        ? `${summary?.pending_doctor_approvals} pending enlistment(s) ready to review in Doctor Enlistment Approvals.`
                        : 'There are no pending doctor enlistments right now.'}
                    </p>
                  </div>
                ) : (
                  <ul className="space-y-3">
                    {pendingRequests.slice(0, 5).map((req) => (
                      <li
                        key={String(req.id)}
                        className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 transition-colors hover:border-slate-300"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-slate-900">
                              {req.doctor_name}
                            </p>
                            {(req.specialty || req.degree) && (
                              <p className="mt-0.5 flex items-center gap-1.5 truncate text-xs text-slate-600">
                                <Stethoscope className="h-3 w-3 shrink-0 text-slate-400" />
                                <span className="truncate">
                                  {[req.degree, req.specialty]
                                    .filter(Boolean)
                                    .join(' · ')}
                                </span>
                              </p>
                            )}
                          </div>
                          <span className="shrink-0 rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-700">
                            {req.status || 'PENDING'}
                          </span>
                        </div>

                        {(req.territory_name || req.chamber_name || req.requested_by) && (
                          <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
                            {(req.chamber_name || req.territory_name) && (
                              <span className="truncate">
                                {req.chamber_name || req.territory_name}
                              </span>
                            )}
                            {req.requested_by && (
                              <span className="text-slate-500">
                                By {req.requested_by}
                              </span>
                            )}
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {(pendingRequests.length > 0 ||
                (summary?.pending_doctor_approvals ?? 0) > 0) && (
                <div className="border-t border-slate-200 px-5 py-3.5">
                  <Link
                    href="/dashboard/approvals"
                    className="flex w-full items-center justify-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 py-2 text-xs font-semibold text-blue-700 transition-colors hover:bg-blue-600 hover:text-white"
                  >
                    <span>Go to Doctor Enlistment</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              )}
            </section>
          </div>
        </div>
      )}
    </DashboardShell>
  );
}

'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  CheckCircle2,
  Clock,
  MapPin,
  PhoneCall,
  Stethoscope,
  UserCheck,
  Users,
  ZoomIn,
} from 'lucide-react';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { ImageZoomModal } from '@/components/ui/ImageZoomModal';
import { ApiError, callsApi, dashboardApi, doctorsApi } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { ManagerDashboardData, MpoCallEntry, PendingDoctor } from '@/types/dashboard';

interface StatCardConfig {
  label: string;
  value: number;
  icon: React.ComponentType<{ className?: string }>;
  accentClass: string;
  iconBgClass: string;
  href?: string;
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, idx) => (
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

// Simplified Operations Dashboard focusing on Pending Approvals, MPO Calls, Approved Doctors, and Active MPOs
export default function DashboardOverviewPage() {
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const [data, setData] = useState<ManagerDashboardData | null>(null);
  const [pendingList, setPendingList] = useState<PendingDoctor[]>([]);
  const [recentCalls, setRecentCalls] = useState<MpoCallEntry[]>([]);
  const [approvedDoctorsCount, setApprovedDoctorsCount] = useState<number>(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [zoomRx, setZoomRx] = useState<{
    url: string;
    title: string;
    subtitle: string;
  } | null>(null);

  const fetchDashboard = useCallback(async (isManualRefresh = false) => {
    if (isManualRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setError(null);

    try {
      const [dashResult, pendingResult, callsResult, approvedCount] = await Promise.all([
        dashboardApi.getManagerDashboard(),
        doctorsApi.getPendingDoctors(),
        callsApi.getManagerCalls({ limit: 8 }),
        doctorsApi.getApprovedDoctorsCount().catch(() => 0),
      ]);

      setData(dashResult);
      setPendingList(pendingResult);
      setRecentCalls(callsResult);
      setApprovedDoctorsCount(approvedCount);
    } catch (err) {
      const msg =
        err instanceof ApiError || err instanceof Error
          ? err.message
          : 'Failed to load dashboard metrics.';
      setError(msg);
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
  const totalPendingCount =
    pendingList.length > 0
      ? pendingList.length
      : (summary?.pending_doctor_approvals ?? 0) +
        (summary?.pending_chamber_approvals ?? 0);

  const statCards: StatCardConfig[] = [
    {
      label: 'Pending Approvals',
      value: totalPendingCount,
      icon: UserCheck,
      accentClass: 'text-amber-600',
      iconBgClass: 'border-amber-200 bg-amber-50',
      href: '/dashboard/approvals',
    },
    {
      label: "Today's MPO Calls",
      value: summary?.todays_visits ?? 0,
      icon: PhoneCall,
      accentClass: 'text-emerald-600',
      iconBgClass: 'border-emerald-200 bg-emerald-50',
      href: '/dashboard/calls',
    },
    {
      label: 'Total Approved Doctors',
      value: approvedDoctorsCount,
      icon: Stethoscope,
      accentClass: 'text-blue-600',
      iconBgClass: 'border-blue-200 bg-blue-50',
    },
    {
      label: 'Active MPOs',
      value: summary?.total_mpos ?? 0,
      icon: Users,
      accentClass: 'text-blue-600',
      iconBgClass: 'border-blue-200 bg-blue-50',
    },
  ];

  return (
    <DashboardShell
      title="Dashboard"
      subtitle="Pending Doctor & Chamber Approvals and live MPO field call activity"
      onRefresh={() => void fetchDashboard(true)}
      isRefreshing={refreshing || loading}
    >
      {loading && !data ? (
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

          {/* Top 4 Active Metrics */}
          <section aria-label="Key Metrics">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {statCards.map((card) => {
                const Icon = card.icon;
                const cardBody = (
                  <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition-colors hover:border-slate-300">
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

                return card.href ? (
                  <Link key={card.label} href={card.href} className="block">
                    {cardBody}
                  </Link>
                ) : (
                  <div key={card.label}>{cardBody}</div>
                );
              })}
            </div>
          </section>

          {/* Main Grid: Recent MPO Calls + Pending Approvals */}
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
            {/* Recent MPO Calls */}
            <section className="flex flex-col rounded-xl border border-slate-200 bg-white shadow-sm xl:col-span-2">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">Recent MPO Calls</h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Latest direct doctor calls logged by MPOs
                  </p>
                </div>
                <Link
                  href="/dashboard/calls"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 transition-colors hover:bg-blue-600 hover:text-white"
                >
                  <span>View All Calls</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>

              {recentCalls.length === 0 ? (
                <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
                  <PhoneCall className="h-8 w-8 text-slate-400" />
                  <p className="mt-3 text-sm font-medium text-slate-700">No MPO calls logged yet</p>
                  <p className="mt-1 text-xs text-slate-500">
                    Direct doctor calls submitted from the mobile app will appear here.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-slate-200">
                  {recentCalls.map((call) => {
                    const shiftUpper = String(call.visit_shift || '').toUpperCase();
                    return (
                      <div
                        key={call.visit_id}
                        className="flex flex-col gap-2 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-slate-900">
                            {call.doctor_name}
                          </p>
                          <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-600">
                            <span className="inline-flex items-center gap-1">
                              <Users className="h-3 w-3 text-slate-400" />
                              <span>{call.mpo_name}</span>
                            </span>
                            {call.chamber_name && (
                              <span className="inline-flex items-center gap-1">
                                <Building2 className="h-3 w-3 text-slate-400" />
                                <span>{call.chamber_name}</span>
                              </span>
                            )}
                            {call.territory_name && (
                              <span className="inline-flex items-center gap-1 text-slate-500">
                                <MapPin className="h-3 w-3 text-slate-400" />
                                <span>{call.territory_name}</span>
                              </span>
                            )}
                          </p>
                        </div>

                        <div className="flex shrink-0 items-center gap-2.5">
                          <span
                            className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[10px] font-semibold uppercase ${
                              shiftUpper === 'MORNING'
                                ? 'border-blue-200 bg-blue-50 text-blue-700'
                                : 'border-amber-200 bg-amber-50 text-amber-700'
                            }`}
                          >
                            <Clock className="h-3 w-3" />
                            <span>{call.visit_shift || 'CALL'}</span>
                          </span>
                          <span className="text-xs text-slate-500 tabular-nums">
                            {call.visit_date}
                          </span>
                          {call.prescription_photo_url && (
                            <button
                              type="button"
                              onClick={() =>
                                setZoomRx({
                                  url: call.prescription_photo_url!,
                                  title: `${call.doctor_name} — Prescription Photo`,
                                  subtitle: `MPO: ${call.mpo_name} · ${call.visit_date}`,
                                })
                              }
                              className="inline-flex items-center gap-1 rounded border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-700 hover:border-blue-300 hover:text-blue-700"
                            >
                              <ZoomIn className="h-3 w-3" />
                              <span>Rx</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Pending Approvals Preview */}
            <section className="flex flex-col rounded-xl border border-slate-200 bg-white shadow-sm">
              <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">Pending Approvals</h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    New doctors & chambers awaiting review
                  </p>
                </div>
                {totalPendingCount > 0 && (
                  <span className="rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-700 tabular-nums">
                    {totalPendingCount}
                  </span>
                )}
              </div>

              <div className="flex-1 p-4">
                {pendingList.length === 0 ? (
                  <div className="flex h-full min-h-[200px] flex-col items-center justify-center text-center">
                    <div className="flex h-10 w-10 items-center justify-center rounded-full border border-emerald-200 bg-emerald-50 text-emerald-600">
                      <CheckCircle2 className="h-5 w-5" />
                    </div>
                    <p className="mt-3 text-sm font-medium text-slate-800">All caught up</p>
                    <p className="mt-1 max-w-[240px] text-xs text-slate-500">
                      There are no pending doctor or chamber proposals right now.
                    </p>
                  </div>
                ) : (
                  <ul className="space-y-3">
                    {pendingList.slice(0, 5).map((item) => (
                      <li
                        key={item.key}
                        className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 transition-colors hover:border-slate-300"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-slate-900">
                              {item.doctor_name}
                            </p>
                            <p className="mt-0.5 truncate text-xs text-slate-600">
                              {item.degree} · {item.specialty}
                            </p>
                          </div>
                          <span
                            className={`shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                              item.request_type === 'CHAMBER'
                                ? 'border-indigo-200 bg-indigo-50 text-indigo-700'
                                : 'border-amber-200 bg-amber-50 text-amber-700'
                            }`}
                          >
                            {item.request_type === 'CHAMBER' ? 'Chamber' : 'Doctor'}
                          </span>
                        </div>

                        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
                          <span className="truncate">
                            {item.chamber_name || item.territory_name || item.chamber_address}
                          </span>
                          {item.submitted_by_mpo && <span>By {item.submitted_by_mpo}</span>}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="border-t border-slate-200 px-5 py-3.5">
                <Link
                  href="/dashboard/approvals"
                  className="flex w-full items-center justify-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 py-2 text-xs font-semibold text-blue-700 transition-colors hover:bg-blue-600 hover:text-white"
                >
                  <span>Go to Approvals</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </section>
          </div>
        </div>
      )}

      <ImageZoomModal
        isOpen={zoomRx !== null}
        imageUrl={zoomRx?.url}
        title={zoomRx?.title ?? 'Prescription Photo'}
        subtitle={zoomRx?.subtitle}
        onClose={() => setZoomRx(null)}
      />
    </DashboardShell>
  );
}

'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Download,
  Globe,
  RefreshCw,
  Search,
  Smartphone,
  X,
} from 'lucide-react';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { ApiError, logsApi } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { exportRowsToCsv } from '@/lib/csvExport';
import { ActivityLogItem, LogPlatformFilter } from '@/types/dashboard';

const ACTION_TYPES = [
  'ALL',
  'DOCTOR_CALL',
  'PRESCRIPTION_SUBMITTED',
  'NEW_DOCTOR_REQUEST',
  'NEW_CHAMBER_REQUEST',
  'DOCTOR_VERIFIED',
  'CHAMBER_VERIFIED',
  'MPO_TERRITORY_UPDATED',
  'TERRITORY_CREATED',
  'TERRITORY_UPDATED',
  'USER_CREATED',
  'USER_UPDATED',
  'PRODUCT_ADDED',
  'PRODUCT_UPDATED',
  'PROMOTIONAL_ITEM_ADDED',
  'PROMOTIONAL_ITEM_UPDATED',
  'STOCK_ALLOCATED',
];

const PAGE_LIMIT = 20;

function formatLogTimestamp(raw: string): string {
  if (!raw) return '—';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw;
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatActionLabel(action: string): string {
  return action.replace(/_/g, ' ');
}

function actionBadgeStyle(action: string): string {
  const upper = action.toUpperCase();
  if (upper.includes('VERIFIED') || upper.includes('APPROVED')) {
    return 'border-emerald-200 bg-emerald-50 text-emerald-700';
  }
  if (upper.includes('PRESCRIPTION')) {
    return 'border-indigo-200 bg-indigo-50 text-indigo-700';
  }
  if (upper.includes('CALL')) {
    return 'border-blue-200 bg-blue-50 text-blue-700';
  }
  if (upper.includes('REQUEST')) {
    return 'border-amber-200 bg-amber-50 text-amber-700';
  }
  return 'border-slate-200 bg-slate-100 text-slate-700';
}

function roleBadgeStyle(role?: string | null): string {
  const upper = String(role || '').trim().toUpperCase();
  if (upper === 'ADMIN') return 'border-purple-200 bg-purple-50 text-purple-700';
  if (upper === 'MANAGER') return 'border-blue-200 bg-blue-50 text-blue-700';
  return 'border-slate-200 bg-slate-100 text-slate-600';
}

function PlatformBadge({ platform }: { platform: string }) {
  const isApp = platform === 'APP';
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
        isApp
          ? 'border-blue-200 bg-blue-50 text-blue-700'
          : 'border-emerald-200 bg-emerald-50 text-emerald-700'
      }`}
    >
      {isApp ? (
        <Smartphone className="h-3 w-3" />
      ) : (
        <Globe className="h-3 w-3" />
      )}
      <span>{isApp ? 'APP' : 'WEB'}</span>
    </span>
  );
}

// Admin-only unified audit trail across mobile app and web portal
export default function ActivityLogsPage() {
  const { user, isAuthenticated, isLoading: authLoading } = useAuth();
  const router = useRouter();
  const isAdmin = user?.role === 'ADMIN';

  const [logs, setLogs] = useState<ActivityLogItem[]>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [platform, setPlatform] = useState<LogPlatformFilter>('ALL');
  const [actionType, setActionType] = useState('ALL');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const fetchLogs = useCallback(
    async (isManualRefresh = false) => {
      if (!isAdmin) return;
      if (isManualRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);

      try {
        const res = await logsApi.getLogs({
          source_platform: platform,
          action_type: actionType,
          search: debouncedSearch || undefined,
          page,
          limit: PAGE_LIMIT,
        });
        setLogs(res.logs);
        setTotal(res.total);
        setTotalPages(Math.max(1, res.total_pages));
      } catch (err) {
        const msg =
          err instanceof ApiError || err instanceof Error
            ? err.message
            : 'Failed to load activity logs.';
        setError(msg);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [isAdmin, platform, actionType, debouncedSearch, page],
  );

  // Redirect non-ADMIN users away from activity logs without calling API
  useEffect(() => {
    if (authLoading || !isAuthenticated) return;
    if (!isAdmin) {
      router.replace('/dashboard');
      return;
    }
    void fetchLogs(false);
  }, [authLoading, isAuthenticated, isAdmin, fetchLogs, router]);

  const handlePlatformChange = (nextPlatform: LogPlatformFilter) => {
    setPlatform(nextPlatform);
    setPage(1);
  };

  const handleActionTypeChange = (nextAction: string) => {
    setActionType(nextAction);
    setPage(1);
  };

  const handleExportCsv = () => {
    if (logs.length === 0) return;
    exportRowsToCsv(
      `activity_logs_page_${page}.csv`,
      [
        'Timestamp',
        'Platform',
        'Actor Name',
        'Actor Role',
        'Employee Code',
        'Action',
        'Territory',
        'Description',
      ],
      logs.map((entry) => [
        formatLogTimestamp(entry.created_at || entry.timestamp),
        entry.source_platform,
        entry.actor_name,
        entry.actor_role || '',
        entry.actor_code || '',
        formatActionLabel(entry.action_type),
        entry.territory_name || '',
        entry.description || '',
      ]),
    );
  };

  return (
    <DashboardShell
      title="Activity Logs"
      subtitle="Unified audit trail across mobile field operations and web portal actions"
      onRefresh={() => void fetchLogs(true)}
      isRefreshing={refreshing || loading}
      adminOnly
    >
      <div className="space-y-5">
        {/* Top Filter Bar */}
        <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm xl:flex-row xl:items-center xl:justify-between">
          {/* Platform Segmented Filter */}
          <div className="inline-flex flex-wrap rounded-lg border border-slate-200 bg-slate-50 p-1">
            {(
              [
                { value: 'ALL', label: 'All' },
                { value: 'APP', label: 'Mobile App' },
                { value: 'WEB', label: 'Web Portal' },
              ] as const
            ).map((pill) => {
              const active = platform === pill.value;
              return (
                <button
                  key={pill.value}
                  type="button"
                  onClick={() => handlePlatformChange(pill.value)}
                  className={`inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-xs font-semibold transition-colors ${
                    active
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {pill.value === 'APP' && <Smartphone className="h-3.5 w-3.5" />}
                  {pill.value === 'WEB' && <Globe className="h-3.5 w-3.5" />}
                  <span>{pill.label}</span>
                </button>
              );
            })}
          </div>

          {/* Action Type, Debounced Search, Refresh & CSV Export */}
          <div className="flex flex-1 flex-wrap items-center gap-2.5 xl:justify-end">
            <select
              value={actionType}
              onChange={(e) => handleActionTypeChange(e.target.value)}
              aria-label="Filter by action type"
              className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 sm:w-52"
            >
              {ACTION_TYPES.map((type) => (
                <option key={type} value={type}>
                  {type === 'ALL' ? 'All Action Types' : formatActionLabel(type)}
                </option>
              ))}
            </select>

            <div className="relative w-full sm:max-w-xs">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search actor, action, or description..."
                className="h-10 w-full rounded-lg border border-slate-300 bg-white pl-10 pr-8 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
              />
              {searchInput && (
                <button
                  type="button"
                  onClick={() => setSearchInput('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                  aria-label="Clear search"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <button
              type="button"
              disabled={refreshing || loading}
              onClick={() => void fetchLogs(true)}
              className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 text-slate-500 ${
                  refreshing ? 'animate-spin text-blue-600' : ''
                }`}
              />
              <span>Refresh</span>
            </button>

            <button
              type="button"
              disabled={loading || logs.length === 0}
              onClick={handleExportCsv}
              className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5 text-blue-600" />
              <span>Export CSV</span>
            </button>
          </div>
        </div>

        {/* Logs Content */}
        {loading && logs.length === 0 ? (
          <div className="h-96 animate-pulse rounded-xl border border-slate-200 bg-white shadow-sm" />
        ) : error && logs.length === 0 ? (
          <div className="rounded-xl border border-red-200 bg-white p-6 shadow-sm">
            <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
              <div className="flex items-start gap-3">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">
                    Unable to load activity logs
                  </h2>
                  <p className="mt-1 text-sm text-slate-600">{error}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void fetchLogs(false)}
                className="inline-flex h-9 shrink-0 items-center rounded-lg bg-blue-600 px-4 text-sm font-medium text-white hover:bg-blue-700"
              >
                Retry
              </button>
            </div>
          </div>
        ) : logs.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white px-6 py-14 text-center shadow-sm">
            <ClipboardList className="h-8 w-8 text-slate-400" />
            <p className="mt-3 text-sm font-medium text-slate-800">
              No activity logs found
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Try changing the platform filter, action type, or search terms.
            </p>
          </div>
        ) : (
          <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            {/* Desktop Audit Table */}
            <div className="hidden overflow-x-auto lg:block">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                    <th className="px-5 py-3">Timestamp</th>
                    <th className="px-4 py-3">Platform</th>
                    <th className="px-4 py-3">Actor</th>
                    <th className="px-4 py-3">Action</th>
                    <th className="px-4 py-3">Territory</th>
                    <th className="px-5 py-3">Description</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {logs.map((entry) => (
                    <tr
                      key={String(entry.log_id)}
                      className="transition-colors hover:bg-slate-50/80"
                    >
                      <td className="whitespace-nowrap px-5 py-3.5 text-xs text-slate-500 tabular-nums">
                        {formatLogTimestamp(entry.created_at || entry.timestamp)}
                      </td>
                      <td className="px-4 py-3.5">
                        <PlatformBadge platform={entry.source_platform} />
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="text-xs font-medium text-slate-900">
                            {entry.actor_name}
                          </p>
                          {entry.actor_role && (
                            <span
                              className={`inline-flex rounded border px-1.5 py-0.5 text-[10px] font-semibold uppercase ${roleBadgeStyle(entry.actor_role)}`}
                            >
                              {entry.actor_role}
                            </span>
                          )}
                        </div>
                        {entry.actor_code && (
                          <p className="mt-0.5 font-mono text-[11px] text-slate-500">
                            {entry.actor_code}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          className={`inline-flex rounded border px-2 py-0.5 text-[11px] font-semibold uppercase ${actionBadgeStyle(entry.action_type)}`}
                        >
                          {formatActionLabel(entry.action_type)}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-600">
                        {entry.territory_name || '—'}
                      </td>
                      <td className="max-w-md px-5 py-3.5 text-xs leading-relaxed text-slate-700">
                        {entry.description || '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile & Tablet Cards */}
            <div className="divide-y divide-slate-200 lg:hidden">
              {logs.map((entry) => (
                <div key={String(entry.log_id)} className="space-y-2.5 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <PlatformBadge platform={entry.source_platform} />
                      <span
                        className={`rounded border px-2 py-0.5 text-[10px] font-semibold uppercase ${actionBadgeStyle(entry.action_type)}`}
                      >
                        {formatActionLabel(entry.action_type)}
                      </span>
                    </div>
                    <span className="text-[11px] text-slate-500 tabular-nums">
                      {formatLogTimestamp(entry.created_at || entry.timestamp)}
                    </span>
                  </div>

                  <p className="text-xs leading-relaxed text-slate-700">
                    {entry.description || '—'}
                  </p>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-medium text-slate-800">{entry.actor_name}</span>
                      {entry.actor_role && (
                        <span
                          className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold uppercase ${roleBadgeStyle(entry.actor_role)}`}
                        >
                          {entry.actor_role}
                        </span>
                      )}
                      {entry.actor_code && (
                        <span className="font-mono text-slate-500">{entry.actor_code}</span>
                      )}
                    </div>
                    {entry.territory_name && <span>{entry.territory_name}</span>}
                  </div>
                </div>
              ))}
            </div>

            {/* Pagination Footer */}
            <div className="flex flex-col items-center justify-between gap-3 border-t border-slate-200 px-5 py-3.5 sm:flex-row">
              <p className="text-xs text-slate-500 tabular-nums">
                Page <span className="font-semibold text-slate-900">{page}</span> of{' '}
                <span className="font-semibold text-slate-900">{totalPages}</span> • Total{' '}
                <span className="font-semibold text-slate-900">
                  {total.toLocaleString()}
                </span>{' '}
                logs
              </p>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={page <= 1 || loading}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  <span>Previous</span>
                </button>

                <button
                  type="button"
                  disabled={page >= totalPages || loading}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <span>Next</span>
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </section>
        )}
      </div>
    </DashboardShell>
  );
}

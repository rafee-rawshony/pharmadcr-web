'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Globe,
  RefreshCw,
  Search,
  Smartphone,
  X,
} from 'lucide-react';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { ApiError, logsApi } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { ActivityLogEntry, LogPlatformFilter } from '@/types/admin';

const ACTION_TYPES = [
  'ALL',
  'DOCTOR_CALL',
  'PRESCRIPTION_SUBMITTED',
  'NEW_DOCTOR_REQUEST',
  'DOCTOR_VERIFIED',
  'TOUR_PLAN_ASSIGNED',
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

function PlatformBadge({ platform }: { platform: string }) {
  const isApp = platform === 'APP';
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
        isApp
          ? 'border-[#3B82F6]/40 bg-[#3B82F6]/15 text-[#3B82F6]'
          : 'border-[#10B981]/40 bg-[#10B981]/15 text-[#10B981]'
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

export default function ActivityLogsPage() {
  const { isAuthenticated, isLoading: authLoading } = useAuth();

  const [logs, setLogs] = useState<ActivityLogEntry[]>([]);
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
      if (isManualRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);

      try {
        const res = await logsApi.list({
          source_platform: platform,
          action_type: actionType,
          search: debouncedSearch || undefined,
          page,
          limit: PAGE_LIMIT,
        });
        setLogs(res.logs);
        setTotal(res.total);
        setTotalPages(res.total_pages);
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
    [platform, actionType, debouncedSearch, page],
  );

  useEffect(() => {
    if (authLoading || !isAuthenticated) return;
    void fetchLogs(false);
  }, [authLoading, isAuthenticated, fetchLogs]);

  const handlePlatformChange = (nextPlatform: LogPlatformFilter) => {
    setPlatform(nextPlatform);
    setPage(1);
  };

  const handleActionTypeChange = (nextAction: string) => {
    setActionType(nextAction);
    setPage(1);
  };

  return (
    <DashboardShell
      title="Activity Logs"
      subtitle="Unified audit trail across mobile field operations and web portal actions"
      onRefresh={() => void fetchLogs(true)}
      isRefreshing={refreshing || loading}
    >
      <div className="space-y-5">
        {/* Top Filter Bar */}
        <div className="flex flex-col gap-3 rounded-xl border border-[#1F2937] bg-[#131A29] p-4 xl:flex-row xl:items-center xl:justify-between">
          {/* Platform Pills */}
          <div className="flex flex-wrap items-center gap-1.5">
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
                  className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-colors ${
                    active
                      ? 'border-[#3B82F6] bg-[#3B82F6]/15 text-white'
                      : 'border-[#1F2937] bg-[#0B0F19] text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {pill.value === 'APP' && (
                    <Smartphone className="h-3.5 w-3.5 text-[#3B82F6]" />
                  )}
                  {pill.value === 'WEB' && (
                    <Globe className="h-3.5 w-3.5 text-[#10B981]" />
                  )}
                  <span>{pill.label}</span>
                </button>
              );
            })}
          </div>

          {/* Action Type, Search, and Refresh */}
          <div className="flex flex-1 flex-col gap-3 sm:flex-row sm:items-center xl:justify-end">
            <select
              value={actionType}
              onChange={(e) => handleActionTypeChange(e.target.value)}
              aria-label="Filter by action type"
              className="h-10 rounded-lg border border-[#1F2937] bg-[#0B0F19] px-3 text-xs font-medium text-white outline-none focus:border-[#3B82F6] sm:w-56"
            >
              {ACTION_TYPES.map((type) => (
                <option key={type} value={type}>
                  {type === 'ALL' ? 'All Action Types' : formatActionLabel(type)}
                </option>
              ))}
            </select>

            <div className="relative w-full sm:max-w-xs">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search description or actor..."
                className="h-10 w-full rounded-lg border border-[#1F2937] bg-[#0B0F19] pl-10 pr-8 text-sm text-white placeholder-slate-500 outline-none focus:border-[#3B82F6]"
              />
              {searchInput && (
                <button
                  type="button"
                  onClick={() => setSearchInput('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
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
              className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-[#1F2937] bg-[#0B0F19] px-3.5 text-xs font-medium text-slate-200 transition-colors hover:border-slate-600 hover:text-white disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 text-slate-400 ${
                  refreshing ? 'animate-spin text-[#3B82F6]' : ''
                }`}
              />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {/* Logs Content */}
        {loading && logs.length === 0 ? (
          <div className="h-96 animate-pulse rounded-xl border border-[#1F2937] bg-[#131A29]" />
        ) : error && logs.length === 0 ? (
          <div className="rounded-xl border border-[#EF4444]/30 bg-[#131A29] p-6">
            <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
              <div className="flex items-start gap-3">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#EF4444]" />
                <div>
                  <h2 className="text-sm font-semibold text-white">
                    Unable to load activity logs
                  </h2>
                  <p className="mt-1 text-sm text-slate-400">{error}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void fetchLogs(false)}
                className="inline-flex h-9 shrink-0 items-center rounded-lg bg-[#3B82F6] px-4 text-sm font-medium text-white hover:bg-blue-600"
              >
                Retry
              </button>
            </div>
          </div>
        ) : logs.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-[#1F2937] bg-[#131A29] px-6 py-14 text-center">
            <ClipboardList className="h-8 w-8 text-slate-600" />
            <p className="mt-3 text-sm font-medium text-slate-300">
              No activity logs found
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Try changing the platform filter, action type, or search terms.
            </p>
          </div>
        ) : (
          <section className="rounded-xl border border-[#1F2937] bg-[#131A29]">
            {/* Desktop Table */}
            <div className="hidden overflow-x-auto lg:block">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-[#1F2937] bg-[#0B0F19]/40 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    <th className="px-5 py-3">Timestamp</th>
                    <th className="px-4 py-3">Platform</th>
                    <th className="px-4 py-3">Action Type</th>
                    <th className="px-4 py-3">Actor</th>
                    <th className="px-4 py-3">Territory</th>
                    <th className="px-5 py-3">Description</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1F2937]">
                  {logs.map((entry) => (
                    <tr
                      key={String(entry.id)}
                      className="transition-colors hover:bg-[#0B0F19]/40"
                    >
                      <td className="whitespace-nowrap px-5 py-3.5 text-xs text-slate-400 tabular-nums">
                        {formatLogTimestamp(entry.timestamp)}
                      </td>
                      <td className="px-4 py-3.5">
                        <PlatformBadge platform={entry.source_platform} />
                      </td>
                      <td className="px-4 py-3.5">
                        <span className="inline-flex rounded border border-[#1F2937] bg-[#0B0F19] px-2 py-0.5 font-mono text-[11px] text-slate-200">
                          {entry.action_type}
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        <p className="text-xs font-medium text-white">
                          {entry.actor_name}
                        </p>
                        {(entry.actor_code || entry.actor_role) && (
                          <p className="mt-0.5 text-[11px] text-slate-400">
                            {[entry.actor_code, entry.actor_role]
                              .filter(Boolean)
                              .join(' · ')}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-300">
                        {entry.territory_name || '—'}
                      </td>
                      <td className="max-w-md px-5 py-3.5 text-xs leading-relaxed text-slate-200">
                        {entry.description || '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile & Tablet Cards */}
            <div className="divide-y divide-[#1F2937] lg:hidden">
              {logs.map((entry) => (
                <div key={String(entry.id)} className="space-y-2.5 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <PlatformBadge platform={entry.source_platform} />
                      <span className="rounded border border-[#1F2937] bg-[#0B0F19] px-2 py-0.5 font-mono text-[10px] text-slate-300">
                        {entry.action_type}
                      </span>
                    </div>
                    <span className="text-[11px] text-slate-400 tabular-nums">
                      {formatLogTimestamp(entry.timestamp)}
                    </span>
                  </div>

                  <p className="text-xs leading-relaxed text-slate-200">
                    {entry.description || '—'}
                  </p>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                    <span>
                      {entry.actor_name}
                      {entry.actor_code || entry.actor_role
                        ? ` (${[entry.actor_code, entry.actor_role]
                            .filter(Boolean)
                            .join(' · ')})`
                        : ''}
                    </span>
                    {entry.territory_name && <span>{entry.territory_name}</span>}
                  </div>
                </div>
              ))}
            </div>

            {/* Pagination Footer */}
            <div className="flex flex-col items-center justify-between gap-3 border-t border-[#1F2937] px-5 py-3.5 sm:flex-row">
              <p className="text-xs text-slate-400 tabular-nums">
                Showing page <span className="font-semibold text-white">{page}</span>{' '}
                of <span className="font-semibold text-white">{totalPages}</span> ·{' '}
                <span className="font-semibold text-white">
                  {total.toLocaleString()}
                </span>{' '}
                total records
              </p>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={page <= 1 || loading}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#1F2937] bg-[#0B0F19] px-3 text-xs font-medium text-slate-200 hover:border-slate-600 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  <span>Previous</span>
                </button>

                <button
                  type="button"
                  disabled={page >= totalPages || loading}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#1F2937] bg-[#0B0F19] px-3 text-xs font-medium text-slate-200 hover:border-slate-600 disabled:cursor-not-allowed disabled:opacity-40"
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

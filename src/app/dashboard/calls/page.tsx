'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  Calendar,
  Clock,
  FileText,
  Filter,
  MapPin,
  Navigation,
  PhoneCall,
  Pill,
  Search,
  User,
  X,
  ZoomIn,
} from 'lucide-react';
import { DateRangeFilter, DateRangeValue } from '@/components/DateRangeFilter';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { MultiRxViewerModal } from '@/components/MultiRxViewerModal';
import { ApiError, callsApi, reportsApi } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import {
  CallPrescriptionEntry,
  MpoCallEntry,
  ReportFilterMpoOption,
  RxCallReportItem,
  RxCallsReportSummary,
} from '@/types/dashboard';

type CallsTab = 'DETAIL' | 'RX';

function formatCallDateTime(rawDate?: string | null, fallbackDate?: string): string {
  const value = rawDate || fallbackDate;
  if (!value) return 'Date N/A';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatDateOnly(raw?: string | null): string {
  if (!raw) return 'N/A';
  const parsed = new Date(`${raw}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return raw;
  return parsed.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function formatShiftLabel(rawShift?: string | null): string {
  const upper = String(rawShift || '').trim().toUpperCase();
  if (upper === 'MORNING') return 'Morning';
  if (upper === 'EVENING') return 'Evening';
  if (upper === 'BOTH') return 'Both';
  return rawShift ? String(rawShift) : 'N/A';
}

function getCallPrescriptions(call: MpoCallEntry): CallPrescriptionEntry[] {
  const fromArray = (call.prescriptions ?? []).filter((rx) => Boolean(rx?.image_url));
  if (fromArray.length > 0) return fromArray;
  if (call.prescription_photo_url) {
    return [{ image_url: call.prescription_photo_url, items: [] }];
  }
  return [];
}

// MPO Calls workspace with Detail Calls (1 Call = 1 Row) and focused Rx Calls tabs
export default function MpoCallsPage() {
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const [activeTab, setActiveTab] = useState<CallsTab>('DETAIL');

  // Shared toolbar filters
  const [dateRange, setDateRange] = useState<DateRangeValue>({
    fromDate: '',
    toDate: '',
  });
  const [selectedMpoId, setSelectedMpoId] = useState<number | ''>('');
  const [shiftFilter, setShiftFilter] = useState<'ALL' | 'MORNING' | 'EVENING'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  // Filter options
  const [mpoOptions, setMpoOptions] = useState<ReportFilterMpoOption[]>([]);

  // Detail calls state
  const [calls, setCalls] = useState<MpoCallEntry[]>([]);

  // Rx calls state
  const [rxCalls, setRxCalls] = useState<RxCallReportItem[]>([]);
  const [rxSummary, setRxSummary] = useState<RxCallsReportSummary>({
    total_rx_calls: 0,
    total_rx_photos: 0,
    unique_doctors: 0,
    unique_brands: 0,
  });

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Shared Multi-Rx viewer modal target
  const [rxModalTarget, setRxModalTarget] = useState<{
    title: string;
    subtitle: string;
    prescriptions: CallPrescriptionEntry[];
    rxCount: number;
  } | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchQuery.trim());
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchQuery]);

  useEffect(() => {
    if (authLoading || !isAuthenticated) return;
    let cancelled = false;
    reportsApi
      .getFilterMpos()
      .then((list) => {
        if (!cancelled) setMpoOptions(list);
      })
      .catch(() => {
        // Non-blocking filter dropdown
      });
    return () => {
      cancelled = true;
    };
  }, [authLoading, isAuthenticated]);

  const fetchTabData = useCallback(
    async (isManualRefresh = false) => {
      if (isManualRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);

      try {
        if (activeTab === 'DETAIL') {
          const list = await callsApi.getManagerCalls({
            shift: shiftFilter === 'ALL' ? '' : shiftFilter,
            mpo_id: selectedMpoId === '' ? undefined : selectedMpoId,
            from_date: dateRange.fromDate || undefined,
            to_date: dateRange.toDate || undefined,
            limit: 150,
          });
          setCalls(list);
        } else {
          const res = await reportsApi.getRxCalls({
            from_date: dateRange.fromDate || undefined,
            to_date: dateRange.toDate || undefined,
            mpo_id: selectedMpoId === '' ? undefined : selectedMpoId,
            search: debouncedSearch || undefined,
          });
          setRxCalls(res.items);
          setRxSummary(res.summary);
        }
      } catch (err) {
        const msg =
          err instanceof ApiError || err instanceof Error
            ? err.message
            : 'Failed to load calls data.';
        setError(msg);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [
      activeTab,
      shiftFilter,
      selectedMpoId,
      dateRange.fromDate,
      dateRange.toDate,
      debouncedSearch,
    ],
  );

  useEffect(() => {
    if (authLoading || !isAuthenticated) return;
    void fetchTabData(false);
  }, [authLoading, isAuthenticated, fetchTabData]);

  const filteredDetailCalls = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return calls;

    return calls.filter((call) =>
      [
        call.doctor_name,
        call.chamber_name,
        call.chamber_address,
        call.mpo_name,
        call.mpo_username,
        call.territory_name,
        ...call.target_brands.map((b) => b.brand_name),
        ...call.promotional_items.map((p) => p.name),
        ...(call.work_with ?? []),
      ]
        .filter(Boolean)
        .some((field) => String(field).toLowerCase().includes(q)),
    );
  }, [calls, searchQuery]);

  return (
    <DashboardShell
      title="MPO Calls"
      subtitle="Monitor direct doctor calls, Work With accompaniment, promotional items, and captured Rx"
      onRefresh={() => void fetchTabData(true)}
      isRefreshing={refreshing || loading}
    >
      <div className="space-y-5">
        {/* Top Switcher + Filter Toolbar */}
        <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3.5">
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-1">
              {(
                [
                  { id: 'DETAIL', label: 'Detail Calls' },
                  { id: 'RX', label: 'Rx Calls' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`rounded-md px-4 py-1.5 text-xs font-semibold transition-colors ${
                    activeTab === tab.id
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <span className="shrink-0 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 tabular-nums">
              {activeTab === 'DETAIL'
                ? `${filteredDetailCalls.length} Call${filteredDetailCalls.length === 1 ? '' : 's'}`
                : `${rxCalls.length} Rx Call${rxCalls.length === 1 ? '' : 's'}`}
            </span>
          </div>

          <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
            <div className="flex flex-1 flex-wrap items-center gap-2.5">
              <div className="relative w-full sm:max-w-xs">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={
                    activeTab === 'DETAIL'
                      ? 'Search doctor, MPO, chamber, brand...'
                      : 'Search doctor, MPO, chamber, tagged brand...'
                  }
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

              <div className="relative">
                <User className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <select
                  value={selectedMpoId}
                  onChange={(e) =>
                    setSelectedMpoId(e.target.value ? Number(e.target.value) : '')
                  }
                  aria-label="Filter by MPO"
                  className="h-10 appearance-none rounded-lg border border-slate-300 bg-white pl-9 pr-8 text-xs font-medium text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                >
                  <option value="">All MPOs</option>
                  {mpoOptions.map((m) => (
                    <option key={m.mpo_id} value={m.mpo_id}>
                      {m.full_name}
                      {m.sap_employee_code ? ` (${m.sap_employee_code})` : ''}
                    </option>
                  ))}
                </select>
              </div>

              {activeTab === 'DETAIL' && (
                <div className="relative">
                  <Filter className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <select
                    value={shiftFilter}
                    onChange={(e) =>
                      setShiftFilter(e.target.value as 'ALL' | 'MORNING' | 'EVENING')
                    }
                    aria-label="Filter by shift"
                    className="h-10 appearance-none rounded-lg border border-slate-300 bg-white pl-9 pr-8 text-xs font-medium text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                  >
                    <option value="ALL">All Shifts</option>
                    <option value="MORNING">Morning Shift</option>
                    <option value="EVENING">Evening Shift</option>
                  </select>
                </div>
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

        {/* Rx Calls Summary Strip */}
        {activeTab === 'RX' && (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              { label: 'Total Rx Calls', value: rxSummary.total_rx_calls },
              { label: 'Total Rx Photos', value: rxSummary.total_rx_photos },
              { label: 'Unique Doctors', value: rxSummary.unique_doctors },
              { label: 'Unique Brands', value: rxSummary.unique_brands },
            ].map((stat) => (
              <div
                key={stat.label}
                className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm"
              >
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  {stat.label}
                </p>
                <p className="mt-1 text-xl font-bold text-slate-900 tabular-nums">
                  {stat.value}
                </p>
              </div>
            ))}
          </div>
        )}

        {/* Content States */}
        {loading ? (
          <div className="h-72 animate-pulse rounded-xl border border-slate-200 bg-white p-5 shadow-sm" />
        ) : error ? (
          <div className="rounded-xl border border-red-200 bg-white p-6 shadow-sm">
            <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
              <div className="flex items-start gap-3">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">
                    Unable to load {activeTab === 'DETAIL' ? 'MPO Calls' : 'Rx Calls'}
                  </h2>
                  <p className="mt-1 text-sm text-slate-600">{error}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void fetchTabData(false)}
                className="inline-flex h-9 shrink-0 items-center rounded-lg bg-blue-600 px-4 text-sm font-medium text-white hover:bg-blue-700"
              >
                Retry
              </button>
            </div>
          </div>
        ) : activeTab === 'DETAIL' ? (
          /* ================= DETAIL CALLS TAB (1 Call = 1 Row) ================= */
          filteredDetailCalls.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white px-6 py-14 text-center shadow-sm">
              <div className="flex h-12 w-12 items-center justify-center rounded-full border border-blue-200 bg-blue-50 text-blue-600">
                <PhoneCall className="h-5 w-5" />
              </div>
              <h2 className="mt-4 text-base font-semibold text-slate-900">
                No MPO calls match the selected filters
              </h2>
              <p className="mt-1 max-w-md text-xs text-slate-500">
                Adjust your date range, MPO, shift, or search filter.
              </p>
            </div>
          ) : (
            <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
              {/* Desktop Table */}
              <div className="hidden overflow-x-auto lg:block">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                      <th className="px-4 py-3">MPO &amp; Territory</th>
                      <th className="px-4 py-3">Doctor &amp; Chamber</th>
                      <th className="px-4 py-3">Shift &amp; Time</th>
                      <th className="px-4 py-3">Work With</th>
                      <th className="px-4 py-3">Target Brands</th>
                      <th className="px-4 py-3">Promo Items</th>
                      <th className="px-4 py-3">GPS Verification</th>
                      <th className="px-4 py-3 text-right">Rx Photo</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 align-top">
                    {filteredDetailCalls.map((call) => {
                      const shiftText = formatShiftLabel(call.visit_shift);
                      const isMorning = shiftText.toUpperCase() === 'MORNING';
                      const gpsAcc =
                        call.gps_accuracy !== null && call.gps_accuracy !== undefined
                          ? `±${call.gps_accuracy.toFixed(1)}m`
                          : call.distance_meters !== null &&
                              call.distance_meters !== undefined
                            ? `${Math.round(call.distance_meters)}m dist`
                            : null;

                      const callPrescriptions = getCallPrescriptions(call);
                      const totalRxCount = Math.max(
                        callPrescriptions.length,
                        call.rx_count ?? 0,
                      );
                      const firstRx = callPrescriptions[0] ?? null;

                      return (
                        <tr key={call.visit_id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-3.5">
                            <p className="font-medium text-slate-900">{call.mpo_name}</p>
                            {call.mpo_username && (
                              <p className="text-xs text-slate-500">@{call.mpo_username}</p>
                            )}
                            {call.territory_name && (
                              <p className="mt-1 inline-flex items-center gap-1 text-xs text-slate-600">
                                <MapPin className="h-3 w-3 text-slate-400" />
                                <span>{call.territory_name}</span>
                              </p>
                            )}
                          </td>

                          <td className="px-4 py-3.5">
                            <p className="font-semibold text-slate-900">{call.doctor_name}</p>
                            {call.chamber_name && (
                              <p className="mt-0.5 flex items-center gap-1 text-xs font-medium text-slate-700">
                                <Building2 className="h-3 w-3 shrink-0 text-slate-400" />
                                <span>{call.chamber_name}</span>
                              </p>
                            )}
                            {call.chamber_address && (
                              <p className="mt-0.5 max-w-xs text-xs text-slate-500">
                                {call.chamber_address}
                              </p>
                            )}
                          </td>

                          <td className="px-4 py-3.5 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-semibold uppercase ${
                                isMorning
                                  ? 'border-blue-200 bg-blue-50 text-blue-700'
                                  : 'border-amber-200 bg-amber-50 text-amber-700'
                              }`}
                            >
                              <Clock className="h-3 w-3" />
                              <span>{shiftText}</span>
                            </span>
                            <p className="mt-1.5 text-xs text-slate-600">
                              {formatCallDateTime(call.check_in_time, call.visit_date)}
                            </p>
                          </td>

                          <td className="px-4 py-3.5">
                            {(call.work_with ?? []).length > 0 ? (
                              <div className="flex flex-wrap gap-1">
                                {(call.work_with ?? []).map((person, idx) => (
                                  <span
                                    key={`ww-${idx}`}
                                    className="inline-flex rounded border border-indigo-200 bg-indigo-50 px-1.5 py-0.5 text-[11px] font-medium text-indigo-700 whitespace-nowrap"
                                  >
                                    {person}
                                  </span>
                                ))}
                              </div>
                            ) : (
                              <span className="text-xs text-slate-400">—</span>
                            )}
                          </td>

                          <td className="px-4 py-3.5">
                            {call.target_brands.length > 0 ? (
                              <ul className="space-y-1 text-xs text-slate-700">
                                {call.target_brands.map((brand, idx) => (
                                  <li key={`tb-${idx}`} className="flex items-start gap-1.5">
                                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-blue-500" />
                                    <span className="font-medium text-slate-800">
                                      {brand.brand_name || `Brand #${brand.product_id}`}
                                    </span>
                                  </li>
                                ))}
                              </ul>
                            ) : (
                              <span className="text-xs text-slate-400">None</span>
                            )}
                          </td>

                          <td className="px-4 py-3.5">
                            {call.promotional_items.length > 0 ? (
                              <ul className="space-y-1 text-xs text-slate-700">
                                {call.promotional_items.map((item, idx) => (
                                  <li key={`pi-${idx}`} className="flex items-start gap-1.5">
                                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" />
                                    <span>
                                      <span className="font-medium text-slate-800">
                                        {item.name || `Item #${item.item_id}`}
                                      </span>{' '}
                                      <span className="text-slate-500">×{item.quantity}</span>
                                    </span>
                                  </li>
                                ))}
                              </ul>
                            ) : (
                              <span className="text-xs text-slate-400">None</span>
                            )}
                          </td>

                          <td className="px-4 py-3.5 text-xs text-slate-600">
                            <div className="flex items-start gap-1.5">
                              <Navigation className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-600" />
                              <div>
                                <p className="font-medium text-slate-800">
                                  {call.gps_location_name || 'GPS Logged'}
                                </p>
                                <p className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                                  {gpsAcc || 'Accuracy N/A'}
                                </p>
                              </div>
                            </div>
                          </td>

                          <td className="px-4 py-3.5 text-right">
                            {firstRx ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setRxModalTarget({
                                    title: call.doctor_name,
                                    subtitle: `MPO: ${call.mpo_name} · ${formatCallDateTime(call.check_in_time, call.visit_date)}`,
                                    prescriptions: callPrescriptions,
                                    rxCount: totalRxCount,
                                  })
                                }
                                className="group inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white p-1 pr-2.5 text-left transition-colors hover:border-blue-400 hover:bg-blue-50/40"
                                title={`Inspect ${totalRxCount} prescription${totalRxCount > 1 ? 's' : ''}`}
                              >
                                <div className="relative h-12 w-14 shrink-0 overflow-hidden rounded-md border border-slate-200 bg-slate-100">
                                  {/* eslint-disable-next-line @next/next/no-img-element */}
                                  <img
                                    src={firstRx.image_url}
                                    alt="Prescription preview"
                                    className="h-full w-full object-cover transition-transform group-hover:scale-105"
                                  />
                                </div>
                                <span className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700 tabular-nums">
                                  <ZoomIn className="h-3 w-3" />
                                  {totalRxCount} Rx
                                </span>
                              </button>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] text-slate-400">
                                <FileText className="h-3 w-3" />
                                <span>No Rx</span>
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile & Tablet Cards */}
              <div className="divide-y divide-slate-200 lg:hidden">
                {filteredDetailCalls.map((call) => {
                  const shiftText = formatShiftLabel(call.visit_shift);
                  const isMorning = shiftText.toUpperCase() === 'MORNING';
                  const mobileRxList = getCallPrescriptions(call);
                  const mobileRxCount = Math.max(mobileRxList.length, call.rx_count ?? 0);
                  const mobileFirstRx = mobileRxList[0] ?? null;

                  return (
                    <div key={call.visit_id} className="space-y-3 p-4">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="text-sm font-semibold text-slate-900">
                            {call.doctor_name}
                          </p>
                          <p className="text-xs text-slate-600">
                            {call.chamber_name || call.chamber_address || 'Chamber'}
                          </p>
                          <p className="mt-1 flex items-center gap-1 text-xs text-slate-500">
                            <User className="h-3 w-3" />
                            <span>
                              {call.mpo_name}
                              {call.territory_name ? ` · ${call.territory_name}` : ''}
                            </span>
                          </p>
                        </div>

                        <span
                          className={`shrink-0 rounded border px-2 py-0.5 text-[10px] font-semibold uppercase ${
                            isMorning
                              ? 'border-blue-200 bg-blue-50 text-blue-700'
                              : 'border-amber-200 bg-amber-50 text-amber-700'
                          }`}
                        >
                          {shiftText}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="h-3.5 w-3.5 text-slate-400" />
                          <span>{formatCallDateTime(call.check_in_time, call.visit_date)}</span>
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Navigation className="h-3.5 w-3.5 text-blue-600" />
                          <span>
                            {call.gps_location_name || 'GPS Logged'}
                            {call.gps_accuracy ? ` (±${call.gps_accuracy.toFixed(1)}m)` : ''}
                          </span>
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 text-xs">
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                          Work With:
                        </span>
                        {(call.work_with ?? []).length > 0 ? (
                          (call.work_with ?? []).map((person, idx) => (
                            <span
                              key={`mww-${idx}`}
                              className="inline-flex rounded border border-indigo-200 bg-indigo-50 px-1.5 py-0.5 text-[11px] font-medium text-indigo-700"
                            >
                              {person}
                            </span>
                          ))
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </div>

                      {(call.target_brands.length > 0 || call.promotional_items.length > 0) && (
                        <div className="grid gap-3 rounded-lg border border-slate-100 bg-slate-50/70 p-2.5 sm:grid-cols-2">
                          <div>
                            <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                              Target Brands
                            </p>
                            {call.target_brands.length > 0 ? (
                              <ul className="mt-1 space-y-0.5 text-xs text-slate-700">
                                {call.target_brands.map((brand, idx) => (
                                  <li key={`mtb-${idx}`} className="flex items-start gap-1.5">
                                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-blue-500" />
                                    <span>{brand.brand_name || `Brand #${brand.product_id}`}</span>
                                  </li>
                                ))}
                              </ul>
                            ) : (
                              <p className="mt-1 text-xs text-slate-400">None</p>
                            )}
                          </div>
                          <div>
                            <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                              Promo Items
                            </p>
                            {call.promotional_items.length > 0 ? (
                              <ul className="mt-1 space-y-0.5 text-xs text-slate-700">
                                {call.promotional_items.map((item, idx) => (
                                  <li key={`mpi-${idx}`} className="flex items-start gap-1.5">
                                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" />
                                    <span>
                                      {item.name || `Item #${item.item_id}`}{' '}
                                      <span className="text-slate-500">×{item.quantity}</span>
                                    </span>
                                  </li>
                                ))}
                              </ul>
                            ) : (
                              <p className="mt-1 text-xs text-slate-400">None</p>
                            )}
                          </div>
                        </div>
                      )}

                      {mobileFirstRx && (
                        <button
                          type="button"
                          onClick={() =>
                            setRxModalTarget({
                              title: call.doctor_name,
                              subtitle: `MPO: ${call.mpo_name} · ${formatCallDateTime(call.check_in_time, call.visit_date)}`,
                              prescriptions: mobileRxList,
                              rxCount: mobileRxCount,
                            })
                          }
                          className="inline-flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 p-1.5 pr-3 text-xs font-semibold text-blue-700 hover:bg-blue-100/70"
                        >
                          <div className="h-9 w-11 overflow-hidden rounded border border-blue-200 bg-white">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={mobileFirstRx.image_url}
                              alt="Prescription thumbnail"
                              className="h-full w-full object-cover"
                            />
                          </div>
                          <ZoomIn className="h-3.5 w-3.5" />
                          <span>View Prescriptions ({mobileRxCount} Rx)</span>
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )
        ) : /* ================= RX CALLS TAB ================= */
        rxCalls.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white px-6 py-14 text-center shadow-sm">
            <div className="flex h-12 w-12 items-center justify-center rounded-full border border-blue-200 bg-blue-50 text-blue-600">
              <FileText className="h-5 w-5" />
            </div>
            <h2 className="mt-4 text-base font-semibold text-slate-900">
              No Rx calls match the selected filters
            </h2>
            <p className="mt-1 max-w-md text-xs text-slate-500">
              Adjust your date range, MPO, or search filter to inspect submitted prescriptions.
            </p>
          </div>
        ) : (
          <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="hidden overflow-x-auto lg:block">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3">MPO &amp; Territory</th>
                    <th className="px-4 py-3">Doctor</th>
                    <th className="px-4 py-3">Chamber</th>
                    <th className="px-4 py-3">Tagged Brands</th>
                    <th className="px-4 py-3 text-right">Prescriptions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 align-top">
                  {rxCalls.map((item) => {
                    const firstRx = item.prescriptions[0] ?? null;
                    return (
                      <tr key={item.visit_id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3.5 text-xs font-medium text-slate-800 whitespace-nowrap">
                          {formatDateOnly(item.visit_date)}
                        </td>

                        <td className="px-4 py-3.5">
                          <p className="font-medium text-slate-900">{item.mpo_name}</p>
                          {item.employee_code && (
                            <p className="text-xs text-slate-500">@{item.employee_code}</p>
                          )}
                          {item.territory_name && (
                            <p className="mt-1 inline-flex items-center gap-1 text-xs text-slate-600">
                              <MapPin className="h-3 w-3 text-slate-400" />
                              <span>{item.territory_name}</span>
                            </p>
                          )}
                        </td>

                        <td className="px-4 py-3.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="font-semibold text-slate-900">{item.doctor_name}</p>
                            <span
                              className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
                                item.is_qualified
                                  ? 'border-blue-200 bg-blue-50 text-blue-700'
                                  : 'border-slate-200 bg-slate-100 text-slate-600'
                              }`}
                            >
                              {item.is_qualified ? 'Qualified' : 'Non-Qualified'}
                            </span>
                          </div>
                          {(item.degree || item.specialty) && (
                            <p className="mt-0.5 text-xs text-slate-500">
                              {[item.degree, item.specialty].filter(Boolean).join(' · ')}
                            </p>
                          )}
                        </td>

                        <td className="px-4 py-3.5 text-xs text-slate-700">
                          {item.chamber_name || 'N/A'}
                        </td>

                        <td className="px-4 py-3.5">
                          {item.brands_tagged.length > 0 ? (
                            <div className="flex flex-wrap gap-1.5">
                              {item.brands_tagged.map((tag, idx) => (
                                <span
                                  key={`tag-${idx}`}
                                  className="inline-flex items-center gap-1 rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-800"
                                >
                                  <Pill className="h-3 w-3 text-emerald-600" />
                                  <span>{tag.brand_name}</span>
                                  {tag.count > 1 && (
                                    <span className="text-emerald-600">×{tag.count}</span>
                                  )}
                                </span>
                              ))}
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400">No tagged brands</span>
                          )}
                        </td>

                        <td className="px-4 py-3.5 text-right">
                          {firstRx ? (
                            <button
                              type="button"
                              onClick={() =>
                                setRxModalTarget({
                                  title: item.doctor_name,
                                  subtitle: `MPO: ${item.mpo_name} · ${formatDateOnly(item.visit_date)}`,
                                  prescriptions: item.prescriptions,
                                  rxCount: item.rx_count,
                                })
                              }
                              className="group inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white p-1 pr-2.5 text-left transition-colors hover:border-blue-400 hover:bg-blue-50/40"
                            >
                              <div className="relative h-12 w-14 shrink-0 overflow-hidden rounded-md border border-slate-200 bg-slate-100">
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={firstRx.image_url}
                                  alt="Prescription thumbnail"
                                  className="h-full w-full object-cover transition-transform group-hover:scale-105"
                                />
                              </div>
                              <span className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700 tabular-nums">
                                <ZoomIn className="h-3 w-3" />
                                {item.rx_count} Rx
                              </span>
                            </button>
                          ) : (
                            <span className="text-xs text-slate-400">{item.rx_count} Rx</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Rx Calls Cards */}
            <div className="divide-y divide-slate-200 lg:hidden">
              {rxCalls.map((item) => {
                const firstRx = item.prescriptions[0] ?? null;
                return (
                  <div key={item.visit_id} className="space-y-3 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-slate-900">
                          {item.doctor_name}
                        </p>
                        <p className="text-xs text-slate-500">
                          {[item.degree, item.chamber_name].filter(Boolean).join(' · ')}
                        </p>
                        <p className="mt-1 text-xs text-slate-600">
                          {item.mpo_name}
                          {item.territory_name ? ` · ${item.territory_name}` : ''} ·{' '}
                          {formatDateOnly(item.visit_date)}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
                          item.is_qualified
                            ? 'border-blue-200 bg-blue-50 text-blue-700'
                            : 'border-slate-200 bg-slate-100 text-slate-600'
                        }`}
                      >
                        {item.is_qualified ? 'Qualified' : 'Non-Qualified'}
                      </span>
                    </div>

                    {item.brands_tagged.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {item.brands_tagged.map((tag, idx) => (
                          <span
                            key={`mtag-${idx}`}
                            className="inline-flex items-center gap-1 rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-800"
                          >
                            <span>{tag.brand_name}</span>
                            {tag.count > 1 && (
                              <span className="text-emerald-600">×{tag.count}</span>
                            )}
                          </span>
                        ))}
                      </div>
                    )}

                    {firstRx && (
                      <button
                        type="button"
                        onClick={() =>
                          setRxModalTarget({
                            title: item.doctor_name,
                            subtitle: `MPO: ${item.mpo_name} · ${formatDateOnly(item.visit_date)}`,
                            prescriptions: item.prescriptions,
                            rxCount: item.rx_count,
                          })
                        }
                        className="inline-flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 p-1.5 pr-3 text-xs font-semibold text-blue-700"
                      >
                        <div className="h-9 w-11 overflow-hidden rounded border border-blue-200 bg-white">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={firstRx.image_url}
                            alt="Prescription thumbnail"
                            className="h-full w-full object-cover"
                          />
                        </div>
                        <ZoomIn className="h-3.5 w-3.5" />
                        <span>View Prescriptions ({item.rx_count} Rx)</span>
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </div>

      <MultiRxViewerModal
        isOpen={rxModalTarget !== null}
        title={rxModalTarget?.title ?? 'Prescriptions'}
        subtitle={rxModalTarget?.subtitle}
        prescriptions={rxModalTarget?.prescriptions ?? []}
        rxCount={rxModalTarget?.rxCount}
        onClose={() => setRxModalTarget(null)}
      />
    </DashboardShell>
  );
}

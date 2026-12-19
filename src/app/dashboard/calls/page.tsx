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
  Search,
  User,
  X,
  ZoomIn,
} from 'lucide-react';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { ImageZoomModal } from '@/components/ui/ImageZoomModal';
import { ApiError, callsApi } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { CallPrescriptionEntry, MpoCallEntry } from '@/types/dashboard';

function getCallPrescriptions(call: MpoCallEntry): CallPrescriptionEntry[] {
  const fromArray = (call.prescriptions ?? []).filter((rx) => Boolean(rx?.image_url));
  if (fromArray.length > 0) return fromArray;
  if (call.prescription_photo_url) {
    return [{ image_url: call.prescription_photo_url, items: [] }];
  }
  return [];
}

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

function formatShiftLabel(rawShift?: string | null): string {
  const upper = String(rawShift || '').trim().toUpperCase();
  if (upper === 'MORNING') return 'Morning';
  if (upper === 'EVENING') return 'Evening';
  if (upper === 'BOTH') return 'Both';
  return rawShift ? String(rawShift) : 'N/A';
}

// MPO Calls monitor displaying direct doctor calls, brands, gifts, GPS proof, and prescription photos
export default function MpoCallsPage() {
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const [calls, setCalls] = useState<MpoCallEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [todayOnly, setTodayOnly] = useState(false);
  const [selectedDate, setSelectedDate] = useState('');
  const [shiftFilter, setShiftFilter] = useState<'ALL' | 'MORNING' | 'EVENING'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // Multi-Rx viewer & prescription photo lightbox states
  const [selectedCallForRx, setSelectedCallForRx] = useState<MpoCallEntry | null>(null);
  const [zoomRx, setZoomRx] = useState<{
    url: string;
    title: string;
    subtitle: string;
  } | null>(null);

  useEffect(() => {
    if (!selectedCallForRx) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && zoomRx === null) {
        setSelectedCallForRx(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedCallForRx, zoomRx]);

  const fetchCalls = useCallback(
    async (isManualRefresh = false) => {
      if (isManualRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);

      try {
        const list = await callsApi.getManagerCalls({
          today_only: todayOnly && !selectedDate,
          shift: shiftFilter === 'ALL' ? '' : shiftFilter,
          from_date: selectedDate || undefined,
          to_date: selectedDate || undefined,
          limit: 150,
        });
        setCalls(list);
      } catch (err) {
        const msg =
          err instanceof ApiError || err instanceof Error
            ? err.message
            : 'Failed to load MPO calls.';
        setError(msg);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [todayOnly, selectedDate, shiftFilter],
  );

  useEffect(() => {
    if (authLoading || !isAuthenticated) return;
    void fetchCalls(false);
  }, [authLoading, isAuthenticated, fetchCalls]);

  const filteredCalls = useMemo(() => {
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
      subtitle="Monitor direct doctor calls, target brands, promotional items, GPS verification, and prescriptions"
      onRefresh={() => void fetchCalls(true)}
      isRefreshing={refreshing || loading}
    >
      <div className="space-y-5">
        {/* Filter Toolbar */}
        <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm xl:flex-row xl:items-center xl:justify-between">
          <div className="flex flex-1 flex-wrap items-center gap-3">
            <div className="relative w-full sm:max-w-xs">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search doctor, MPO, chamber..."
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

            {/* Today Toggle */}
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-1">
              <button
                type="button"
                onClick={() => {
                  setTodayOnly(false);
                  setSelectedDate('');
                }}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  !todayOnly && !selectedDate
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                All Dates
              </button>
              <button
                type="button"
                onClick={() => {
                  setTodayOnly(true);
                  setSelectedDate('');
                }}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  todayOnly && !selectedDate
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Today Only
              </button>
            </div>

            {/* Specific Date Picker */}
            <div className="relative">
              <Calendar className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => {
                  setSelectedDate(e.target.value);
                  if (e.target.value) setTodayOnly(false);
                }}
                aria-label="Filter by specific date"
                className="h-10 rounded-lg border border-slate-300 bg-white pl-9 pr-3 text-xs font-medium text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
              />
            </div>

            {/* Shift Filter */}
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
          </div>

          <span className="shrink-0 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 tabular-nums">
            {filteredCalls.length} Call{filteredCalls.length === 1 ? '' : 's'}
          </span>
        </div>

        {/* Loading / Error / Empty / Table */}
        {loading && calls.length === 0 ? (
          <div className="h-72 animate-pulse rounded-xl border border-slate-200 bg-white p-5 shadow-sm" />
        ) : error && calls.length === 0 ? (
          <div className="rounded-xl border border-red-200 bg-white p-6 shadow-sm">
            <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
              <div className="flex items-start gap-3">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">
                    Unable to load MPO Calls
                  </h2>
                  <p className="mt-1 text-sm text-slate-600">{error}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void fetchCalls(false)}
                className="inline-flex h-9 shrink-0 items-center rounded-lg bg-blue-600 px-4 text-sm font-medium text-white hover:bg-blue-700"
              >
                Retry
              </button>
            </div>
          </div>
        ) : filteredCalls.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white px-6 py-14 text-center shadow-sm">
            <PhoneCall className="h-8 w-8 text-slate-400" />
            <h2 className="mt-3 text-base font-semibold text-slate-900">
              No MPO calls match the selected filters
            </h2>
            <p className="mt-1 max-w-md text-xs text-slate-500">
              Adjust your date, shift, or search filter, or wait for MPO field calls to sync.
            </p>
          </div>
        ) : (
          <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            {/* Desktop Table */}
            <div className="hidden overflow-x-auto lg:block">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                    <th className="px-4 py-3">MPO & Territory</th>
                    <th className="px-4 py-3">Doctor & Chamber</th>
                    <th className="px-4 py-3">Shift & Time</th>
                    <th className="px-4 py-3">Work With</th>
                    <th className="px-4 py-3">Target Brands</th>
                    <th className="px-4 py-3">Promo Items</th>
                    <th className="px-4 py-3">GPS Verification</th>
                    <th className="px-4 py-3 text-right">Rx Photo</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 align-top">
                  {filteredCalls.map((call) => {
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
                    const totalRxCount = Math.max(callPrescriptions.length, call.rx_count ?? 0);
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
                              onClick={() => setSelectedCallForRx(call)}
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
              {filteredCalls.map((call) => {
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
                        onClick={() => setSelectedCallForRx(call)}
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
        )}
      </div>

      {/* Multi-Rx Viewer Modal */}
      {selectedCallForRx && (() => {
        const modalRxList = getCallPrescriptions(selectedCallForRx);
        const modalRxCount = Math.max(modalRxList.length, selectedCallForRx.rx_count ?? 0);

        return (
          <div
            className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/55 p-3 backdrop-blur-[1px] sm:p-6"
            role="dialog"
            aria-modal="true"
            aria-label={`${selectedCallForRx.doctor_name} prescriptions`}
            onClick={() => setSelectedCallForRx(null)}
          >
            <div
              className="flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white text-slate-900 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white px-5 py-4">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="truncate text-base font-semibold text-slate-900">
                      {selectedCallForRx.doctor_name}
                    </h3>
                    <span className="inline-flex items-center rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 text-xs font-semibold text-blue-700 tabular-nums">
                      {modalRxCount} Rx
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-xs text-slate-500">
                    MPO: {selectedCallForRx.mpo_name} ·{' '}
                    {formatCallDateTime(
                      selectedCallForRx.check_in_time,
                      selectedCallForRx.visit_date,
                    )}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedCallForRx(null)}
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-500 hover:bg-slate-50 hover:text-slate-900"
                  aria-label="Close prescriptions viewer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="min-h-0 flex-1 space-y-4 overflow-y-auto bg-slate-50 p-4 sm:p-5">
                {modalRxList.map((rx, index) => {
                  const rxLabel = `Rx #${index + 1}`;
                  const items = rx.items ?? [];

                  return (
                    <div
                      key={String(rx.prescription_id ?? `rx-item-${index}`)}
                      className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/70 px-4 py-2.5">
                        <div className="flex items-center gap-2.5">
                          <span className="rounded-md bg-blue-600 px-2 py-0.5 text-xs font-semibold text-white">
                            {rxLabel}
                          </span>
                          {rx.capture_time && (
                            <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                              <Clock className="h-3 w-3" />
                              {formatCallDateTime(rx.capture_time)}
                            </span>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            setZoomRx({
                              url: rx.image_url,
                              title: `${selectedCallForRx.doctor_name} — ${rxLabel}`,
                              subtitle: `MPO: ${selectedCallForRx.mpo_name}${
                                rx.capture_time
                                  ? ` · ${formatCallDateTime(rx.capture_time)}`
                                  : ''
                              }`,
                            })
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-blue-400 hover:text-blue-700"
                        >
                          <ZoomIn className="h-3.5 w-3.5" />
                          <span>Zoom Image</span>
                        </button>
                      </div>

                      <div className="grid gap-4 p-4 md:grid-cols-[280px,1fr]">
                        <button
                          type="button"
                          onClick={() =>
                            setZoomRx({
                              url: rx.image_url,
                              title: `${selectedCallForRx.doctor_name} — ${rxLabel}`,
                              subtitle: `MPO: ${selectedCallForRx.mpo_name}${
                                rx.capture_time
                                  ? ` · ${formatCallDateTime(rx.capture_time)}`
                                  : ''
                              }`,
                            })
                          }
                          className="group relative flex h-56 w-full items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-slate-100 hover:border-blue-400"
                          title="Click to zoom prescription image"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={rx.image_url}
                            alt={`${rxLabel} preview`}
                            className="h-full w-full object-contain transition-transform group-hover:scale-[1.02]"
                          />
                          <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-md bg-slate-900/75 px-2 py-0.5 text-[11px] font-medium text-white">
                            <ZoomIn className="h-3 w-3 text-blue-300" />
                            Zoom
                          </span>
                        </button>

                        <div className="flex flex-col justify-start">
                          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                            Tagged Medicines ({items.length})
                          </p>
                          {items.length > 0 ? (
                            <div className="mt-2 flex flex-wrap gap-1.5">
                              {items.map((med, medIdx) => (
                                <span
                                  key={`rx-${index}-med-${med.product_id ?? medIdx}`}
                                  className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-800"
                                >
                                  <span>{med.medicine_name}</span>
                                  {med.quantity !== undefined && med.quantity > 1 && (
                                    <span className="text-emerald-600">×{med.quantity}</span>
                                  )}
                                </span>
                              ))}
                            </div>
                          ) : (
                            <p className="mt-2 text-xs text-slate-400">
                              No tagged medicines recorded for this photo.
                            </p>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        );
      })()}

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

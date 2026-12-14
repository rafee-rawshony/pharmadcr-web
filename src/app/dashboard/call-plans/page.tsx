'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  Check,
  ChevronDown,
  Lock,
  MapPin,
  Search,
  Send,
  Stethoscope,
  Users,
  X,
} from 'lucide-react';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { Toast, ToastState } from '@/components/ui/Toast';
import { ApiError, callPlansApi, dashboardApi } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import {
  ActiveCallPlan,
  MasterDoctor,
  MpoChamberProgress,
} from '@/types/dashboard';

function getTodayDateString(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

// Call Plan scheduler with active chamber lock protection
export default function AssignCallPlansPage() {
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const [mpos, setMpos] = useState<MpoChamberProgress[]>([]);
  const [activePlans, setActivePlans] = useState<ActiveCallPlan[]>([]);
  const [doctors, setDoctors] = useState<MasterDoctor[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Assignment form state
  const [selectedMpoId, setSelectedMpoId] = useState<number | null>(null);
  const [plannedDate, setPlannedDate] = useState<string>(getTodayDateString);
  const [selectedDoctorIds, setSelectedDoctorIds] = useState<number[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);

  // Searchable MPO dropdown state
  const [mpoDropdownOpen, setMpoDropdownOpen] = useState(false);
  const [mpoSearch, setMpoSearch] = useState('');
  const mpoDropdownRef = useRef<HTMLDivElement | null>(null);

  // Doctors table search
  const [doctorSearch, setDoctorSearch] = useState('');

  const showToast = useCallback((type: 'success' | 'error', message: string) => {
    setToast({ id: Date.now(), type, message });
  }, []);

  const fetchData = useCallback(async (isManualRefresh = false) => {
    if (isManualRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setError(null);

    try {
      const [dashboardData, masterDoctors] = await Promise.all([
        dashboardApi.getManagerDashboard(),
        callPlansApi.getApprovedDoctors(),
      ]);
      setMpos(dashboardData.team_activity);
      setActivePlans(dashboardData.active_call_plans);
      setDoctors(masterDoctors);
    } catch (err) {
      const msg =
        err instanceof ApiError || err instanceof Error
          ? err.message
          : 'Failed to load Call Plan data.';
      setError(msg);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (authLoading || !isAuthenticated) return;
    void fetchData(false);
  }, [authLoading, isAuthenticated, fetchData]);

  // Close MPO dropdown on outside click or Escape
  useEffect(() => {
    if (!mpoDropdownOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (
        mpoDropdownRef.current &&
        !mpoDropdownRef.current.contains(event.target as Node)
      ) {
        setMpoDropdownOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMpoDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [mpoDropdownOpen]);

  // Lock chambers already assigned to another MPO while the Call Plan is active
  const lockedChamberMap = useMemo(() => {
    const map = new Map<number, ActiveCallPlan>();
    for (const plan of activePlans) {
      const status = plan.status.toUpperCase();
      if (status !== 'VISITED' && status !== 'COMPLETED') {
        map.set(plan.doctor_id, plan);
      }
    }
    return map;
  }, [activePlans]);

  // Remove any previously selected doctor that is now locked
  useEffect(() => {
    setSelectedDoctorIds((prev) =>
      prev.filter((id) => !lockedChamberMap.has(id)),
    );
  }, [lockedChamberMap]);

  const selectedMpo = useMemo(
    () => mpos.find((m) => m.mpo_id === selectedMpoId) ?? null,
    [mpos, selectedMpoId],
  );

  const filteredMpos = useMemo(() => {
    const q = mpoSearch.trim().toLowerCase();
    if (!q) return mpos;
    return mpos.filter((mpo) =>
      [mpo.full_name, mpo.territory_name, mpo.username]
        .filter(Boolean)
        .some((val) => String(val).toLowerCase().includes(q)),
    );
  }, [mpos, mpoSearch]);

  const filteredDoctors = useMemo(() => {
    const q = doctorSearch.trim().toLowerCase();
    if (!q) return doctors;
    return doctors.filter((doc) =>
      [
        doc.doctor_name,
        doc.chamber_name,
        doc.chamber_address,
        doc.specialty,
        doc.territory_name,
        doc.degree,
      ]
        .filter(Boolean)
        .some((val) => String(val).toLowerCase().includes(q)),
    );
  }, [doctors, doctorSearch]);

  const selectedDoctors = useMemo(() => {
    const doctorById = new Map(doctors.map((d) => [d.doctor_id, d]));
    return selectedDoctorIds
      .map((id) => doctorById.get(id))
      .filter((doc): doc is MasterDoctor => Boolean(doc));
  }, [doctors, selectedDoctorIds]);

  const toggleDoctorSelection = (doctorId: number) => {
    if (lockedChamberMap.has(doctorId)) return;
    setSelectedDoctorIds((prev) =>
      prev.includes(doctorId)
        ? prev.filter((id) => id !== doctorId)
        : [...prev, doctorId],
    );
  };

  const handleAssignSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!selectedMpoId) {
      showToast('error', 'Please select an MPO first.');
      return;
    }
    if (!plannedDate) {
      showToast('error', 'Please choose a planned date.');
      return;
    }
    if (selectedDoctorIds.length === 0) {
      showToast('error', 'Select at least one available doctor chamber.');
      return;
    }

    setSubmitting(true);
    try {
      await callPlansApi.assignCallPlan({
        mpo_id: selectedMpoId,
        planned_date: plannedDate,
        doctor_ids: selectedDoctorIds,
      });

      const count = selectedDoctorIds.length;
      showToast(
        'success',
        `Assigned Call Plan (${count} chamber${count === 1 ? '' : 's'}) to ${
          selectedMpo?.full_name || 'MPO'
        } for ${plannedDate}.`,
      );
      setSelectedDoctorIds([]);
      await fetchData(true);
    } catch (err) {
      const msg =
        err instanceof ApiError || err instanceof Error
          ? err.message
          : 'Failed to assign Call Plan.';
      showToast('error', msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DashboardShell
      title="Assign Call Plan"
      subtitle="Schedule territory Call Plan visits and prevent duplicate active assignments"
      onRefresh={() => void fetchData(true)}
      isRefreshing={refreshing || loading}
    >
      {loading && doctors.length === 0 && mpos.length === 0 ? (
        <div className="space-y-5 animate-pulse">
          <div className="h-36 rounded-xl border border-slate-200 bg-white shadow-sm" />
          <div className="h-96 rounded-xl border border-slate-200 bg-white shadow-sm" />
        </div>
      ) : error && doctors.length === 0 ? (
        <div className="rounded-xl border border-red-200 bg-white p-6 shadow-sm">
          <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
            <div className="flex items-start gap-3">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Unable to load Call Plan resources
                </h2>
                <p className="mt-1 text-sm text-slate-600">{error}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void fetchData(false)}
              className="inline-flex h-9 shrink-0 items-center rounded-lg bg-blue-600 px-4 text-sm font-medium text-white hover:bg-blue-700"
            >
              Retry
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleAssignSubmit} className="space-y-5">
          {/* Top Assignment Controls */}
          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-12 md:items-end">
              {/* Searchable MPO Selector */}
              <div className="md:col-span-6" ref={mpoDropdownRef}>
                <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-600">
                  Select MPO
                </label>
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setMpoDropdownOpen((open) => !open)}
                    className="flex h-11 w-full items-center justify-between gap-2 rounded-lg border border-slate-300 bg-white px-3.5 text-left text-sm transition-colors hover:border-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <Users className="h-4 w-4 shrink-0 text-slate-400" />
                      {selectedMpo ? (
                        <span className="truncate font-medium text-slate-900">
                          {selectedMpo.full_name}{' '}
                          <span className="font-normal text-slate-500">
                            · {selectedMpo.territory_name}
                          </span>
                        </span>
                      ) : (
                        <span className="truncate text-slate-400">
                          Choose an MPO by name or territory...
                        </span>
                      )}
                    </div>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${
                        mpoDropdownOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  {mpoDropdownOpen && (
                    <div className="absolute left-0 right-0 z-30 mt-2 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg">
                      <div className="border-b border-slate-200 bg-slate-50 p-2.5">
                        <div className="relative">
                          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                          <input
                            type="text"
                            autoFocus
                            value={mpoSearch}
                            onChange={(e) => setMpoSearch(e.target.value)}
                            placeholder="Filter MPOs by name or territory..."
                            className="h-9 w-full rounded-lg border border-slate-300 bg-white pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                          />
                        </div>
                      </div>

                      <ul className="max-h-60 divide-y divide-slate-100 overflow-y-auto">
                        {filteredMpos.length === 0 ? (
                          <li className="px-4 py-4 text-center text-xs text-slate-500">
                            No matching MPOs found.
                          </li>
                        ) : (
                          filteredMpos.map((mpo) => {
                            const isSelected = mpo.mpo_id === selectedMpoId;
                            return (
                              <li key={mpo.mpo_id}>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedMpoId(mpo.mpo_id);
                                    setMpoDropdownOpen(false);
                                  }}
                                  className={`flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left text-sm transition-colors ${
                                    isSelected
                                      ? 'bg-blue-50 text-blue-700'
                                      : 'text-slate-700 hover:bg-slate-50'
                                  }`}
                                >
                                  <div className="min-w-0">
                                    <p className="truncate font-medium">
                                      {mpo.full_name}
                                    </p>
                                    <p className="truncate text-xs text-slate-500">
                                      {mpo.territory_name}
                                      {mpo.username ? ` · @${mpo.username}` : ''}
                                    </p>
                                  </div>
                                  {isSelected && (
                                    <Check className="h-4 w-4 shrink-0 text-blue-600" />
                                  )}
                                </button>
                              </li>
                            );
                          })
                        )}
                      </ul>
                    </div>
                  )}
                </div>
              </div>

              {/* Planned Date Picker */}
              <div className="md:col-span-3">
                <label
                  htmlFor="planned-date"
                  className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-600"
                >
                  Planned Date
                </label>
                <div className="relative">
                  <Calendar className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="planned-date"
                    type="date"
                    value={plannedDate}
                    onChange={(e) => setPlannedDate(e.target.value)}
                    className="h-11 w-full rounded-lg border border-slate-300 bg-white pl-10 pr-3 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                    required
                  />
                </div>
              </div>

              {/* Assign Submit Button */}
              <div className="md:col-span-3">
                <button
                  type="submit"
                  disabled={submitting || selectedDoctorIds.length === 0 || !selectedMpoId}
                  className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {submitting ? (
                    <>
                      <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                      <span>Assigning...</span>
                    </>
                  ) : (
                    <>
                      <Send className="h-4 w-4" />
                      <span>
                        Assign Call Plan
                        {selectedDoctorIds.length > 0
                          ? ` (${selectedDoctorIds.length})`
                          : ''}
                      </span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Selected Doctors Removable Badges */}
            {selectedDoctors.length > 0 && (
              <div className="mt-5 border-t border-slate-200 pt-4">
                <div className="mb-2.5 flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Selected Chambers ({selectedDoctors.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedDoctorIds([])}
                    className="text-xs font-medium text-slate-500 transition-colors hover:text-red-600"
                  >
                    Clear all
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {selectedDoctors.map((doc) => (
                    <span
                      key={doc.doctor_id}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-700"
                    >
                      <span>{doc.doctor_name}</span>
                      <button
                        type="button"
                        onClick={() => toggleDoctorSelection(doc.doctor_id)}
                        className="rounded p-0.5 text-blue-600 transition-colors hover:bg-blue-100 hover:text-blue-900"
                        aria-label={`Remove ${doc.doctor_name}`}
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* Doctors & Chambers Multi-Select Table */}
          <section className="rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="flex flex-col gap-3 border-b border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Approved Doctor Chambers
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Select available chambers. Active Call Plan assignments are automatically locked.
                </p>
              </div>

              <div className="relative w-full sm:max-w-xs">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={doctorSearch}
                  onChange={(e) => setDoctorSearch(e.target.value)}
                  placeholder="Search doctor, chamber, or territory..."
                  className="h-9 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-8 text-xs text-slate-900 placeholder:text-slate-400 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                />
                {doctorSearch && (
                  <button
                    type="button"
                    onClick={() => setDoctorSearch('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                    aria-label="Clear doctor search"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>

            {filteredDoctors.length === 0 ? (
              <div className="px-6 py-12 text-center text-sm text-slate-500">
                No approved doctor chambers match your search.
              </div>
            ) : (
              <>
                {/* Desktop & Tablet Table */}
                <div className="hidden overflow-x-auto md:block">
                  <table className="w-full border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                        <th className="w-12 px-5 py-3">Select</th>
                        <th className="px-4 py-3">Doctor</th>
                        <th className="px-4 py-3">Chamber &amp; Address</th>
                        <th className="px-4 py-3">Territory</th>
                        <th className="px-5 py-3 text-right">Call Plan Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {filteredDoctors.map((doc) => {
                        const activeLock = lockedChamberMap.get(doc.doctor_id);
                        const isLocked = Boolean(activeLock);
                        const isChecked = selectedDoctorIds.includes(doc.doctor_id);

                        return (
                          <tr
                            key={doc.doctor_id}
                            onClick={() => {
                              if (!isLocked) toggleDoctorSelection(doc.doctor_id);
                            }}
                            className={`transition-colors ${
                              isLocked
                                ? 'cursor-not-allowed bg-slate-50/80 opacity-80'
                                : isChecked
                                  ? 'cursor-pointer bg-blue-50/70'
                                  : 'cursor-pointer hover:bg-slate-50/80'
                            }`}
                          >
                            <td
                              className="px-5 py-3.5"
                              onClick={(e) => e.stopPropagation()}
                            >
                              {isLocked ? (
                                <span
                                  className="inline-flex h-5 w-5 items-center justify-center rounded border border-red-200 bg-red-50 text-red-600"
                                  title={`Assigned to ${activeLock?.mpo_name}`}
                                >
                                  <Lock className="h-3 w-3" />
                                </span>
                              ) : (
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  onChange={() => toggleDoctorSelection(doc.doctor_id)}
                                  className="h-4 w-4 cursor-pointer rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                                  aria-label={`Select ${doc.doctor_name}`}
                                />
                              )}
                            </td>

                            <td className="px-4 py-3.5">
                              <p className="font-medium text-slate-900">
                                {doc.doctor_name}
                              </p>
                              {(doc.degree || doc.specialty) && (
                                <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-500">
                                  <Stethoscope className="h-3 w-3 shrink-0 text-slate-400" />
                                  <span>
                                    {[doc.degree, doc.specialty]
                                      .filter(Boolean)
                                      .join(' · ')}
                                  </span>
                                </p>
                              )}
                            </td>

                            <td className="px-4 py-3.5">
                              <p className="text-xs font-medium text-slate-800">
                                {doc.chamber_name || 'Primary Chamber'}
                              </p>
                              <p className="mt-0.5 text-xs text-slate-500">
                                {doc.chamber_address}
                              </p>
                            </td>

                            <td className="px-4 py-3.5 text-xs text-slate-600">
                              {doc.territory_name ? (
                                <span className="inline-flex items-center gap-1">
                                  <MapPin className="h-3.5 w-3.5 text-slate-400" />
                                  {doc.territory_name}
                                </span>
                              ) : (
                                <span className="text-slate-400">—</span>
                              )}
                            </td>

                            <td className="px-5 py-3.5 text-right">
                              {isLocked ? (
                                <span className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-700">
                                  <Lock className="h-3 w-3" />
                                  <span>Assigned to {activeLock?.mpo_name}</span>
                                </span>
                              ) : isChecked ? (
                                <span className="inline-flex items-center rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-700">
                                  Selected
                                </span>
                              ) : (
                                <span className="inline-flex items-center rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-700">
                                  Available
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Mobile Cards */}
                <div className="divide-y divide-slate-200 md:hidden">
                  {filteredDoctors.map((doc) => {
                    const activeLock = lockedChamberMap.get(doc.doctor_id);
                    const isLocked = Boolean(activeLock);
                    const isChecked = selectedDoctorIds.includes(doc.doctor_id);

                    return (
                      <div
                        key={doc.doctor_id}
                        onClick={() => {
                          if (!isLocked) toggleDoctorSelection(doc.doctor_id);
                        }}
                        className={`space-y-2.5 p-4 ${
                          isLocked
                            ? 'bg-slate-50/80 opacity-80'
                            : isChecked
                              ? 'bg-blue-50/70'
                              : ''
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-start gap-3">
                            <div
                              className="pt-0.5"
                              onClick={(e) => e.stopPropagation()}
                            >
                              {isLocked ? (
                                <span className="inline-flex h-5 w-5 items-center justify-center rounded border border-red-200 bg-red-50 text-red-600">
                                  <Lock className="h-3 w-3" />
                                </span>
                              ) : (
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  onChange={() => toggleDoctorSelection(doc.doctor_id)}
                                  className="h-4 w-4 rounded border-slate-300 text-blue-600"
                                  aria-label={`Select ${doc.doctor_name}`}
                                />
                              )}
                            </div>
                            <div>
                              <p className="text-sm font-semibold text-slate-900">
                                {doc.doctor_name}
                              </p>
                              {(doc.degree || doc.specialty) && (
                                <p className="mt-0.5 text-xs text-slate-500">
                                  {[doc.degree, doc.specialty]
                                    .filter(Boolean)
                                    .join(' · ')}
                                </p>
                              )}
                            </div>
                          </div>
                        </div>

                        <p className="pl-7 text-xs text-slate-600">
                          {doc.chamber_name ? `${doc.chamber_name} — ` : ''}
                          {doc.chamber_address}
                        </p>

                        <div className="flex flex-wrap items-center justify-between gap-2 pl-7">
                          {doc.territory_name && (
                            <span className="text-[11px] text-slate-500">
                              {doc.territory_name}
                            </span>
                          )}
                          {isLocked ? (
                            <span className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700">
                              <Lock className="h-3 w-3" />
                              <span>Assigned to {activeLock?.mpo_name}</span>
                            </span>
                          ) : (
                            <span className="text-[11px] font-medium text-emerald-700">
                              {isChecked ? 'Selected' : 'Available'}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </section>
        </form>
      )}

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </DashboardShell>
  );
}

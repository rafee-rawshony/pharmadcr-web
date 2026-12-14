'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  Edit3,
  MapPin,
  Plus,
  Search,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { Toast, ToastState } from '@/components/ui/Toast';
import { ApiError, territoriesApi, usersApi } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { AdminUser, Territory } from '@/types/admin';

// Admin-only territory hierarchy and manager assignment console
export default function TerritoriesPage() {
  const { user, isAuthenticated, isLoading: authLoading } = useAuth();
  const isAdmin = user?.role === 'ADMIN';

  const [territories, setTerritories] = useState<Territory[]>([]);
  const [managers, setManagers] = useState<AdminUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [toast, setToast] = useState<ToastState | null>(null);

  // Create / Edit modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingTerritory, setEditingTerritory] = useState<Territory | null>(null);
  const [territoryName, setTerritoryName] = useState('');
  const [areaName, setAreaName] = useState('');
  const [regionName, setRegionName] = useState('');
  const [managerId, setManagerId] = useState<string>('');
  const [managerFilter, setManagerFilter] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const showToast = useCallback((type: 'success' | 'error', message: string) => {
    setToast({ id: Date.now(), type, message });
  }, []);

  const fetchTerritories = useCallback(
    async (isManualRefresh = false) => {
      if (!isAdmin) return;
      if (isManualRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);

      try {
        const [territoryList, managerList] = await Promise.all([
          territoriesApi.list(),
          usersApi.list({ role: 'MANAGER' }),
        ]);
        setTerritories(territoryList);
        setManagers(managerList);
      } catch (err) {
        const msg =
          err instanceof ApiError || err instanceof Error
            ? err.message
            : 'Failed to load territories.';
        setError(msg);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [isAdmin],
  );

  // Only ADMIN role can load territory and manager lists
  useEffect(() => {
    if (authLoading || !isAuthenticated || !isAdmin) return;
    void fetchTerritories(false);
  }, [authLoading, isAuthenticated, isAdmin, fetchTerritories]);

  useEffect(() => {
    if (!modalOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !submitting) {
        setModalOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [modalOpen, submitting]);

  const filteredTerritories = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return territories;
    return territories.filter((item) =>
      [
        item.territory_name,
        item.area_name,
        item.region_name,
        item.manager_name,
        item.manager_code,
      ]
        .filter(Boolean)
        .some((val) => String(val).toLowerCase().includes(q)),
    );
  }, [territories, searchQuery]);

  const filteredManagers = useMemo(() => {
    const q = managerFilter.trim().toLowerCase();
    if (!q) return managers;
    return managers.filter((m) =>
      [m.full_name, m.sap_employee_code]
        .filter(Boolean)
        .some((val) => String(val).toLowerCase().includes(q)),
    );
  }, [managers, managerFilter]);

  const openCreateModal = () => {
    setEditingTerritory(null);
    setTerritoryName('');
    setAreaName('');
    setRegionName('');
    setManagerId('');
    setManagerFilter('');
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (territory: Territory) => {
    setEditingTerritory(territory);
    setTerritoryName(territory.territory_name);
    setAreaName(territory.area_name);
    setRegionName(territory.region_name);
    setManagerId(territory.manager_id ? String(territory.manager_id) : '');
    setManagerFilter('');
    setFormError(null);
    setModalOpen(true);
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);

    if (!territoryName.trim() || !areaName.trim() || !regionName.trim()) {
      setFormError('Territory, Area, and Region names are required.');
      return;
    }

    const payload = {
      territory_name: territoryName.trim(),
      area_name: areaName.trim(),
      region_name: regionName.trim(),
      manager_id: managerId ? Number(managerId) : null,
    };

    setSubmitting(true);
    try {
      if (editingTerritory) {
        await territoriesApi.update(editingTerritory.territory_id, payload);
        showToast('success', `${payload.territory_name} updated successfully.`);
      } else {
        await territoriesApi.create(payload);
        showToast('success', `${payload.territory_name} created successfully.`);
      }
      setModalOpen(false);
      await fetchTerritories(true);
    } catch (err) {
      const msg =
        err instanceof ApiError || err instanceof Error
          ? err.message
          : 'Failed to save territory.';
      setFormError(msg);
      showToast('error', msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DashboardShell
      title="Territories"
      subtitle="Manage sales regions, areas, territories, and assigned field managers"
      onRefresh={() => void fetchTerritories(true)}
      isRefreshing={refreshing || loading}
      adminOnly
    >
      <div className="space-y-5">
        {/* Toolbar */}
        <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full sm:max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search territory, area, region, or manager..."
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

          <div className="flex items-center justify-between gap-3 sm:justify-end">
            <span className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 tabular-nums">
              {filteredTerritories.length} Territories
            </span>
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-blue-600 px-4 text-xs font-semibold text-white transition-colors hover:bg-blue-700"
            >
              <Plus className="h-4 w-4" />
              <span>New Territory</span>
            </button>
          </div>
        </div>

        {/* Content */}
        {loading && territories.length === 0 ? (
          <div className="h-80 animate-pulse rounded-xl border border-slate-200 bg-white shadow-sm" />
        ) : error && territories.length === 0 ? (
          <div className="rounded-xl border border-red-200 bg-white p-6 shadow-sm">
            <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
              <div className="flex items-start gap-3">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">
                    Unable to load territories
                  </h2>
                  <p className="mt-1 text-sm text-slate-600">{error}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void fetchTerritories(false)}
                className="inline-flex h-9 shrink-0 items-center rounded-lg bg-blue-600 px-4 text-sm font-medium text-white hover:bg-blue-700"
              >
                Retry
              </button>
            </div>
          </div>
        ) : filteredTerritories.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white px-6 py-14 text-center shadow-sm">
            <MapPin className="h-8 w-8 text-slate-400" />
            <p className="mt-3 text-sm font-medium text-slate-800">
              {searchQuery ? 'No matching territories found' : 'No territories configured yet'}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Create your first territory to assign field managers and MPOs.
            </p>
          </div>
        ) : (
          <section className="rounded-xl border border-slate-200 bg-white shadow-sm">
            {/* Desktop Table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                    <th className="px-5 py-3">Territory Name</th>
                    <th className="px-4 py-3">Area</th>
                    <th className="px-4 py-3">Region</th>
                    <th className="px-4 py-3">Assigned Manager</th>
                    <th className="px-4 py-3 text-right">Total MPOs</th>
                    <th className="px-5 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredTerritories.map((territory) => (
                    <tr
                      key={territory.territory_id}
                      className="transition-colors hover:bg-slate-50/80"
                    >
                      <td className="px-5 py-3.5 font-medium text-slate-900">
                        <span className="inline-flex items-center gap-2">
                          <MapPin className="h-4 w-4 text-blue-600" />
                          <span>{territory.territory_name}</span>
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-slate-600">
                        {territory.area_name || '—'}
                      </td>
                      <td className="px-4 py-3.5 text-slate-600">
                        {territory.region_name || '—'}
                      </td>
                      <td className="px-4 py-3.5">
                        {territory.manager_name ? (
                          <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700">
                            <UserCheck className="h-3.5 w-3.5" />
                            <span>
                              {territory.manager_name}
                              {territory.manager_code
                                ? ` (${territory.manager_code})`
                                : ''}
                            </span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center rounded-md border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-700">
                            Unassigned
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-right font-medium text-slate-700 tabular-nums">
                        {territory.mpo_count.toLocaleString()}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => openEditModal(territory)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
                        >
                          <Edit3 className="h-3.5 w-3.5 text-blue-600" />
                          <span>Edit / Assign Manager</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards */}
            <div className="divide-y divide-slate-200 md:hidden">
              {filteredTerritories.map((territory) => (
                <div key={territory.territory_id} className="space-y-3 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-slate-900">
                        {territory.territory_name}
                      </p>
                      <p className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500">
                        <Building2 className="h-3 w-3" />
                        <span>
                          {territory.area_name} · {territory.region_name}
                        </span>
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1 rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs text-slate-700 tabular-nums">
                      <Users className="h-3 w-3 text-slate-400" />
                      {territory.mpo_count}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1">
                    {territory.manager_name ? (
                      <span className="inline-flex items-center gap-1 rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                        {territory.manager_name}
                      </span>
                    ) : (
                      <span className="inline-flex items-center rounded border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-700">
                        Unassigned
                      </span>
                    )}

                    <button
                      type="button"
                      onClick={() => openEditModal(territory)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700"
                    >
                      <Edit3 className="h-3 w-3 text-blue-600" />
                      <span>Edit / Assign</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>

      {/* Create / Edit Territory Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => {
            if (!submitting) setModalOpen(false);
          }}
        >
          <div
            className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-4">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  {editingTerritory ? 'Edit Territory & Manager' : 'Create Territory'}
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  Configure hierarchy details and assign a reporting manager.
                </p>
              </div>
              <button
                type="button"
                disabled={submitting}
                onClick={() => setModalOpen(false)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                aria-label="Close modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-4 space-y-4">
              <div>
                <label
                  htmlFor="territory-name"
                  className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-600"
                >
                  Territory Name *
                </label>
                <input
                  id="territory-name"
                  type="text"
                  value={territoryName}
                  onChange={(e) => setTerritoryName(e.target.value)}
                  disabled={submitting}
                  placeholder="e.g., Dhanmondi-01"
                  className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                  required
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="area-name"
                    className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-600"
                  >
                    Area Name *
                  </label>
                  <input
                    id="area-name"
                    type="text"
                    value={areaName}
                    onChange={(e) => setAreaName(e.target.value)}
                    disabled={submitting}
                    placeholder="e.g., Dhaka South"
                    className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                    required
                  />
                </div>

                <div>
                  <label
                    htmlFor="region-name"
                    className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-600"
                  >
                    Region Name *
                  </label>
                  <input
                    id="region-name"
                    type="text"
                    value={regionName}
                    onChange={(e) => setRegionName(e.target.value)}
                    disabled={submitting}
                    placeholder="e.g., Dhaka Metro"
                    className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                    required
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="manager-select"
                  className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-600"
                >
                  Assigned Manager
                </label>
                <input
                  type="text"
                  value={managerFilter}
                  onChange={(e) => setManagerFilter(e.target.value)}
                  disabled={submitting}
                  placeholder="Filter managers by name or code..."
                  className="mb-2 h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 placeholder:text-slate-400 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                />
                <select
                  id="manager-select"
                  value={managerId}
                  onChange={(e) => setManagerId(e.target.value)}
                  disabled={submitting}
                  className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                >
                  <option value="">Unassigned (No Manager)</option>
                  {filteredManagers.map((manager) => (
                    <option key={manager.mpo_id} value={String(manager.mpo_id)}>
                      {manager.full_name} ({manager.sap_employee_code})
                    </option>
                  ))}
                </select>
              </div>

              {formError && (
                <p className="text-xs text-red-600">{formError}</p>
              )}

              <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setModalOpen(false)}
                  className="h-9 rounded-lg border border-slate-300 bg-white px-4 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-blue-600 px-4 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  {submitting && (
                    <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" />
                  )}
                  <span>{editingTerritory ? 'Save Changes' : 'Create Territory'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </DashboardShell>
  );
}

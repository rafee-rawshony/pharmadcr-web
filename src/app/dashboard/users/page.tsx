'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Edit3,
  Filter,
  KeyRound,
  Mail,
  MapPin,
  Phone,
  Plus,
  Power,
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
import { UserRole } from '@/types/auth';

const ROLE_OPTIONS: Array<'ALL' | UserRole> = ['ALL', 'ADMIN', 'MANAGER', 'MPO'];

function RoleBadge({ role }: { role: UserRole }) {
  const styles =
    role === 'ADMIN'
      ? 'border-blue-200 bg-blue-50 text-blue-700'
      : role === 'MANAGER'
        ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
        : 'border-slate-200 bg-slate-100 text-slate-700';

  return (
    <span
      className={`inline-flex rounded-md border px-2 py-0.5 text-[11px] font-semibold tracking-wide ${styles}`}
    >
      {role}
    </span>
  );
}

// Admin-only user directory, role assignment, and credential management
export default function UsersAndRolesPage() {
  const { user, isAuthenticated, isLoading: authLoading } = useAuth();
  const isAdmin = user?.role === 'ADMIN';

  const [users, setUsers] = useState<AdminUser[]>([]);
  const [managers, setManagers] = useState<AdminUser[]>([]);
  const [territories, setTerritories] = useState<Territory[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);

  // Filters
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'ALL' | UserRole>('ALL');
  const [territoryFilter, setTerritoryFilter] = useState<string>('ALL');

  // Create / Edit User modal state
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<AdminUser | null>(null);
  const [sapCode, setSapCode] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<UserRole>('MPO');
  const [territoryId, setTerritoryId] = useState('');
  const [managerId, setManagerId] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [userFormError, setUserFormError] = useState<string | null>(null);
  const [submittingUser, setSubmittingUser] = useState(false);

  // Reset Password modal state
  const [resetTarget, setResetTarget] = useState<AdminUser | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [resetError, setResetError] = useState<string | null>(null);
  const [submittingReset, setSubmittingReset] = useState(false);

  const [togglingId, setTogglingId] = useState<number | null>(null);

  const showToast = useCallback((type: 'success' | 'error', message: string) => {
    setToast({ id: Date.now(), type, message });
  }, []);

  // Identify whether a user row belongs to the currently logged-in admin
  const isSelfAccount = useCallback(
    (target: AdminUser | null | undefined): boolean => {
      if (!user || !target) return false;
      const currentId = Number(user.mpo_id);
      if (Number.isFinite(currentId) && currentId > 0 && currentId === target.mpo_id) {
        return true;
      }
      const currentCode = user.username?.trim().toLowerCase();
      const targetCode = target.sap_employee_code?.trim().toLowerCase();
      return Boolean(currentCode && targetCode && currentCode === targetCode);
    },
    [user],
  );

  const isEditingSelf = isSelfAccount(editingUser);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const fetchLookups = useCallback(async () => {
    if (!isAdmin) return;
    try {
      const [territoryList, managerList] = await Promise.all([
        territoriesApi.list(),
        usersApi.list({ role: 'MANAGER' }),
      ]);
      setTerritories(territoryList);
      setManagers(managerList.filter((m) => m.is_active));
    } catch {
      // Lookups also surface errors via main user query if backend is unreachable
    }
  }, [isAdmin]);

  const fetchUsers = useCallback(
    async (isManualRefresh = false) => {
      if (!isAdmin) return;
      if (isManualRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);

      try {
        const list = await usersApi.list({
          role: roleFilter,
          territory_id: territoryFilter,
          search: debouncedSearch || undefined,
        });
        setUsers(list);
      } catch (err) {
        const msg =
          err instanceof ApiError || err instanceof Error
            ? err.message
            : 'Failed to load users.';
        setError(msg);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [isAdmin, roleFilter, territoryFilter, debouncedSearch],
  );

  // Only ADMIN role can query user and territory administration endpoints
  useEffect(() => {
    if (authLoading || !isAuthenticated || !isAdmin) return;
    void fetchLookups();
  }, [authLoading, isAuthenticated, isAdmin, fetchLookups]);

  useEffect(() => {
    if (authLoading || !isAuthenticated || !isAdmin) return;
    void fetchUsers(false);
  }, [authLoading, isAuthenticated, isAdmin, fetchUsers]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (resetTarget && !submittingReset) {
        setResetTarget(null);
      } else if (userModalOpen && !submittingUser) {
        setUserModalOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [userModalOpen, submittingUser, resetTarget, submittingReset]);

  const openCreateModal = () => {
    setEditingUser(null);
    setSapCode('');
    setPassword('');
    setFullName('');
    setMobile('');
    setEmail('');
    setRole('MPO');
    setTerritoryId(territories[0] ? String(territories[0].territory_id) : '');
    setManagerId('');
    setIsActive(true);
    setUserFormError(null);
    setUserModalOpen(true);
  };

  const openEditModal = (target: AdminUser) => {
    setEditingUser(target);
    setSapCode(target.sap_employee_code);
    setPassword('');
    setFullName(target.full_name);
    setMobile(target.mobile);
    setEmail(target.email || '');
    setRole(target.role);
    setTerritoryId(target.territory_id ? String(target.territory_id) : '');
    setManagerId(target.manager_id ? String(target.manager_id) : '');
    setIsActive(target.is_active);
    setUserFormError(null);
    setUserModalOpen(true);
  };

  const handleSaveUser = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setUserFormError(null);

    if (!fullName.trim() || !mobile.trim() || !territoryId) {
      setUserFormError(
        'Full name, mobile number, and territory are required.',
      );
      return;
    }

    if (!editingUser && (!sapCode.trim() || !password.trim())) {
      setUserFormError(
        'SAP employee code and initial password are required for new accounts.',
      );
      return;
    }

    setSubmittingUser(true);
    try {
      if (editingUser) {
        // Keep own role and active status locked so an admin cannot lock themselves out
        const safeRole = isEditingSelf ? editingUser.role : role;
        const safeActive = isEditingSelf ? editingUser.is_active : isActive;
        await usersApi.update(editingUser.mpo_id, {
          full_name: fullName.trim(),
          mobile: mobile.trim(),
          email: email.trim() || null,
          role: safeRole,
          is_active: safeActive,
          territory_id: Number(territoryId),
          manager_id:
            safeRole === 'MPO' && managerId ? Number(managerId) : null,
        });
        showToast('success', `${fullName.trim()} updated successfully.`);
      } else {
        await usersApi.create({
          sap_employee_code: sapCode.trim(),
          password,
          full_name: fullName.trim(),
          mobile: mobile.trim(),
          email: email.trim() || null,
          role,
          territory_id: Number(territoryId),
          manager_id:
            role === 'MPO' && managerId ? Number(managerId) : null,
        });
        showToast('success', `${fullName.trim()} created successfully.`);
      }

      setUserModalOpen(false);
      await Promise.all([fetchUsers(true), fetchLookups()]);
    } catch (err) {
      const msg =
        err instanceof ApiError || err instanceof Error
          ? err.message
          : 'Failed to save user.';
      setUserFormError(msg);
      showToast('error', msg);
    } finally {
      setSubmittingUser(false);
    }
  };

  const handleToggleActive = async (target: AdminUser) => {
    // Prevent an admin from suspending or deactivating their own account
    if (isSelfAccount(target)) {
      showToast('error', 'You cannot suspend your own account.');
      return;
    }

    setTogglingId(target.mpo_id);
    try {
      const nextActive = !target.is_active;
      await usersApi.update(target.mpo_id, { is_active: nextActive });
      setUsers((prev) =>
        prev.map((item) =>
          item.mpo_id === target.mpo_id
            ? { ...item, is_active: nextActive }
            : item,
        ),
      );
      showToast(
        'success',
        `${target.full_name} marked as ${nextActive ? 'Active' : 'Inactive'}.`,
      );
      void fetchLookups();
    } catch (err) {
      const msg =
        err instanceof ApiError || err instanceof Error
          ? err.message
          : 'Unable to update user status.';
      showToast('error', msg);
    } finally {
      setTogglingId(null);
    }
  };

  const openResetPasswordModal = (target: AdminUser) => {
    setResetTarget(target);
    setNewPassword('');
    setResetError(null);
  };

  const handleResetPassword = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!resetTarget) return;
    setResetError(null);

    if (newPassword.trim().length < 4) {
      setResetError('New password must be at least 4 characters.');
      return;
    }

    setSubmittingReset(true);
    try {
      await usersApi.update(resetTarget.mpo_id, {
        new_password: newPassword,
      });
      showToast(
        'success',
        `Password reset successfully for ${resetTarget.full_name}.`,
      );
      setResetTarget(null);
      setNewPassword('');
    } catch (err) {
      const msg =
        err instanceof ApiError || err instanceof Error
          ? err.message
          : 'Failed to reset password.';
      setResetError(msg);
      showToast('error', msg);
    } finally {
      setSubmittingReset(false);
    }
  };

  const handleRefresh = () => {
    void Promise.all([fetchUsers(true), fetchLookups()]);
  };

  return (
    <DashboardShell
      title="Users & Roles"
      subtitle="Create accounts, assign territories and reporting managers, and manage access"
      onRefresh={handleRefresh}
      isRefreshing={refreshing || loading}
      adminOnly
    >
      <div className="space-y-5">
        {/* Filter Bar */}
        <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm lg:flex-row lg:items-center lg:justify-between">
          <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search name, code, mobile..."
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

            <div className="relative">
              <Filter className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <select
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value as 'ALL' | UserRole)}
                aria-label="Filter by role"
                className="h-10 w-full appearance-none rounded-lg border border-slate-300 bg-white pl-9 pr-4 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
              >
                {ROLE_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt === 'ALL' ? 'All Roles' : opt}
                  </option>
                ))}
              </select>
            </div>

            <div className="relative">
              <MapPin className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <select
                value={territoryFilter}
                onChange={(e) => setTerritoryFilter(e.target.value)}
                aria-label="Filter by territory"
                className="h-10 w-full appearance-none rounded-lg border border-slate-300 bg-white pl-9 pr-4 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
              >
                <option value="ALL">All Territories</option>
                {territories.map((t) => (
                  <option key={t.territory_id} value={String(t.territory_id)}>
                    {t.territory_name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 lg:justify-end">
            <span className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 tabular-nums">
              {users.length} Users
            </span>
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-blue-600 px-4 text-xs font-semibold text-white transition-colors hover:bg-blue-700"
            >
              <Plus className="h-4 w-4" />
              <span>Add User</span>
            </button>
          </div>
        </div>

        {/* Users List */}
        {loading && users.length === 0 ? (
          <div className="h-80 animate-pulse rounded-xl border border-slate-200 bg-white shadow-sm" />
        ) : error && users.length === 0 ? (
          <div className="rounded-xl border border-red-200 bg-white p-6 shadow-sm">
            <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
              <div className="flex items-start gap-3">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">
                    Unable to load users
                  </h2>
                  <p className="mt-1 text-sm text-slate-600">{error}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void fetchUsers(false)}
                className="inline-flex h-9 shrink-0 items-center rounded-lg bg-blue-600 px-4 text-sm font-medium text-white hover:bg-blue-700"
              >
                Retry
              </button>
            </div>
          </div>
        ) : users.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white px-6 py-14 text-center shadow-sm">
            <Users className="h-8 w-8 text-slate-400" />
            <p className="mt-3 text-sm font-medium text-slate-800">
              No users match your current filters
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Try clearing the search query or switching role/territory filters.
            </p>
          </div>
        ) : (
          <section className="rounded-xl border border-slate-200 bg-white shadow-sm">
            {/* Desktop Table */}
            <div className="hidden overflow-x-auto lg:block">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                    <th className="px-5 py-3">Employee Code</th>
                    <th className="px-4 py-3">Full Name</th>
                    <th className="px-4 py-3">Role</th>
                    <th className="px-4 py-3">Territory</th>
                    <th className="px-4 py-3">Reporting Manager</th>
                    <th className="px-4 py-3">Mobile</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-5 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {users.map((item) => {
                    const isBusy = togglingId === item.mpo_id;
                    const isSelf = isSelfAccount(item);
                    return (
                      <tr
                        key={item.mpo_id}
                        className="transition-colors hover:bg-slate-50/80"
                      >
                        <td className="px-5 py-3.5 font-mono text-xs font-medium text-slate-700">
                          {item.sap_employee_code}
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="font-medium text-slate-900">{item.full_name}</p>
                            {isSelf && (
                              <span className="inline-flex rounded border border-blue-200 bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-blue-700">
                                You
                              </span>
                            )}
                          </div>
                          {item.email && (
                            <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-500">
                              <Mail className="h-3 w-3 text-slate-400" />
                              <span>{item.email}</span>
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3.5">
                          <RoleBadge role={item.role} />
                        </td>
                        <td className="px-4 py-3.5 text-xs text-slate-600">
                          {item.territory_name || '—'}
                        </td>
                        <td className="px-4 py-3.5 text-xs text-slate-600">
                          {item.manager_name ? (
                            <span className="inline-flex items-center gap-1">
                              <UserCheck className="h-3.5 w-3.5 text-slate-400" />
                              <span>{item.manager_name}</span>
                            </span>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                        <td className="px-4 py-3.5 text-xs text-slate-600 tabular-nums">
                          {item.mobile || '—'}
                        </td>
                        <td className="px-4 py-3.5">
                          <span
                            className={`inline-flex rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                              item.is_active
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                : 'border-red-200 bg-red-50 text-red-700'
                            }`}
                          >
                            {item.is_active ? 'Active' : 'Inactive'}
                          </span>
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditModal(item)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
                              title="Edit user"
                            >
                              <Edit3 className="h-3.5 w-3.5 text-blue-600" />
                              <span>Edit</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => openResetPasswordModal(item)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:border-amber-300 hover:bg-amber-50 hover:text-amber-700"
                              title="Reset password"
                            >
                              <KeyRound className="h-3.5 w-3.5 text-amber-600" />
                              <span>Reset</span>
                            </button>

                            <button
                              type="button"
                              disabled={isBusy || isSelf}
                              onClick={() => void handleToggleActive(item)}
                              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                                item.is_active
                                  ? 'border-slate-300 bg-white text-slate-700 hover:border-red-200 hover:bg-red-50 hover:text-red-700'
                                  : 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-600 hover:text-white'
                              }`}
                              title={
                                isSelf
                                  ? 'You cannot suspend your own account'
                                  : item.is_active
                                    ? 'Deactivate user'
                                    : 'Activate user'
                              }
                            >
                              <Power className="h-3.5 w-3.5" />
                              <span>{item.is_active ? 'Disable' : 'Enable'}</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile & Tablet Cards */}
            <div className="divide-y divide-slate-200 lg:hidden">
              {users.map((item) => {
                const isBusy = togglingId === item.mpo_id;
                const isSelf = isSelfAccount(item);
                return (
                  <div key={item.mpo_id} className="space-y-3 p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-semibold text-slate-900">
                            {item.full_name}
                          </p>
                          {isSelf && (
                            <span className="inline-flex rounded border border-blue-200 bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-blue-700">
                              You
                            </span>
                          )}
                          <RoleBadge role={item.role} />
                        </div>
                        <p className="mt-0.5 font-mono text-xs text-slate-500">
                          {item.sap_employee_code}
                        </p>
                      </div>

                      <span
                        className={`shrink-0 rounded border px-2 py-0.5 text-[10px] font-semibold ${
                          item.is_active
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                            : 'border-red-200 bg-red-50 text-red-700'
                        }`}
                      >
                        {item.is_active ? 'Active' : 'Inactive'}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 gap-1.5 text-xs text-slate-600 sm:grid-cols-2">
                      <p className="flex items-center gap-1.5">
                        <MapPin className="h-3.5 w-3.5 text-slate-400" />
                        <span>{item.territory_name || 'No territory'}</span>
                      </p>
                      <p className="flex items-center gap-1.5">
                        <Phone className="h-3.5 w-3.5 text-slate-400" />
                        <span>{item.mobile || 'No mobile'}</span>
                      </p>
                      {item.manager_name && (
                        <p className="flex items-center gap-1.5 sm:col-span-2">
                          <UserCheck className="h-3.5 w-3.5 text-slate-400" />
                          <span>Manager: {item.manager_name}</span>
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 pt-3">
                      <button
                        type="button"
                        onClick={() => openEditModal(item)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700"
                      >
                        <Edit3 className="h-3 w-3 text-blue-600" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openResetPasswordModal(item)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700"
                      >
                        <KeyRound className="h-3 w-3 text-amber-600" />
                        <span>Reset Password</span>
                      </button>
                      <button
                        type="button"
                        disabled={isBusy || isSelf}
                        onClick={() => void handleToggleActive(item)}
                        title={
                          isSelf
                            ? 'You cannot suspend your own account'
                            : item.is_active
                              ? 'Deactivate user'
                              : 'Activate user'
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <Power className="h-3 w-3" />
                        <span>{item.is_active ? 'Disable' : 'Enable'}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </div>

      {/* Create / Edit User Modal */}
      {userModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => {
            if (!submittingUser) setUserModalOpen(false);
          }}
        >
          <div
            className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-4">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  {editingUser ? 'Edit User Account' : 'Create New User'}
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  {editingUser
                    ? `Employee Code: ${editingUser.sap_employee_code}`
                    : 'Fields marked with * are required for Oracle database records.'}
                </p>
              </div>
              <button
                type="button"
                disabled={submittingUser}
                onClick={() => setUserModalOpen(false)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                aria-label="Close modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveUser} className="mt-4 space-y-4">
              {!editingUser && (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="sap-code"
                      className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-600"
                    >
                      SAP Employee Code *
                    </label>
                    <input
                      id="sap-code"
                      type="text"
                      value={sapCode}
                      onChange={(e) => setSapCode(e.target.value)}
                      disabled={submittingUser}
                      placeholder="e.g., MPO1042"
                      className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                      required
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="init-password"
                      className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-600"
                    >
                      Password *
                    </label>
                    <input
                      id="init-password"
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      disabled={submittingUser}
                      placeholder="Minimum 4 characters"
                      className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                      required
                    />
                  </div>
                </div>
              )}

              <div>
                <label
                  htmlFor="user-full-name"
                  className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-600"
                >
                  Full Name *
                </label>
                <input
                  id="user-full-name"
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  disabled={submittingUser}
                  placeholder="Enter full name"
                  className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                  required
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="user-mobile"
                    className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-600"
                  >
                    Mobile Number *
                  </label>
                  <input
                    id="user-mobile"
                    type="tel"
                    value={mobile}
                    onChange={(e) => setMobile(e.target.value)}
                    disabled={submittingUser}
                    placeholder="e.g., 017XXXXXXXX"
                    className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                    required
                  />
                </div>

                <div>
                  <label
                    htmlFor="user-email"
                    className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-600"
                  >
                    Email (Optional)
                  </label>
                  <input
                    id="user-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    disabled={submittingUser}
                    placeholder="user@company.com"
                    className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="user-role"
                    className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-600"
                  >
                    Role *
                  </label>
                  <select
                    id="user-role"
                    value={role}
                    onChange={(e) => setRole(e.target.value as UserRole)}
                    disabled={submittingUser || isEditingSelf}
                    className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500"
                  >
                    <option value="MPO">MPO</option>
                    <option value="MANAGER">MANAGER</option>
                    <option value="ADMIN">ADMIN</option>
                  </select>
                  {isEditingSelf && (
                    <p className="mt-1 text-[11px] text-amber-700">
                      You cannot change your own role
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="user-territory"
                    className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-600"
                  >
                    Territory *
                  </label>
                  <select
                    id="user-territory"
                    value={territoryId}
                    onChange={(e) => setTerritoryId(e.target.value)}
                    disabled={submittingUser}
                    className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                    required
                  >
                    <option value="">Select Territory</option>
                    {territories.map((t) => (
                      <option key={t.territory_id} value={String(t.territory_id)}>
                        {t.territory_name} ({t.area_name})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {role === 'MPO' && (
                <div>
                  <label
                    htmlFor="reporting-manager"
                    className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-600"
                  >
                    Reporting Manager
                  </label>
                  <select
                    id="reporting-manager"
                    value={managerId}
                    onChange={(e) => setManagerId(e.target.value)}
                    disabled={submittingUser}
                    className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                  >
                    <option value="">No Manager Assigned</option>
                    {managers.map((m) => (
                      <option key={m.mpo_id} value={String(m.mpo_id)}>
                        {m.full_name} ({m.sap_employee_code})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {editingUser && (
                <div className="space-y-1">
                  <label
                    className={`flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm ${
                      isEditingSelf ? 'cursor-not-allowed opacity-75' : 'cursor-pointer'
                    }`}
                  >
                    <span className="font-medium text-slate-700">Account Active Status</span>
                    <input
                      type="checkbox"
                      checked={isActive}
                      onChange={(e) => setIsActive(e.target.checked)}
                      disabled={submittingUser || isEditingSelf}
                      className="h-4 w-4 rounded border-slate-300 text-emerald-600 disabled:cursor-not-allowed"
                    />
                  </label>
                  {isEditingSelf && (
                    <p className="text-[11px] text-amber-700">
                      You cannot suspend your own account
                    </p>
                  )}
                </div>
              )}

              {userFormError && (
                <p className="text-xs text-red-600">{userFormError}</p>
              )}

              <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  disabled={submittingUser}
                  onClick={() => setUserModalOpen(false)}
                  className="h-9 rounded-lg border border-slate-300 bg-white px-4 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingUser}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-blue-600 px-4 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  {submittingUser && (
                    <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" />
                  )}
                  <span>{editingUser ? 'Update User' : 'Create User'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reset Password Modal */}
      {resetTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => {
            if (!submittingReset) setResetTarget(null);
          }}
        >
          <div
            className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-4">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  Reset User Password
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  {resetTarget.full_name} ({resetTarget.sap_employee_code})
                </p>
              </div>
              <button
                type="button"
                disabled={submittingReset}
                onClick={() => setResetTarget(null)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                aria-label="Close reset dialog"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleResetPassword} className="mt-4 space-y-4">
              <div>
                <label
                  htmlFor="new-password"
                  className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-600"
                >
                  New Password *
                </label>
                <input
                  id="new-password"
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  disabled={submittingReset}
                  placeholder="Enter new password"
                  className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20"
                  required
                />
                {resetError && (
                  <p className="mt-1.5 text-xs text-red-600">{resetError}</p>
                )}
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  disabled={submittingReset}
                  onClick={() => setResetTarget(null)}
                  className="h-9 rounded-lg border border-slate-300 bg-white px-4 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingReset}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-amber-600 px-4 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
                >
                  {submittingReset && (
                    <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" />
                  )}
                  <span>Set New Password</span>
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

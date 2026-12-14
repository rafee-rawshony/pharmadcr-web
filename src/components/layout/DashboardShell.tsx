'use client';

import React, { useEffect, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  CalendarRange,
  ClipboardList,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  Package,
  RefreshCw,
  ShieldAlert,
  TrendingUp,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { isWebPortalRole } from '@/types/auth';

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  adminOnly?: boolean;
}

const COMMON_NAV_ITEMS: NavItem[] = [
  { label: 'Overview', href: '/dashboard', icon: LayoutDashboard },
  { label: 'Doctor Approvals', href: '/dashboard/approvals', icon: UserCheck },
  { label: 'Assign Tour Plan', href: '/dashboard/tour-plans', icon: CalendarRange },
  { label: 'MPO Progress', href: '/dashboard/mpo-progress', icon: TrendingUp },
];

// Restricted links only shown to ADMIN users
const ADMIN_NAV_ITEMS: NavItem[] = [
  { label: 'Territories', href: '/dashboard/territories', icon: MapPin, adminOnly: true },
  { label: 'Users & Roles', href: '/dashboard/users', icon: Users, adminOnly: true },
  { label: 'Products & Stock', href: '/dashboard/inventory', icon: Package, adminOnly: true },
  { label: 'Activity Logs', href: '/dashboard/logs', icon: ClipboardList, adminOnly: true },
];

interface DashboardShellProps {
  title: string;
  subtitle?: string;
  onRefresh?: () => void;
  isRefreshing?: boolean;
  adminOnly?: boolean;
  children: React.ReactNode;
}

// Corporate light layout shell with fixed sidebar and responsive mobile drawer
export function DashboardShell({
  title,
  subtitle,
  onRefresh,
  isRefreshing = false,
  adminOnly = false,
  children,
}: DashboardShellProps) {
  const { user, isLoading, isAuthenticated, logout } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

  useEffect(() => {
    setMobileDrawerOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!mobileDrawerOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMobileDrawerOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mobileDrawerOpen]);

  if (isLoading || !isAuthenticated || !user || !isWebPortalRole(user.role)) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC]">
        <div className="flex items-center gap-3 text-sm text-slate-600">
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-blue-600 border-t-transparent" />
          <span>Verifying session...</span>
        </div>
      </div>
    );
  }

  const isAdmin = user.role === 'ADMIN';

  const handleRefreshClick = () => {
    if (onRefresh) {
      onRefresh();
    } else {
      router.refresh();
    }
  };

  const isRouteActive = (href: string) => {
    if (href === '/dashboard') {
      return pathname === '/dashboard';
    }
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  const renderSidebarContent = (showCloseButton: boolean) => (
    <div className="flex h-full flex-col bg-white text-slate-700">
      {/* Brand header */}
      <div className="flex h-16 items-center justify-between border-b border-slate-200 px-5">
        <Link href="/dashboard" className="flex items-center gap-3">
          <Image
            src="/web-app-manifest-192x192.png"
            alt="PharmaDCR Logo"
            width={36}
            height={36}
            className="h-9 w-9 shrink-0 rounded-lg shadow-sm"
            priority
          />
          <div className="leading-tight">
            <span className="block text-sm font-semibold tracking-tight text-slate-900">
              PharmaDCR
            </span>
            <span className="block text-[11px] font-medium uppercase tracking-wider text-slate-500">
              Web Console
            </span>
          </div>
        </Link>

        {showCloseButton && (
          <button
            type="button"
            onClick={() => setMobileDrawerOpen(false)}
            className="rounded-md p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 lg:hidden"
            aria-label="Close navigation menu"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      {/* Navigation links */}
      <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-5" aria-label="Primary">
        <div>
          <p className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Field Operations
          </p>
          <ul className="space-y-1">
            {COMMON_NAV_ITEMS.map((item) => {
              const active = isRouteActive(item.href);
              const Icon = item.icon;
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors ${
                      active
                        ? 'border border-blue-200 bg-blue-50 font-medium text-blue-700'
                        : 'border border-transparent font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    <Icon
                      className={`h-4 w-4 shrink-0 ${
                        active ? 'text-blue-600' : 'text-slate-400'
                      }`}
                    />
                    <span className="truncate">{item.label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>

        {isAdmin && (
          <div>
            <p className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Administration
            </p>
            <ul className="space-y-1">
              {ADMIN_NAV_ITEMS.map((item) => {
                const active = isRouteActive(item.href);
                const Icon = item.icon;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors ${
                        active
                          ? 'border border-blue-200 bg-blue-50 font-medium text-blue-700'
                          : 'border border-transparent font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                      }`}
                    >
                      <Icon
                        className={`h-4 w-4 shrink-0 ${
                          active ? 'text-blue-600' : 'text-slate-400'
                        }`}
                      />
                      <span className="truncate">{item.label}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </nav>

      {/* Sidebar account summary */}
      <div className="border-t border-slate-200 p-4">
        <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5">
          <p className="truncate text-xs font-semibold text-slate-900">
            {user.full_name}
          </p>
          <p className="mt-0.5 truncate text-[11px] text-slate-500">
            @{user.username}
            {user.area_name || user.territory_name
              ? ` · ${user.area_name || user.territory_name}`
              : ''}
          </p>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900">
      {/* Desktop Fixed Sidebar (260px) */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[260px] border-r border-slate-200 bg-white lg:block">
        {renderSidebarContent(false)}
      </aside>

      {/* Mobile / Tablet Slide-over Drawer */}
      {mobileDrawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true">
          <div
            className="fixed inset-0 bg-slate-900/50 transition-opacity"
            onClick={() => setMobileDrawerOpen(false)}
          />
          <aside className="fixed inset-y-0 left-0 z-50 w-[260px] border-r border-slate-200 bg-white shadow-xl">
            {renderSidebarContent(true)}
          </aside>
        </div>
      )}

      {/* Main Content Wrapper */}
      <div className="flex min-h-screen flex-col lg:pl-[260px]">
        {/* Top Header Bar */}
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white/95 px-4 backdrop-blur sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 lg:hidden"
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <h1 className="truncate text-base font-semibold tracking-tight text-slate-900 sm:text-lg">
                {title}
              </h1>
              {subtitle && (
                <p className="hidden truncate text-xs text-slate-500 sm:block">
                  {subtitle}
                </p>
              )}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            {/* User name + role badge */}
            <div className="hidden items-center gap-2.5 border-r border-slate-200 pr-3 md:flex">
              <div className="text-right leading-tight">
                <p className="max-w-[160px] truncate text-sm font-medium text-slate-900">
                  {user.full_name}
                </p>
                {(user.territory_name || user.area_name) && (
                  <p className="max-w-[160px] truncate text-[11px] text-slate-500">
                    {user.territory_name || user.area_name}
                  </p>
                )}
              </div>
              <span
                className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold tracking-wide ${
                  isAdmin
                    ? 'border-blue-200 bg-blue-50 text-blue-700'
                    : 'border-emerald-200 bg-emerald-50 text-emerald-700'
                }`}
              >
                {user.role}
              </span>
            </div>

            {/* Compact role badge on mobile */}
            <span
              className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-semibold tracking-wide md:hidden ${
                isAdmin
                  ? 'border-blue-200 bg-blue-50 text-blue-700'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-700'
              }`}
            >
              {user.role}
            </span>

            {/* Refresh Button */}
            <button
              type="button"
              onClick={handleRefreshClick}
              disabled={isRefreshing}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-60 sm:px-3"
              title="Refresh data"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 text-slate-500 ${
                  isRefreshing ? 'animate-spin text-blue-600' : ''
                }`}
              />
              <span className="hidden sm:inline">Refresh</span>
            </button>

            {/* Logout Button */}
            <button
              type="button"
              onClick={logout}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-700 transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-700 sm:px-3"
              title="Sign out"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Logout</span>
            </button>
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 p-4 sm:p-6">
          {adminOnly && !isAdmin ? (
            <div className="mx-auto mt-8 max-w-lg rounded-xl border border-red-200 bg-white p-6 text-center shadow-sm">
              <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full border border-red-200 bg-red-50 text-red-600">
                <ShieldAlert className="h-5 w-5" />
              </div>
              <h2 className="text-base font-semibold text-slate-900">
                Administrator Access Required
              </h2>
              <p className="mt-1.5 text-sm text-slate-600">
                This section is restricted to ADMIN accounts. Your current role ({user.role})
                does not have permission to view this page.
              </p>
              <Link
                href="/dashboard"
                className="mt-5 inline-flex items-center rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-700"
              >
                Return to Overview
              </Link>
            </div>
          ) : (
            children
          )}
        </main>
      </div>
    </div>
  );
}

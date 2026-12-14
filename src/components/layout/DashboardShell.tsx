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
  { label: 'Activity Logs', href: '/dashboard/logs', icon: ClipboardList },
];

const ADMIN_NAV_ITEMS: NavItem[] = [
  { label: 'Territories', href: '/dashboard/territories', icon: MapPin, adminOnly: true },
  { label: 'Users & Roles', href: '/dashboard/users', icon: Users, adminOnly: true },
  { label: 'Products & Stock', href: '/dashboard/inventory', icon: Package, adminOnly: true },
];

interface DashboardShellProps {
  title: string;
  subtitle?: string;
  onRefresh?: () => void;
  isRefreshing?: boolean;
  adminOnly?: boolean;
  children: React.ReactNode;
}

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
      <div className="flex min-h-screen items-center justify-center bg-[#0B0F19]">
        <div className="flex items-center gap-3 text-sm text-slate-400">
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#3B82F6] border-t-transparent" />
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
    <div className="flex h-full flex-col bg-[#131A29] text-slate-200">
      {/* Brand header */}
      <div className="flex h-16 items-center justify-between border-b border-[#1F2937] px-5">
        <Link href="/dashboard" className="flex items-center gap-3">
          <Image
            src="/web-app-manifest-192x192.png"
            alt="PharmaDCR Logo"
            width={36}
            height={36}
            className="h-9 w-9 shrink-0 rounded-lg"
            priority
          />
          <div className="leading-tight">
            <span className="block text-sm font-semibold tracking-tight text-white">
              PharmaDCR
            </span>
            <span className="block text-[11px] font-medium uppercase tracking-wider text-slate-400">
              Web Console
            </span>
          </div>
        </Link>

        {showCloseButton && (
          <button
            type="button"
            onClick={() => setMobileDrawerOpen(false)}
            className="rounded-md p-1.5 text-slate-400 transition-colors hover:bg-[#1F2937] hover:text-white lg:hidden"
            aria-label="Close navigation menu"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      {/* Navigation */}
      <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-5" aria-label="Primary">
        <div>
          <p className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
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
                    className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                      active
                        ? 'border border-[#3B82F6]/30 bg-[#3B82F6]/15 text-white'
                        : 'border border-transparent text-slate-400 hover:bg-[#1F2937]/60 hover:text-slate-100'
                    }`}
                  >
                    <Icon
                      className={`h-4 w-4 shrink-0 ${
                        active ? 'text-[#3B82F6]' : 'text-slate-400'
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
            <p className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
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
                      className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                        active
                          ? 'border border-[#3B82F6]/30 bg-[#3B82F6]/15 text-white'
                          : 'border border-transparent text-slate-400 hover:bg-[#1F2937]/60 hover:text-slate-100'
                      }`}
                    >
                      <Icon
                        className={`h-4 w-4 shrink-0 ${
                          active ? 'text-[#3B82F6]' : 'text-slate-400'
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

      {/* Sidebar Footer Account Summary */}
      <div className="border-t border-[#1F2937] p-4">
        <div className="rounded-lg border border-[#1F2937] bg-[#0B0F19]/60 px-3 py-2.5">
          <p className="truncate text-xs font-medium text-slate-200">{user.full_name}</p>
          <p className="mt-0.5 truncate text-[11px] text-slate-400">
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
    <div className="min-h-screen bg-[#0B0F19] text-slate-100">
      {/* Desktop Fixed Sidebar (260px) */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[260px] border-r border-[#1F2937] lg:block">
        {renderSidebarContent(false)}
      </aside>

      {/* Mobile / Tablet Slide-over Drawer */}
      {mobileDrawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true">
          <div
            className="fixed inset-0 bg-black/70 transition-opacity"
            onClick={() => setMobileDrawerOpen(false)}
          />
          <aside className="fixed inset-y-0 left-0 z-50 w-[260px] border-r border-[#1F2937] shadow-2xl">
            {renderSidebarContent(true)}
          </aside>
        </div>
      )}

      {/* Main Content Wrapper */}
      <div className="flex min-h-screen flex-col lg:pl-[260px]">
        {/* Top Header Bar */}
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-[#1F2937] bg-[#131A29]/95 px-4 backdrop-blur sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#1F2937] bg-[#0B0F19] text-slate-300 transition-colors hover:border-slate-600 hover:text-white lg:hidden"
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <h1 className="truncate text-base font-semibold tracking-tight text-white sm:text-lg">
                {title}
              </h1>
              {subtitle && (
                <p className="hidden truncate text-xs text-slate-400 sm:block">
                  {subtitle}
                </p>
              )}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            {/* User name + role badge */}
            <div className="hidden items-center gap-2.5 border-r border-[#1F2937] pr-3 md:flex">
              <div className="text-right leading-tight">
                <p className="max-w-[160px] truncate text-sm font-medium text-slate-100">
                  {user.full_name}
                </p>
                {(user.territory_name || user.area_name) && (
                  <p className="max-w-[160px] truncate text-[11px] text-slate-400">
                    {user.territory_name || user.area_name}
                  </p>
                )}
              </div>
              <span
                className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold tracking-wide ${
                  isAdmin
                    ? 'border-[#3B82F6]/40 bg-[#3B82F6]/15 text-[#3B82F6]'
                    : 'border-[#10B981]/40 bg-[#10B981]/15 text-[#10B981]'
                }`}
              >
                {user.role}
              </span>
            </div>

            {/* Compact role badge on mobile */}
            <span
              className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-semibold tracking-wide md:hidden ${
                isAdmin
                  ? 'border-[#3B82F6]/40 bg-[#3B82F6]/15 text-[#3B82F6]'
                  : 'border-[#10B981]/40 bg-[#10B981]/15 text-[#10B981]'
              }`}
            >
              {user.role}
            </span>

            {/* Refresh Button */}
            <button
              type="button"
              onClick={handleRefreshClick}
              disabled={isRefreshing}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#1F2937] bg-[#0B0F19] px-2.5 text-xs font-medium text-slate-200 transition-colors hover:border-slate-600 hover:text-white disabled:cursor-not-allowed disabled:opacity-60 sm:px-3"
              title="Refresh data"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 text-slate-400 ${
                  isRefreshing ? 'animate-spin text-[#3B82F6]' : ''
                }`}
              />
              <span className="hidden sm:inline">Refresh</span>
            </button>

            {/* Logout Button */}
            <button
              type="button"
              onClick={logout}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#1F2937] bg-[#0B0F19] px-2.5 text-xs font-medium text-slate-300 transition-colors hover:border-[#EF4444]/50 hover:bg-[#EF4444]/10 hover:text-[#EF4444] sm:px-3"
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
            <div className="mx-auto mt-8 max-w-lg rounded-xl border border-[#EF4444]/30 bg-[#131A29] p-6 text-center">
              <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full border border-[#EF4444]/30 bg-[#EF4444]/10 text-[#EF4444]">
                <ShieldAlert className="h-5 w-5" />
              </div>
              <h2 className="text-base font-semibold text-white">
                Administrator Access Required
              </h2>
              <p className="mt-1.5 text-sm text-slate-400">
                This section is restricted to ADMIN accounts. Your current role ({user.role})
                does not have permission to view this page.
              </p>
              <Link
                href="/dashboard"
                className="mt-5 inline-flex items-center rounded-lg bg-[#3B82F6] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-600"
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

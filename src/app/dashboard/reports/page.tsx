'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Calendar,
  Download,
  FileText,
  Filter,
  MapPin,
  Pill,
  Search,
  User,
  X,
  ZoomIn,
} from 'lucide-react';
import {
  computePresetRange,
  DateRangeFilter,
  DateRangeValue,
} from '@/components/DateRangeFilter';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { MultiRxViewerModal } from '@/components/MultiRxViewerModal';
import { reportsApi } from '@/lib/api';
import { ApiError } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { exportRowsToCsv } from '@/lib/csvExport';
import {
  BrandCallDetailItem,
  BrandCallDetailsSummary,
  BrandCallSummaryItem,
  BrandCallSummaryTotals,
  CallPrescriptionEntry,
  MpoCallDetailItem,
  MpoCallDetailsSummary,
  MpoCallSummaryItem,
  MpoCallSummaryTotals,
  QualifiedFilter,
  ReportFilterMpoOption,
  ReportFilterProductOption,
} from '@/types/dashboard';

type ReportTab =
  | 'MPO_SUMMARY'
  | 'MPO_DETAILS'
  | 'BRAND_SUMMARY'
  | 'BRAND_DETAILS';

function formatDateHeading(raw?: string | null): string {
  if (!raw) return 'Date Unknown';
  const parsed = new Date(`${raw}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return raw;
  return parsed.toLocaleDateString(undefined, {
    weekday: 'short',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function formatTimeOnly(raw?: string | null): string {
  if (!raw) return 'Time N/A';
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return raw;
  return parsed.toLocaleTimeString(undefined, {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatDateTimeShort(rawDate?: string | null, rawTime?: string | null): string {
  const source = rawTime || rawDate;
  if (!source) return 'N/A';
  const parsed = new Date(source);
  if (Number.isNaN(parsed.getTime())) return source;
  return parsed.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function QualifiedBadge({ isQualified }: { isQualified: boolean }) {
  return (
    <span
      className={`inline-flex rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
        isQualified
          ? 'border-blue-200 bg-blue-50 text-blue-700'
          : 'border-slate-200 bg-slate-100 text-slate-600'
      }`}
    >
      {isQualified ? 'Qualified' : 'Non-Qualified'}
    </span>
  );
}

function SourceBadge({ source }: { source: BrandCallDetailItem['source'] }) {
  if (source === 'BOTH') {
    return (
      <span className="inline-flex rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
        Both
      </span>
    );
  }
  if (source === 'DETAILED_IN_CALL') {
    return (
      <span className="inline-flex rounded border border-blue-200 bg-blue-50 px-2 py-0.5 text-[10px] font-semibold text-blue-700">
        Detailed in Call
      </span>
    );
  }
  return (
    <span className="inline-flex rounded border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700">
      Tagged in Rx
    </span>
  );
}

// Production Call Reports page (MPO-wise Summary & Details, Brand-wise Summary & Details + CSV export)
export default function ReportsPage() {
  const { isAuthenticated, isLoading: authLoading } = useAuth();

  const [activeTab, setActiveTab] = useState<ReportTab>('MPO_SUMMARY');
  const [dateRange, setDateRange] = useState<DateRangeValue>(() =>
    computePresetRange('THIS_MONTH'),
  );
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [selectedMpoId, setSelectedMpoId] = useState<number | ''>('');
  const [selectedProductId, setSelectedProductId] = useState<number | ''>('');
  const [qualifiedFilter, setQualifiedFilter] = useState<QualifiedFilter>('ALL');

  const [mpoOptions, setMpoOptions] = useState<ReportFilterMpoOption[]>([]);
  const [productOptions, setProductOptions] = useState<ReportFilterProductOption[]>([]);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Tab 1: MPO-wise Summary
  const [mpoSummaryItems, setMpoSummaryItems] = useState<MpoCallSummaryItem[]>([]);
  const [mpoSummaryTotals, setMpoSummaryTotals] = useState<MpoCallSummaryTotals>({
    total_mpos: 0,
    total_calls: 0,
    total_rx: 0,
    qualified_calls: 0,
    non_qualified_calls: 0,
    qualified_rx: 0,
    non_qualified_rx: 0,
  });

  // Tab 2: MPO-wise Details
  const [mpoDetailItems, setMpoDetailItems] = useState<MpoCallDetailItem[]>([]);
  const [mpoDetailSummary, setMpoDetailSummary] = useState<MpoCallDetailsSummary>({
    total_calls: 0,
    total_rx: 0,
    unique_doctors: 0,
    qualified_calls: 0,
    non_qualified_calls: 0,
    qualified_rx: 0,
    non_qualified_rx: 0,
  });

  // Tab 3: Brand-wise Summary
  const [brandSummaryItems, setBrandSummaryItems] = useState<BrandCallSummaryItem[]>([]);
  const [brandSummaryTotals, setBrandSummaryTotals] = useState<BrandCallSummaryTotals>({
    total_brands_active: 0,
    total_calls: 0,
    total_rx: 0,
    unique_doctors: 0,
  });

  // Tab 4: Brand-wise Details
  const [brandDetailItems, setBrandDetailItems] = useState<BrandCallDetailItem[]>([]);
  const [brandDetailSummary, setBrandDetailSummary] = useState<BrandCallDetailsSummary>({
    total_calls: 0,
    unique_doctors: 0,
    total_rx: 0,
    qualified_calls: 0,
    non_qualified_calls: 0,
  });

  // Shared Multi-Rx Viewer modal state
  const [rxModalTarget, setRxModalTarget] = useState<{
    title: string;
    subtitle: string;
    prescriptions: CallPrescriptionEntry[];
    rxCount: number;
  } | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    if (authLoading || !isAuthenticated) return;
    let cancelled = false;
    Promise.all([reportsApi.getFilterMpos(), reportsApi.getFilterProducts()])
      .then(([mpos, prods]) => {
        if (!cancelled) {
          setMpoOptions(mpos);
          setProductOptions(prods);
        }
      })
      .catch(() => {
        // Non-blocking dropdown metadata
      });
    return () => {
      cancelled = true;
    };
  }, [authLoading, isAuthenticated]);

  const fetchReport = useCallback(
    async (isManualRefresh = false) => {
      if (isManualRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);

      try {
        const from_date = dateRange.fromDate || undefined;
        const to_date = dateRange.toDate || undefined;
        const search = debouncedSearch || undefined;
        const mpo_id = selectedMpoId === '' ? undefined : selectedMpoId;
        const product_id = selectedProductId === '' ? undefined : selectedProductId;

        if (activeTab === 'MPO_SUMMARY') {
          const res = await reportsApi.getMpoCallSummary({
            from_date,
            to_date,
            search,
          });
          setMpoSummaryItems(res.items);
          setMpoSummaryTotals(res.totals);
        } else if (activeTab === 'MPO_DETAILS') {
          const res = await reportsApi.getMpoCallDetails({
            mpo_id,
            from_date,
            to_date,
            qualified: qualifiedFilter,
            search,
          });
          setMpoDetailItems(res.items);
          setMpoDetailSummary(res.summary);
        } else if (activeTab === 'BRAND_SUMMARY') {
          const res = await reportsApi.getBrandCallSummary({
            from_date,
            to_date,
            mpo_id,
            search,
          });
          setBrandSummaryItems(res.items);
          setBrandSummaryTotals(res.totals);
        } else {
          const res = await reportsApi.getBrandCallDetails({
            product_id,
            from_date,
            to_date,
            mpo_id,
            qualified: qualifiedFilter,
            search,
          });
          setBrandDetailItems(res.items);
          setBrandDetailSummary(res.summary);
        }
      } catch (err) {
        const msg =
          err instanceof ApiError || err instanceof Error
            ? err.message
            : 'Failed to load report data.';
        setError(msg);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [
      activeTab,
      dateRange.fromDate,
      dateRange.toDate,
      debouncedSearch,
      selectedMpoId,
      selectedProductId,
      qualifiedFilter,
    ],
  );

  useEffect(() => {
    if (authLoading || !isAuthenticated) return;
    void fetchReport(false);
  }, [authLoading, isAuthenticated, fetchReport]);

  // Group chronological MPO-wise Detail items by visit_date
  const groupedMpoDetails = useMemo(() => {
    const groups: Array<{ date: string; rows: MpoCallDetailItem[] }> = [];
    const byDate = new Map<string, MpoCallDetailItem[]>();

    for (const item of mpoDetailItems) {
      const dateKey = item.visit_date || 'Unknown';
      if (!byDate.has(dateKey)) {
        const arr: MpoCallDetailItem[] = [];
        byDate.set(dateKey, arr);
        groups.push({ date: dateKey, rows: arr });
      }
      byDate.get(dateKey)!.push(item);
    }

    return groups;
  }, [mpoDetailItems]);

  const handleDrillToMpoDetails = (mpoId: number) => {
    setSelectedMpoId(mpoId);
    setActiveTab('MPO_DETAILS');
  };

  const handleDrillToBrandDetails = (productId: number) => {
    setSelectedProductId(productId);
    setActiveTab('BRAND_DETAILS');
  };

  const handleExportCsv = () => {
    const rangeTag =
      dateRange.fromDate && dateRange.toDate
        ? `${dateRange.fromDate}_to_${dateRange.toDate}`
        : 'all_time';

    if (activeTab === 'MPO_SUMMARY') {
      exportRowsToCsv(
        `mpo_call_summary_${rangeTag}.csv`,
        [
          'Employee Code',
          'MPO Name',
          'Territory Code',
          'Territory Name',
          'Total Calls',
          'Total Rx',
          'Qualified Doctor Calls',
          'Non-Qualified Doctor Calls',
          'Qualified Rx',
          'Non-Qualified Rx',
        ],
        mpoSummaryItems.map((r) => [
          r.employee_code,
          r.mpo_name,
          r.territory_code,
          r.territory_name || '',
          r.total_calls,
          r.total_rx,
          r.qualified_calls,
          r.non_qualified_calls,
          r.qualified_rx,
          r.non_qualified_rx,
        ]),
      );
      return;
    }

    if (activeTab === 'MPO_DETAILS') {
      exportRowsToCsv(
        `mpo_call_details_${rangeTag}.csv`,
        [
          'Date',
          'Call Time',
          'MPO Name',
          'Employee Code',
          'Territory',
          'Doctor Name',
          'Degree',
          'Designation',
          'Qualified Status',
          'Chamber / Location',
          'Work With',
          'Rx Count',
        ],
        mpoDetailItems.map((r) => [
          r.visit_date,
          formatTimeOnly(r.check_in_time),
          r.mpo_name,
          r.employee_code,
          r.territory_name || '',
          r.doctor_name,
          r.degree || '',
          r.designation || '',
          r.is_qualified ? 'Qualified' : 'Non-Qualified',
          [r.chamber_name, r.location_text].filter(Boolean).join(' — '),
          r.work_with.join(', '),
          r.rx_count,
        ]),
      );
      return;
    }

    if (activeTab === 'BRAND_SUMMARY') {
      exportRowsToCsv(
        `brand_call_summary_${rangeTag}.csv`,
        [
          'SAP Code',
          'Brand Name',
          'Strength & Dosage',
          'Generic Name',
          'Total Calls',
          'Unique Doctors',
          'Total Rx',
          'Qualified Doctor Calls',
          'Non-Qualified Doctor Calls',
          'Qualified Rx',
          'Non-Qualified Rx',
        ],
        brandSummaryItems.map((r) => [
          r.sap_material_code,
          r.brand_name,
          r.strength_dosage,
          r.generic_name,
          r.total_calls,
          r.unique_doctors,
          r.total_rx,
          r.qualified_calls,
          r.non_qualified_calls,
          r.qualified_rx,
          r.non_qualified_rx,
        ]),
      );
      return;
    }

    exportRowsToCsv(
      `brand_call_details_${rangeTag}.csv`,
      [
        'Visit Date',
        'Call Time',
        'Brand Name',
        'Doctor Name',
        'Degree',
        'Designation',
        'Qualified Status',
        'Chamber Name',
        'Chamber Address',
        'MPO Name',
        'Territory',
        'Source',
        'Rx Count',
      ],
      brandDetailItems.map((r) => [
        r.visit_date,
        formatTimeOnly(r.call_time),
        r.brand_name,
        r.doctor_name,
        r.degree || '',
        r.designation || '',
        r.is_qualified ? 'Qualified' : 'Non-Qualified',
        r.chamber_name || '',
        r.chamber_address || '',
        r.mpo_name,
        r.territory_name || '',
        r.source,
        r.rx_count,
      ]),
    );
  };

  const showMpoDropdown =
    activeTab === 'MPO_DETAILS' ||
    activeTab === 'BRAND_SUMMARY' ||
    activeTab === 'BRAND_DETAILS';
  const showBrandDropdown = activeTab === 'BRAND_DETAILS';
  const showQualifiedDropdown =
    activeTab === 'MPO_DETAILS' || activeTab === 'BRAND_DETAILS';

  const currentRowCount =
    activeTab === 'MPO_SUMMARY'
      ? mpoSummaryItems.length
      : activeTab === 'MPO_DETAILS'
        ? mpoDetailItems.length
        : activeTab === 'BRAND_SUMMARY'
          ? brandSummaryItems.length
          : brandDetailItems.length;

  return (
    <DashboardShell
      title="Call Reports"
      subtitle="Analyze field performance by MPO, chronological call activity, and product brand coverage"
      onRefresh={() => void fetchReport(true)}
      isRefreshing={refreshing || loading}
    >
      <div className="space-y-5">
        {/* Report Tabs + Shared Filter Toolbar */}
        <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3.5">
            <div className="inline-flex flex-wrap rounded-lg border border-slate-200 bg-slate-50 p-1">
              {(
                [
                  { id: 'MPO_SUMMARY', label: 'MPO-wise Summary' },
                  { id: 'MPO_DETAILS', label: 'MPO-wise Details' },
                  { id: 'BRAND_SUMMARY', label: 'Brand-wise Summary' },
                  { id: 'BRAND_DETAILS', label: 'Brand-wise Details' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                    activeTab === tab.id
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              disabled={loading || currentRowCount === 0}
              onClick={handleExportCsv}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5 text-blue-600" />
              <span>Export CSV</span>
            </button>
          </div>

          {/* Search, Dropdown Filters & Reusable DateRangeFilter */}
          <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
            <div className="flex flex-1 flex-wrap items-center gap-2.5">
              <div className="relative w-full sm:max-w-xs">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Search doctor, MPO, brand, territory..."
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

              {showMpoDropdown && (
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
              )}

              {showBrandDropdown && (
                <div className="relative">
                  <Pill className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <select
                    value={selectedProductId}
                    onChange={(e) =>
                      setSelectedProductId(e.target.value ? Number(e.target.value) : '')
                    }
                    aria-label="Filter by Brand"
                    className="h-10 appearance-none rounded-lg border border-slate-300 bg-white pl-9 pr-8 text-xs font-medium text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                  >
                    <option value="">All Brands</option>
                    {productOptions.map((p) => (
                      <option key={p.product_id} value={p.product_id}>
                        {p.brand_name}
                        {p.strength_dosage ? ` (${p.strength_dosage})` : ''}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {showQualifiedDropdown && (
                <div className="relative">
                  <Filter className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <select
                    value={qualifiedFilter}
                    onChange={(e) => setQualifiedFilter(e.target.value as QualifiedFilter)}
                    aria-label="Filter by doctor qualification"
                    className="h-10 appearance-none rounded-lg border border-slate-300 bg-white pl-9 pr-8 text-xs font-medium text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                  >
                    <option value="ALL">All Doctors</option>
                    <option value="QUALIFIED">Qualified Only</option>
                    <option value="NON_QUALIFIED">Non-Qualified Only</option>
                  </select>
                </div>
              )}
            </div>

            <DateRangeFilter
              value={dateRange}
              defaultPreset="THIS_MONTH"
              allowAllTime
              onChange={setDateRange}
            />
          </div>
        </div>

        {/* KPI Strips per Tab */}
        {activeTab === 'MPO_SUMMARY' && (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Total MPOs
              </p>
              <p className="mt-1 text-xl font-bold text-slate-900 tabular-nums">
                {mpoSummaryTotals.total_mpos}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Total Calls
              </p>
              <p className="mt-1 text-xl font-bold text-slate-900 tabular-nums">
                {mpoSummaryTotals.total_calls}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Total Rx
              </p>
              <p className="mt-1 text-xl font-bold text-blue-700 tabular-nums">
                {mpoSummaryTotals.total_rx}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Qualified Doctor Calls
              </p>
              <p className="mt-1 text-xl font-bold text-blue-700 tabular-nums">
                {mpoSummaryTotals.qualified_calls}
              </p>
              <p className="mt-0.5 text-[11px] font-medium text-slate-500 tabular-nums">
                Rx: {mpoSummaryTotals.qualified_rx}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Non-Qualified Doctor Calls
              </p>
              <p className="mt-1 text-xl font-bold text-slate-700 tabular-nums">
                {mpoSummaryTotals.non_qualified_calls}
              </p>
              <p className="mt-0.5 text-[11px] font-medium text-slate-500 tabular-nums">
                Rx: {mpoSummaryTotals.non_qualified_rx}
              </p>
            </div>
          </div>
        )}

        {activeTab === 'MPO_DETAILS' && (
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Total Calls
              </p>
              <p className="mt-1 text-xl font-bold text-slate-900 tabular-nums">
                {mpoDetailSummary.total_calls}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Total Rx
              </p>
              <p className="mt-1 text-xl font-bold text-blue-700 tabular-nums">
                {mpoDetailSummary.total_rx}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Qualified (Calls / Rx)
              </p>
              <p className="mt-1 text-lg font-bold text-slate-900 tabular-nums">
                <span className="text-blue-700">{mpoDetailSummary.qualified_calls}</span>
                <span className="mx-1.5 text-slate-400">/</span>
                <span className="text-emerald-700">{mpoDetailSummary.qualified_rx}</span>
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Non-Qualified (Calls / Rx)
              </p>
              <p className="mt-1 text-lg font-bold text-slate-900 tabular-nums">
                <span>{mpoDetailSummary.non_qualified_calls}</span>
                <span className="mx-1.5 text-slate-400">/</span>
                <span className="text-slate-600">{mpoDetailSummary.non_qualified_rx}</span>
              </p>
            </div>
          </div>
        )}

        {activeTab === 'BRAND_SUMMARY' && (
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Active Brands
              </p>
              <p className="mt-1 text-xl font-bold text-slate-900 tabular-nums">
                {brandSummaryTotals.total_brands_active}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Total Detailed Calls
              </p>
              <p className="mt-1 text-xl font-bold text-slate-900 tabular-nums">
                {brandSummaryTotals.total_calls}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Total Rx Tags
              </p>
              <p className="mt-1 text-xl font-bold text-blue-700 tabular-nums">
                {brandSummaryTotals.total_rx}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Unique Doctors
              </p>
              <p className="mt-1 text-xl font-bold text-slate-900 tabular-nums">
                {brandSummaryTotals.unique_doctors}
              </p>
            </div>
          </div>
        )}

        {activeTab === 'BRAND_DETAILS' && (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Total Calls
              </p>
              <p className="mt-1 text-xl font-bold text-slate-900 tabular-nums">
                {brandDetailSummary.total_calls}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Unique Doctors
              </p>
              <p className="mt-1 text-xl font-bold text-slate-900 tabular-nums">
                {brandDetailSummary.unique_doctors}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Total Rx
              </p>
              <p className="mt-1 text-xl font-bold text-blue-700 tabular-nums">
                {brandDetailSummary.total_rx}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Qualified Doctor Calls
              </p>
              <p className="mt-1 text-xl font-bold text-blue-700 tabular-nums">
                {brandDetailSummary.qualified_calls}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Non-Qualified Doctor Calls
              </p>
              <p className="mt-1 text-xl font-bold text-slate-700 tabular-nums">
                {brandDetailSummary.non_qualified_calls}
              </p>
            </div>
          </div>
        )}

        {/* Report Body */}
        {loading ? (
          <div className="h-72 animate-pulse rounded-xl border border-slate-200 bg-white p-5 shadow-sm" />
        ) : error ? (
          <div className="rounded-xl border border-red-200 bg-white p-6 shadow-sm">
            <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
              <div className="flex items-start gap-3">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">
                    Could not load report data
                  </h2>
                  <p className="mt-1 text-sm text-slate-600">{error}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void fetchReport(false)}
                className="inline-flex h-9 shrink-0 items-center rounded-lg bg-blue-600 px-4 text-sm font-medium text-white hover:bg-blue-700"
              >
                Retry
              </button>
            </div>
          </div>
        ) : currentRowCount === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white px-6 py-14 text-center shadow-sm">
            <div className="flex h-12 w-12 items-center justify-center rounded-full border border-blue-200 bg-blue-50 text-blue-600">
              <BarChart3 className="h-5 w-5" />
            </div>
            <h2 className="mt-4 text-base font-semibold text-slate-900">
              No records match the current filters
            </h2>
            <p className="mt-1 max-w-md text-xs text-slate-500">
              Try expanding the date range (for example All Time) or clearing active filters.
            </p>
          </div>
        ) : activeTab === 'MPO_SUMMARY' ? (
          /* ================= TAB 1: MPO-WISE SUMMARY ================= */
          <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                    <th className="px-4 py-3">Employee Code</th>
                    <th className="px-4 py-3">MPO Name</th>
                    <th className="px-4 py-3">Territory Code</th>
                    <th className="px-4 py-3">Territory Name</th>
                    <th className="px-4 py-3 text-right">Total Calls</th>
                    <th className="px-4 py-3 text-right">Total Rx</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {mpoSummaryItems.map((row) => (
                    <tr
                      key={row.mpo_id}
                      onClick={() => handleDrillToMpoDetails(row.mpo_id)}
                      className="cursor-pointer transition-colors hover:bg-blue-50/40"
                    >
                      <td className="px-4 py-3.5 font-mono text-xs font-medium text-slate-700">
                        {row.employee_code || '—'}
                      </td>
                      <td className="px-4 py-3.5 font-semibold text-slate-900">
                        {row.mpo_name}
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs text-slate-600">
                        {row.territory_code || '—'}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-700">
                        {row.territory_name || 'Unassigned'}
                      </td>
                      <td className="px-4 py-3.5 text-right font-semibold text-slate-900 tabular-nums">
                        {row.total_calls}
                      </td>
                      <td className="px-4 py-3.5 text-right font-semibold text-blue-700 tabular-nums">
                        {row.total_rx}
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600">
                          <span>View Details</span>
                          <ArrowRight className="h-3.5 w-3.5" />
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        ) : activeTab === 'MPO_DETAILS' ? (
          /* ================= TAB 2: MPO-WISE DETAILS (CHRONOLOGICAL BY DATE) ================= */
          <div className="space-y-4">
            {groupedMpoDetails.map((group) => (
              <section
                key={group.date}
                className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm"
              >
                <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-2.5">
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-800">
                    <Calendar className="h-3.5 w-3.5 text-blue-600" />
                    <span>{formatDateHeading(group.date)}</span>
                  </div>
                  <span className="rounded bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600 border border-slate-200 tabular-nums">
                    {group.rows.length} Call{group.rows.length === 1 ? '' : 's'}
                  </span>
                </div>

                <div className="hidden overflow-x-auto lg:block">
                  <table className="w-full border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 bg-white text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                        <th className="px-4 py-2.5">Call Time &amp; MPO</th>
                        <th className="px-4 py-2.5">Doctor</th>
                        <th className="px-4 py-2.5">Degree &amp; Designation</th>
                        <th className="px-4 py-2.5">Location / Chamber</th>
                        <th className="px-4 py-2.5">Work With</th>
                        <th className="px-4 py-2.5 text-right">Rx</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 align-top">
                      {group.rows.map((item) => (
                        <tr key={item.visit_id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-3 whitespace-nowrap">
                            <p className="text-xs font-semibold text-slate-900">
                              {formatTimeOnly(item.check_in_time)}
                              {item.visit_shift ? ` · ${item.visit_shift}` : ''}
                            </p>
                            <p className="mt-0.5 text-xs text-slate-600">{item.mpo_name}</p>
                            {item.territory_name && (
                              <p className="text-[11px] text-slate-400">{item.territory_name}</p>
                            )}
                          </td>

                          <td className="px-4 py-3">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <p className="font-semibold text-slate-900">{item.doctor_name}</p>
                              <QualifiedBadge isQualified={item.is_qualified} />
                            </div>
                            {item.specialty && (
                              <p className="mt-0.5 text-xs text-slate-500">{item.specialty}</p>
                            )}
                          </td>

                          <td className="px-4 py-3 text-xs">
                            <p className="font-medium text-slate-800">{item.degree || 'N/A'}</p>
                            <p className="mt-0.5 text-slate-500">
                              {item.designation || '—'}
                            </p>
                          </td>

                          <td className="px-4 py-3 text-xs">
                            <p className="font-medium text-slate-800">
                              {item.chamber_name || 'Chamber'}
                            </p>
                            {item.location_text && (
                              <p className="mt-0.5 flex items-start gap-1 text-slate-500 max-w-xs">
                                <MapPin className="mt-0.5 h-3 w-3 shrink-0 text-slate-400" />
                                <span>{item.location_text}</span>
                              </p>
                            )}
                          </td>

                          <td className="px-4 py-3">
                            {item.work_with.length > 0 ? (
                              <div className="flex flex-wrap gap-1">
                                {item.work_with.map((person, idx) => (
                                  <span
                                    key={`rww-${idx}`}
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

                          <td className="px-4 py-3 text-right">
                            {item.rx_count > 0 ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setRxModalTarget({
                                    title: item.doctor_name,
                                    subtitle: `MPO: ${item.mpo_name} · ${formatDateTimeShort(item.visit_date, item.check_in_time)}`,
                                    prescriptions: item.prescriptions,
                                    rxCount: item.rx_count,
                                  })
                                }
                                className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-100 tabular-nums"
                              >
                                <ZoomIn className="h-3 w-3" />
                                <span>{item.rx_count} Rx</span>
                              </button>
                            ) : (
                              <span className="text-xs text-slate-400">0 Rx</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Mobile Cards for MPO Details */}
                <div className="divide-y divide-slate-200 lg:hidden">
                  {group.rows.map((item) => (
                    <div key={item.visit_id} className="space-y-2.5 p-4 text-xs">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="text-sm font-semibold text-slate-900">
                              {item.doctor_name}
                            </p>
                            <QualifiedBadge isQualified={item.is_qualified} />
                          </div>
                          <p className="text-slate-500">
                            {[item.degree, item.designation].filter(Boolean).join(' · ')}
                          </p>
                        </div>
                        <span className="font-semibold text-slate-700">
                          {formatTimeOnly(item.check_in_time)}
                        </span>
                      </div>

                      <p className="text-slate-600">
                        {item.mpo_name} · {item.chamber_name || item.location_text || 'Chamber'}
                      </p>

                      {item.work_with.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {item.work_with.map((person, idx) => (
                            <span
                              key={`mrww-${idx}`}
                              className="inline-flex rounded border border-indigo-200 bg-indigo-50 px-1.5 py-0.5 text-[11px] font-medium text-indigo-700"
                            >
                              {person}
                            </span>
                          ))}
                        </div>
                      )}

                      {item.rx_count > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            setRxModalTarget({
                              title: item.doctor_name,
                              subtitle: `MPO: ${item.mpo_name} · ${formatDateTimeShort(item.visit_date, item.check_in_time)}`,
                              prescriptions: item.prescriptions,
                              rxCount: item.rx_count,
                            })
                          }
                          className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700"
                        >
                          <ZoomIn className="h-3 w-3" />
                          <span>View {item.rx_count} Rx</span>
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            ))}
          </div>
        ) : activeTab === 'BRAND_SUMMARY' ? (
          /* ================= TAB 3: BRAND-WISE SUMMARY ================= */
          <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                    <th className="px-4 py-3">Code</th>
                    <th className="px-4 py-3">Brand Name &amp; Strength</th>
                    <th className="px-4 py-3">Generic</th>
                    <th className="px-4 py-3 text-right">Total Calls</th>
                    <th className="px-4 py-3 text-right">Unique Doctors</th>
                    <th className="px-4 py-3 text-right">Total Rx</th>
                    <th className="px-4 py-3 text-right">Qualified</th>
                    <th className="px-4 py-3 text-right">Non-Qualified</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {brandSummaryItems.map((row) => (
                    <tr
                      key={row.product_id}
                      onClick={() => handleDrillToBrandDetails(row.product_id)}
                      className="cursor-pointer transition-colors hover:bg-blue-50/40"
                    >
                      <td className="px-4 py-3.5 font-mono text-xs text-slate-600">
                        {row.sap_material_code}
                      </td>
                      <td className="px-4 py-3.5">
                        <p className="font-semibold text-slate-900">{row.brand_name}</p>
                        {row.strength_dosage && (
                          <p className="text-xs text-slate-500">{row.strength_dosage}</p>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-700">{row.generic_name}</td>
                      <td className="px-4 py-3.5 text-right font-semibold text-slate-900 tabular-nums">
                        {row.total_calls}
                      </td>
                      <td className="px-4 py-3.5 text-right font-medium text-slate-700 tabular-nums">
                        {row.unique_doctors}
                      </td>
                      <td className="px-4 py-3.5 text-right font-semibold text-blue-700 tabular-nums">
                        {row.total_rx}
                      </td>
                      <td className="px-4 py-3.5 text-right font-semibold text-blue-700 tabular-nums">
                        {row.qualified_calls}
                      </td>
                      <td className="px-4 py-3.5 text-right font-medium text-slate-600 tabular-nums">
                        {row.non_qualified_calls}
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600">
                          <span>View Details</span>
                          <ArrowRight className="h-3.5 w-3.5" />
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        ) : (
          /* ================= TAB 4: BRAND-WISE DETAILS ================= */
          <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="hidden overflow-x-auto lg:block">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                    <th className="px-4 py-3">Date &amp; Time</th>
                    <th className="px-4 py-3">Brand</th>
                    <th className="px-4 py-3">Doctor</th>
                    <th className="px-4 py-3">Chamber &amp; Location</th>
                    <th className="px-4 py-3">MPO &amp; Territory</th>
                    <th className="px-4 py-3">Source</th>
                    <th className="px-4 py-3 text-right">Rx</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 align-top">
                  {brandDetailItems.map((item, idx) => (
                    <tr
                      key={`${item.visit_id}-${item.product_id}-${idx}`}
                      className="hover:bg-slate-50/70"
                    >
                      <td className="px-4 py-3.5 text-xs text-slate-700 whitespace-nowrap">
                        {formatDateTimeShort(item.visit_date, item.call_time)}
                      </td>

                      <td className="px-4 py-3.5">
                        <span className="inline-flex rounded border border-blue-200 bg-blue-50 px-2 py-0.5 text-xs font-semibold text-blue-700">
                          {item.brand_name}
                        </span>
                      </td>

                      <td className="px-4 py-3.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="font-semibold text-slate-900">{item.doctor_name}</p>
                          <QualifiedBadge isQualified={item.is_qualified} />
                        </div>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {[item.degree, item.designation].filter(Boolean).join(' · ')}
                        </p>
                      </td>

                      <td className="px-4 py-3.5 text-xs">
                        <p className="font-medium text-slate-800">
                          {item.chamber_name || 'Chamber'}
                        </p>
                        {item.chamber_address && (
                          <p className="mt-0.5 max-w-xs text-slate-500">{item.chamber_address}</p>
                        )}
                      </td>

                      <td className="px-4 py-3.5 text-xs">
                        <p className="font-medium text-slate-800">{item.mpo_name}</p>
                        {item.territory_name && (
                          <p className="mt-0.5 text-slate-500">{item.territory_name}</p>
                        )}
                      </td>

                      <td className="px-4 py-3.5">
                        <SourceBadge source={item.source} />
                      </td>

                      <td className="px-4 py-3.5 text-right">
                        {item.rx_count > 0 ? (
                          <button
                            type="button"
                            onClick={() =>
                              setRxModalTarget({
                                title: `${item.brand_name} — ${item.doctor_name}`,
                                subtitle: `MPO: ${item.mpo_name} · ${formatDateTimeShort(item.visit_date, item.call_time)}`,
                                prescriptions: item.prescriptions,
                                rxCount: item.rx_count,
                              })
                            }
                            className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-100 tabular-nums"
                          >
                            <ZoomIn className="h-3 w-3" />
                            <span>{item.rx_count} Rx</span>
                          </button>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs text-slate-400">
                            <FileText className="h-3 w-3" />
                            <span>0 Rx</span>
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards for Brand Details */}
            <div className="divide-y divide-slate-200 lg:hidden">
              {brandDetailItems.map((item, idx) => (
                <div
                  key={`mbd-${item.visit_id}-${item.product_id}-${idx}`}
                  className="space-y-2.5 p-4 text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded border border-blue-200 bg-blue-50 px-1.5 py-0.5 text-[11px] font-semibold text-blue-700">
                          {item.brand_name}
                        </span>
                        <SourceBadge source={item.source} />
                      </div>
                      <p className="mt-1.5 text-sm font-semibold text-slate-900">
                        {item.doctor_name}
                      </p>
                      <p className="text-slate-500">
                        {[item.degree, item.designation].filter(Boolean).join(' · ')}
                      </p>
                    </div>
                    <QualifiedBadge isQualified={item.is_qualified} />
                  </div>

                  <p className="text-slate-600">
                    {item.mpo_name}
                    {item.territory_name ? ` · ${item.territory_name}` : ''} ·{' '}
                    {formatDateTimeShort(item.visit_date, item.call_time)}
                  </p>

                  {item.rx_count > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        setRxModalTarget({
                          title: `${item.brand_name} — ${item.doctor_name}`,
                          subtitle: `MPO: ${item.mpo_name} · ${formatDateTimeShort(item.visit_date, item.call_time)}`,
                          prescriptions: item.prescriptions,
                          rxCount: item.rx_count,
                        })
                      }
                      className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700"
                    >
                      <ZoomIn className="h-3 w-3" />
                      <span>View {item.rx_count} Rx</span>
                    </button>
                  )}
                </div>
              ))}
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

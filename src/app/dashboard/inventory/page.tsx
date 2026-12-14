'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Boxes,
  Check,
  ChevronDown,
  Edit3,
  Gift,
  Package,
  Pill,
  Plus,
  Search,
  Users,
  X,
} from 'lucide-react';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { Toast, ToastState } from '@/components/ui/Toast';
import { ApiError, inventoryApi, usersApi } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import {
  AdminUser,
  MpoStockSnapshot,
  PromotionalGift,
  SampleProduct,
} from '@/types/admin';

type InventoryTab = 'PRODUCTS' | 'GIFTS' | 'STOCKS';

const UNIT_OPTIONS = ['PCS', 'BOX', 'PACK', 'BOTTLE', 'SET', 'UNIT'];

function formatDateShort(raw?: string | null): string {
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

// Admin-only 3-tab catalog and MPO stock allocation console
export default function InventoryPage() {
  const { user, isAuthenticated, isLoading: authLoading } = useAuth();
  const isAdmin = user?.role === 'ADMIN';

  const [activeTab, setActiveTab] = useState<InventoryTab>('PRODUCTS');
  const [products, setProducts] = useState<SampleProduct[]>([]);
  const [gifts, setGifts] = useState<PromotionalGift[]>([]);
  const [mpos, setMpos] = useState<AdminUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);

  // Search filters for Products and Gifts
  const [productSearch, setProductSearch] = useState('');
  const [giftSearch, setGiftSearch] = useState('');

  // Product modal state
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<SampleProduct | null>(null);
  const [sapMaterialCode, setSapMaterialCode] = useState('');
  const [brandName, setBrandName] = useState('');
  const [genericName, setGenericName] = useState('');
  const [strengthDosage, setStrengthDosage] = useState('');
  const [therapeuticClass, setTherapeuticClass] = useState('');
  const [productActive, setProductActive] = useState(true);
  const [productFormError, setProductFormError] = useState<string | null>(null);
  const [submittingProduct, setSubmittingProduct] = useState(false);

  // Gift modal state
  const [giftModalOpen, setGiftModalOpen] = useState(false);
  const [editingGift, setEditingGift] = useState<PromotionalGift | null>(null);
  const [giftCode, setGiftCode] = useState('');
  const [giftName, setGiftName] = useState('');
  const [giftCategory, setGiftCategory] = useState('');
  const [giftUnit, setGiftUnit] = useState('PCS');
  const [giftActive, setGiftActive] = useState(true);
  const [giftFormError, setGiftFormError] = useState<string | null>(null);
  const [submittingGift, setSubmittingGift] = useState(false);

  // MPO Stock Allocation state
  const [selectedMpoId, setSelectedMpoId] = useState<number | null>(null);
  const [mpoDropdownOpen, setMpoDropdownOpen] = useState(false);
  const [mpoSearch, setMpoSearch] = useState('');
  const mpoDropdownRef = useRef<HTMLDivElement | null>(null);

  const [mpoStocks, setMpoStocks] = useState<MpoStockSnapshot | null>(null);
  const [stocksLoading, setStocksLoading] = useState(false);
  const [stocksError, setStocksError] = useState<string | null>(null);

  const [allocateModalOpen, setAllocateModalOpen] = useState(false);
  const [allocateType, setAllocateType] = useState<'SAMPLE' | 'GIFT'>('SAMPLE');
  const [allocateItemId, setAllocateItemId] = useState('');
  const [allocateQty, setAllocateQty] = useState('');
  const [allocateError, setAllocateError] = useState<string | null>(null);
  const [submittingAllocate, setSubmittingAllocate] = useState(false);

  const showToast = useCallback((type: 'success' | 'error', message: string) => {
    setToast({ id: Date.now(), type, message });
  }, []);

  const fetchCatalogAndMpos = useCallback(
    async (isManualRefresh = false) => {
      if (!isAdmin) return;
      if (isManualRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);

      try {
        const [productList, giftList, mpoList] = await Promise.all([
          inventoryApi.listProducts(),
          inventoryApi.listGifts(),
          usersApi.list({ role: 'MPO' }),
        ]);
        setProducts(productList);
        setGifts(giftList);
        setMpos(mpoList);
      } catch (err) {
        const msg =
          err instanceof ApiError || err instanceof Error
            ? err.message
            : 'Failed to load inventory data.';
        setError(msg);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [isAdmin],
  );

  const fetchMpoStockSnapshot = useCallback(
    async (mpoId: number) => {
      if (!isAdmin) return;
      setStocksLoading(true);
      setStocksError(null);
      try {
        const snapshot = await inventoryApi.getMpoStocks(mpoId);
        setMpoStocks(snapshot);
      } catch (err) {
        const msg =
          err instanceof ApiError || err instanceof Error
            ? err.message
            : 'Failed to load MPO stock balances.';
        setStocksError(msg);
      } finally {
        setStocksLoading(false);
      }
    },
    [isAdmin],
  );

  // Only ADMIN role can load inventory and stock endpoints
  useEffect(() => {
    if (authLoading || !isAuthenticated || !isAdmin) return;
    void fetchCatalogAndMpos(false);
  }, [authLoading, isAuthenticated, isAdmin, fetchCatalogAndMpos]);

  useEffect(() => {
    if (!selectedMpoId) {
      setMpoStocks(null);
      return;
    }
    void fetchMpoStockSnapshot(selectedMpoId);
  }, [selectedMpoId, fetchMpoStockSnapshot]);

  // Close MPO dropdown on outside click or Escape
  useEffect(() => {
    if (!mpoDropdownOpen) return;
    const handleOutside = (event: MouseEvent) => {
      if (
        mpoDropdownRef.current &&
        !mpoDropdownRef.current.contains(event.target as Node)
      ) {
        setMpoDropdownOpen(false);
      }
    };
    const handleEsc = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMpoDropdownOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [mpoDropdownOpen]);

  const filteredProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    if (!q) return products;
    return products.filter((p) =>
      [
        p.sap_material_code,
        p.brand_name,
        p.generic_name,
        p.strength_dosage,
        p.therapeutic_class,
      ]
        .filter(Boolean)
        .some((val) => String(val).toLowerCase().includes(q)),
    );
  }, [products, productSearch]);

  const filteredGifts = useMemo(() => {
    const q = giftSearch.trim().toLowerCase();
    if (!q) return gifts;
    return gifts.filter((g) =>
      [g.gift_code, g.gift_name, g.category, g.unit]
        .filter(Boolean)
        .some((val) => String(val).toLowerCase().includes(q)),
    );
  }, [gifts, giftSearch]);

  const filteredMpos = useMemo(() => {
    const q = mpoSearch.trim().toLowerCase();
    if (!q) return mpos;
    return mpos.filter((m) =>
      [m.full_name, m.sap_employee_code, m.territory_name]
        .filter(Boolean)
        .some((val) => String(val).toLowerCase().includes(q)),
    );
  }, [mpos, mpoSearch]);

  const selectedMpo = useMemo(
    () => mpos.find((m) => m.mpo_id === selectedMpoId) ?? null,
    [mpos, selectedMpoId],
  );

  // Product modal handlers
  const openCreateProduct = () => {
    setEditingProduct(null);
    setSapMaterialCode('');
    setBrandName('');
    setGenericName('');
    setStrengthDosage('');
    setTherapeuticClass('');
    setProductActive(true);
    setProductFormError(null);
    setProductModalOpen(true);
  };

  const openEditProduct = (product: SampleProduct) => {
    setEditingProduct(product);
    setSapMaterialCode(product.sap_material_code);
    setBrandName(product.brand_name);
    setGenericName(product.generic_name);
    setStrengthDosage(product.strength_dosage);
    setTherapeuticClass(product.therapeutic_class);
    setProductActive(product.is_active);
    setProductFormError(null);
    setProductModalOpen(true);
  };

  const handleSaveProduct = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setProductFormError(null);

    if (
      !sapMaterialCode.trim() ||
      !brandName.trim() ||
      !genericName.trim() ||
      !strengthDosage.trim() ||
      !therapeuticClass.trim()
    ) {
      setProductFormError('All medicine fields are required.');
      return;
    }

    const payload = {
      sap_material_code: sapMaterialCode.trim(),
      brand_name: brandName.trim(),
      generic_name: genericName.trim(),
      strength_dosage: strengthDosage.trim(),
      therapeutic_class: therapeuticClass.trim(),
      is_active: productActive,
    };

    setSubmittingProduct(true);
    try {
      if (editingProduct) {
        await inventoryApi.updateProduct(editingProduct.product_id, payload);
        showToast('success', `${payload.brand_name} updated.`);
      } else {
        await inventoryApi.createProduct(payload);
        showToast('success', `${payload.brand_name} added to catalog.`);
      }
      setProductModalOpen(false);
      await fetchCatalogAndMpos(true);
    } catch (err) {
      const msg =
        err instanceof ApiError || err instanceof Error
          ? err.message
          : 'Failed to save medicine.';
      setProductFormError(msg);
      showToast('error', msg);
    } finally {
      setSubmittingProduct(false);
    }
  };

  // Gift modal handlers
  const openCreateGift = () => {
    setEditingGift(null);
    setGiftCode('');
    setGiftName('');
    setGiftCategory('');
    setGiftUnit('PCS');
    setGiftActive(true);
    setGiftFormError(null);
    setGiftModalOpen(true);
  };

  const openEditGift = (gift: PromotionalGift) => {
    setEditingGift(gift);
    setGiftCode(gift.gift_code);
    setGiftName(gift.gift_name);
    setGiftCategory(gift.category);
    setGiftUnit(gift.unit || 'PCS');
    setGiftActive(gift.is_active);
    setGiftFormError(null);
    setGiftModalOpen(true);
  };

  const handleSaveGift = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setGiftFormError(null);

    if (
      !giftCode.trim() ||
      !giftName.trim() ||
      !giftCategory.trim() ||
      !giftUnit.trim()
    ) {
      setGiftFormError('All promotional item fields are required.');
      return;
    }

    const payload = {
      gift_code: giftCode.trim(),
      gift_name: giftName.trim(),
      category: giftCategory.trim(),
      unit: giftUnit.trim().toUpperCase(),
      is_active: giftActive,
    };

    setSubmittingGift(true);
    try {
      if (editingGift) {
        await inventoryApi.updateGift(editingGift.gift_id, payload);
        showToast('success', `${payload.gift_name} updated.`);
      } else {
        await inventoryApi.createGift(payload);
        showToast('success', `${payload.gift_name} added.`);
      }
      setGiftModalOpen(false);
      await fetchCatalogAndMpos(true);
    } catch (err) {
      const msg =
        err instanceof ApiError || err instanceof Error
          ? err.message
          : 'Failed to save promotional item.';
      setGiftFormError(msg);
      showToast('error', msg);
    } finally {
      setSubmittingGift(false);
    }
  };

  // Stock allocation modal handlers
  const openAllocateModal = () => {
    if (!selectedMpoId) return;
    setAllocateType('SAMPLE');
    setAllocateItemId('');
    setAllocateQty('');
    setAllocateError(null);
    setAllocateModalOpen(true);
  };

  const handleAllocateSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedMpoId) return;
    setAllocateError(null);

    const parsedQty = Number(allocateQty);
    if (!allocateItemId) {
      setAllocateError('Please select an item to allocate.');
      return;
    }
    if (!Number.isFinite(parsedQty) || parsedQty <= 0) {
      setAllocateError('Quantity must be greater than 0.');
      return;
    }

    setSubmittingAllocate(true);
    try {
      await inventoryApi.allocateStock({
        mpo_id: selectedMpoId,
        item_type: allocateType,
        item_id: Number(allocateItemId),
        quantity: Math.floor(parsedQty),
      });
      showToast(
        'success',
        `Allocated ${Math.floor(parsedQty)} units to ${
          selectedMpo?.full_name || 'MPO'
        }.`,
      );
      setAllocateModalOpen(false);
      await fetchMpoStockSnapshot(selectedMpoId);
    } catch (err) {
      const msg =
        err instanceof ApiError || err instanceof Error
          ? err.message
          : 'Failed to allocate stock.';
      setAllocateError(msg);
      showToast('error', msg);
    } finally {
      setSubmittingAllocate(false);
    }
  };

  const handleRefresh = () => {
    void fetchCatalogAndMpos(true);
    if (selectedMpoId) {
      void fetchMpoStockSnapshot(selectedMpoId);
    }
  };

  return (
    <DashboardShell
      title="Products & Stock"
      subtitle="Manage Physician Samples, Promotional Gifts, and MPO stock allocations"
      onRefresh={handleRefresh}
      isRefreshing={refreshing || loading || stocksLoading}
      adminOnly
    >
      <div className="space-y-5">
        {/* 3-Tab Navigation */}
        <div className="flex flex-wrap gap-2 rounded-xl border border-slate-200 bg-white p-2 shadow-sm">
          <button
            type="button"
            onClick={() => setActiveTab('PRODUCTS')}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
              activeTab === 'PRODUCTS'
                ? 'bg-blue-600 text-white'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <Pill className="h-4 w-4" />
            <span>Physician Sample</span>
            <span
              className={`rounded px-1.5 py-0.5 text-[11px] tabular-nums ${
                activeTab === 'PRODUCTS'
                  ? 'bg-blue-700 text-white'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              {products.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('GIFTS')}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
              activeTab === 'GIFTS'
                ? 'bg-blue-600 text-white'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <Gift className="h-4 w-4" />
            <span>Promotional Gift</span>
            <span
              className={`rounded px-1.5 py-0.5 text-[11px] tabular-nums ${
                activeTab === 'GIFTS'
                  ? 'bg-blue-700 text-white'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              {gifts.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('STOCKS')}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
              activeTab === 'STOCKS'
                ? 'bg-blue-600 text-white'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <Boxes className="h-4 w-4" />
            <span>MPO Stock Allocation</span>
          </button>
        </div>

        {loading && products.length === 0 && gifts.length === 0 ? (
          <div className="h-80 animate-pulse rounded-xl border border-slate-200 bg-white shadow-sm" />
        ) : error && products.length === 0 && gifts.length === 0 ? (
          <div className="rounded-xl border border-red-200 bg-white p-6 shadow-sm">
            <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
              <div className="flex items-start gap-3">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">
                    Unable to load inventory catalog
                  </h2>
                  <p className="mt-1 text-sm text-slate-600">{error}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void fetchCatalogAndMpos(false)}
                className="inline-flex h-9 shrink-0 items-center rounded-lg bg-blue-600 px-4 text-sm font-medium text-white hover:bg-blue-700"
              >
                Retry
              </button>
            </div>
          </div>
        ) : activeTab === 'PRODUCTS' ? (
          /* TAB 1: SAMPLE MEDICINES */
          <div className="space-y-4">
            <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
              <div className="relative w-full sm:max-w-md">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={productSearch}
                  onChange={(e) => setProductSearch(e.target.value)}
                  placeholder="Search Physician Sample by SAP code, brand, generic, or class..."
                  className="h-10 w-full rounded-lg border border-slate-300 bg-white pl-10 pr-8 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                />
                {productSearch && (
                  <button
                    type="button"
                    onClick={() => setProductSearch('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                    aria-label="Clear search"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={openCreateProduct}
                className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg bg-blue-600 px-4 text-xs font-semibold text-white hover:bg-blue-700"
              >
                <Plus className="h-4 w-4" />
                <span>Add Physician Sample</span>
              </button>
            </div>

            <section className="rounded-xl border border-slate-200 bg-white shadow-sm">
              {filteredProducts.length === 0 ? (
                <div className="px-6 py-12 text-center text-sm text-slate-500">
                  No sample medicines match your search.
                </div>
              ) : (
                <>
                  <div className="hidden overflow-x-auto md:block">
                    <table className="w-full border-collapse text-left text-sm">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                          <th className="px-5 py-3">SAP Code</th>
                          <th className="px-4 py-3">Brand Name</th>
                          <th className="px-4 py-3">Generic &amp; Strength</th>
                          <th className="px-4 py-3">Therapeutic Class</th>
                          <th className="px-4 py-3">Status</th>
                          <th className="px-5 py-3 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {filteredProducts.map((product) => (
                          <tr
                            key={product.product_id}
                            className="transition-colors hover:bg-slate-50/80"
                          >
                            <td className="px-5 py-3.5 font-mono text-xs font-medium text-slate-700">
                              {product.sap_material_code}
                            </td>
                            <td className="px-4 py-3.5 font-medium text-slate-900">
                              {product.brand_name}
                            </td>
                            <td className="px-4 py-3.5 text-xs text-slate-600">
                              {product.generic_name} · {product.strength_dosage}
                            </td>
                            <td className="px-4 py-3.5 text-xs text-slate-600">
                              {product.therapeutic_class}
                            </td>
                            <td className="px-4 py-3.5">
                              <span
                                className={`inline-flex rounded border px-2 py-0.5 text-[11px] font-semibold ${
                                  product.is_active
                                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                    : 'border-red-200 bg-red-50 text-red-700'
                                }`}
                              >
                                {product.is_active ? 'Active' : 'Inactive'}
                              </span>
                            </td>
                            <td className="px-5 py-3.5 text-right">
                              <button
                                type="button"
                                onClick={() => openEditProduct(product)}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
                              >
                                <Edit3 className="h-3.5 w-3.5 text-blue-600" />
                                <span>Edit</span>
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="divide-y divide-slate-200 md:hidden">
                    {filteredProducts.map((product) => (
                      <div key={product.product_id} className="space-y-2 p-4">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className="text-sm font-semibold text-slate-900">
                              {product.brand_name}
                            </p>
                            <p className="mt-0.5 font-mono text-[11px] text-slate-500">
                              {product.sap_material_code}
                            </p>
                          </div>
                          <span
                            className={`rounded border px-2 py-0.5 text-[10px] font-semibold ${
                              product.is_active
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                : 'border-red-200 bg-red-50 text-red-700'
                            }`}
                          >
                            {product.is_active ? 'Active' : 'Inactive'}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600">
                          {product.generic_name} · {product.strength_dosage}
                        </p>
                        <div className="flex items-center justify-between pt-1">
                          <span className="text-[11px] text-slate-500">
                            {product.therapeutic_class}
                          </span>
                          <button
                            type="button"
                            onClick={() => openEditProduct(product)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700"
                          >
                            <Edit3 className="h-3 w-3 text-blue-600" />
                            <span>Edit</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </section>
          </div>
        ) : activeTab === 'GIFTS' ? (
          /* TAB 2: PROMOTIONAL GIFT ITEMS */
          <div className="space-y-4">
            <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
              <div className="relative w-full sm:max-w-md">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={giftSearch}
                  onChange={(e) => setGiftSearch(e.target.value)}
                  placeholder="Search gift by code, name, or category..."
                  className="h-10 w-full rounded-lg border border-slate-300 bg-white pl-10 pr-8 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                />
                {giftSearch && (
                  <button
                    type="button"
                    onClick={() => setGiftSearch('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                    aria-label="Clear search"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={openCreateGift}
                className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg bg-blue-600 px-4 text-xs font-semibold text-white hover:bg-blue-700"
              >
                <Plus className="h-4 w-4" />
                <span>Add Promotional Gift</span>
              </button>
            </div>

            <section className="rounded-xl border border-slate-200 bg-white shadow-sm">
              {filteredGifts.length === 0 ? (
                <div className="px-6 py-12 text-center text-sm text-slate-500">
                  No promotional items match your search.
                </div>
              ) : (
                <>
                  <div className="hidden overflow-x-auto md:block">
                    <table className="w-full border-collapse text-left text-sm">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                          <th className="px-5 py-3">Gift Code</th>
                          <th className="px-4 py-3">Gift Name</th>
                          <th className="px-4 py-3">Category</th>
                          <th className="px-4 py-3">Unit</th>
                          <th className="px-4 py-3">Status</th>
                          <th className="px-5 py-3 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {filteredGifts.map((gift) => (
                          <tr
                            key={gift.gift_id}
                            className="transition-colors hover:bg-slate-50/80"
                          >
                            <td className="px-5 py-3.5 font-mono text-xs font-medium text-slate-700">
                              {gift.gift_code}
                            </td>
                            <td className="px-4 py-3.5 font-medium text-slate-900">
                              {gift.gift_name}
                            </td>
                            <td className="px-4 py-3.5 text-xs text-slate-600">
                              {gift.category}
                            </td>
                            <td className="px-4 py-3.5 text-xs text-slate-600">
                              {gift.unit}
                            </td>
                            <td className="px-4 py-3.5">
                              <span
                                className={`inline-flex rounded border px-2 py-0.5 text-[11px] font-semibold ${
                                  gift.is_active
                                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                    : 'border-red-200 bg-red-50 text-red-700'
                                }`}
                              >
                                {gift.is_active ? 'Active' : 'Inactive'}
                              </span>
                            </td>
                            <td className="px-5 py-3.5 text-right">
                              <button
                                type="button"
                                onClick={() => openEditGift(gift)}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
                              >
                                <Edit3 className="h-3.5 w-3.5 text-blue-600" />
                                <span>Edit</span>
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="divide-y divide-slate-200 md:hidden">
                    {filteredGifts.map((gift) => (
                      <div key={gift.gift_id} className="space-y-2 p-4">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className="text-sm font-semibold text-slate-900">
                              {gift.gift_name}
                            </p>
                            <p className="mt-0.5 font-mono text-[11px] text-slate-500">
                              {gift.gift_code}
                            </p>
                          </div>
                          <span
                            className={`rounded border px-2 py-0.5 text-[10px] font-semibold ${
                              gift.is_active
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                : 'border-red-200 bg-red-50 text-red-700'
                            }`}
                          >
                            {gift.is_active ? 'Active' : 'Inactive'}
                          </span>
                        </div>
                        <div className="flex items-center justify-between pt-1">
                          <span className="text-xs text-slate-600">
                            {gift.category} · {gift.unit}
                          </span>
                          <button
                            type="button"
                            onClick={() => openEditGift(gift)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700"
                          >
                            <Edit3 className="h-3 w-3 text-blue-600" />
                            <span>Edit</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </section>
          </div>
        ) : (
          /* TAB 3: MPO STOCK ALLOCATION */
          <div className="space-y-5">
            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
                {/* Searchable MPO Selector */}
                <div className="w-full md:max-w-md" ref={mpoDropdownRef}>
                  <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-600">
                    Select Field MPO
                  </label>
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setMpoDropdownOpen((open) => !open)}
                      className="flex h-11 w-full items-center justify-between gap-2 rounded-lg border border-slate-300 bg-white px-3.5 text-left text-sm hover:border-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <Users className="h-4 w-4 shrink-0 text-slate-400" />
                        {selectedMpo ? (
                          <span className="truncate font-medium text-slate-900">
                            {selectedMpo.full_name}{' '}
                            <span className="font-normal text-slate-500">
                              ({selectedMpo.sap_employee_code})
                            </span>
                          </span>
                        ) : (
                          <span className="truncate text-slate-400">
                            Search and choose an MPO...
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
                              placeholder="Search MPO by name, code, or territory..."
                              className="h-9 w-full rounded-lg border border-slate-300 bg-white pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                            />
                          </div>
                        </div>
                        <ul className="max-h-60 divide-y divide-slate-100 overflow-y-auto">
                          {filteredMpos.length === 0 ? (
                            <li className="px-4 py-4 text-center text-xs text-slate-500">
                              No MPOs found.
                            </li>
                          ) : (
                            filteredMpos.map((mpo) => (
                              <li key={mpo.mpo_id}>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedMpoId(mpo.mpo_id);
                                    setMpoDropdownOpen(false);
                                  }}
                                  className={`flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left text-sm ${
                                    mpo.mpo_id === selectedMpoId
                                      ? 'bg-blue-50 text-blue-700'
                                      : 'text-slate-700 hover:bg-slate-50'
                                  }`}
                                >
                                  <div className="min-w-0">
                                    <p className="truncate font-medium">
                                      {mpo.full_name}
                                    </p>
                                    <p className="truncate text-xs text-slate-500">
                                      {mpo.sap_employee_code}
                                      {mpo.territory_name
                                        ? ` · ${mpo.territory_name}`
                                        : ''}
                                    </p>
                                  </div>
                                  {mpo.mpo_id === selectedMpoId && (
                                    <Check className="h-4 w-4 shrink-0 text-blue-600" />
                                  )}
                                </button>
                              </li>
                            ))
                          )}
                        </ul>
                      </div>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={!selectedMpoId}
                  onClick={openAllocateModal}
                  className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 text-xs font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Plus className="h-4 w-4" />
                  <span>Allocate Stock</span>
                </button>
              </div>
            </section>

            {!selectedMpoId ? (
              <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white px-6 py-14 text-center shadow-sm">
                <Package className="h-9 w-9 text-slate-400" />
                <p className="mt-3 text-sm font-medium text-slate-800">
                  Select an MPO to inspect stock balances
                </p>
                <p className="mt-1 max-w-md text-xs text-slate-500">
                  View allocated sample medicine quantities, promotional gift inventory, and dispatch additional stock.
                </p>
              </div>
            ) : stocksLoading ? (
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-2 animate-pulse">
                <div className="h-64 rounded-xl border border-slate-200 bg-white shadow-sm" />
                <div className="h-64 rounded-xl border border-slate-200 bg-white shadow-sm" />
              </div>
            ) : stocksError ? (
              <div className="rounded-xl border border-red-200 bg-white p-6 shadow-sm">
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <AlertTriangle className="mt-0.5 h-5 w-5 text-red-600" />
                    <div>
                      <p className="text-sm font-semibold text-slate-900">
                        Could not load MPO stock balances
                      </p>
                      <p className="mt-1 text-xs text-slate-600">{stocksError}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void fetchMpoStockSnapshot(selectedMpoId)}
                    className="h-9 rounded-lg bg-blue-600 px-4 text-xs font-semibold text-white hover:bg-blue-700"
                  >
                    Retry
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
                {/* Sample Stocks Table */}
                <section className="rounded-xl border border-slate-200 bg-white shadow-sm">
                  <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
                    <div className="flex items-center gap-2">
                      <Pill className="h-4 w-4 text-blue-600" />
                      <h3 className="text-sm font-semibold text-slate-900">
                        Physician Sample Stocks
                      </h3>
                    </div>
                    <span className="text-xs text-slate-500 tabular-nums">
                      {mpoStocks?.sample_stocks.length ?? 0} items
                    </span>
                  </div>

                  {(mpoStocks?.sample_stocks.length ?? 0) === 0 ? (
                    <p className="px-5 py-10 text-center text-xs text-slate-500">
                      No sample medicines allocated to this MPO yet.
                    </p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full border-collapse text-left text-sm">
                        <thead>
                          <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                            <th className="px-5 py-2.5">Medicine</th>
                            <th className="px-4 py-2.5 text-right">Allocated</th>
                            <th className="px-5 py-2.5 text-right">Available</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200">
                          {mpoStocks?.sample_stocks.map((item) => (
                            <tr key={item.product_id} className="hover:bg-slate-50/80">
                              <td className="px-5 py-3">
                                <p className="font-medium text-slate-900">
                                  {item.brand_name}
                                </p>
                                <p className="text-xs text-slate-500">
                                  {[item.sap_material_code, item.strength_dosage]
                                    .filter(Boolean)
                                    .join(' · ')}
                                </p>
                              </td>
                              <td className="px-4 py-3 text-right text-slate-600 tabular-nums">
                                {item.allocated_qty.toLocaleString()}
                              </td>
                              <td className="px-5 py-3 text-right font-semibold text-emerald-700 tabular-nums">
                                {item.available_qty.toLocaleString()}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>

                {/* Promotional Gift Stocks Table */}
                <section className="rounded-xl border border-slate-200 bg-white shadow-sm">
                  <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
                    <div className="flex items-center gap-2">
                      <Gift className="h-4 w-4 text-amber-600" />
                      <h3 className="text-sm font-semibold text-slate-900">
                        Promotional Gift Stocks
                      </h3>
                    </div>
                    <span className="text-xs text-slate-500 tabular-nums">
                      {mpoStocks?.gift_stocks.length ?? 0} items
                    </span>
                  </div>

                  {(mpoStocks?.gift_stocks.length ?? 0) === 0 ? (
                    <p className="px-5 py-10 text-center text-xs text-slate-500">
                      No promotional gifts allocated to this MPO yet.
                    </p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full border-collapse text-left text-sm">
                        <thead>
                          <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                            <th className="px-5 py-2.5">Promotional Item</th>
                            <th className="px-4 py-2.5 text-right">Available</th>
                            <th className="px-5 py-2.5 text-right">Updated</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200">
                          {mpoStocks?.gift_stocks.map((item) => (
                            <tr key={item.gift_id} className="hover:bg-slate-50/80">
                              <td className="px-5 py-3">
                                <p className="font-medium text-slate-900">
                                  {item.gift_name}
                                </p>
                                <p className="text-xs text-slate-500">
                                  {[item.gift_code, item.unit]
                                    .filter(Boolean)
                                    .join(' · ')}
                                </p>
                              </td>
                              <td className="px-4 py-3 text-right font-semibold text-emerald-700 tabular-nums">
                                {item.available_qty.toLocaleString()}
                              </td>
                              <td className="px-5 py-3 text-right text-xs text-slate-500">
                                {formatDateShort(item.updated_at)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Add / Edit Medicine Modal */}
      {productModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => {
            if (!submittingProduct) setProductModalOpen(false);
          }}
        >
          <div
            className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between border-b border-slate-200 pb-4">
              <h3 className="text-base font-semibold text-slate-900">
                {editingProduct ? 'Edit Sample Medicine' : 'Add Sample Medicine'}
              </h3>
              <button
                type="button"
                disabled={submittingProduct}
                onClick={() => setProductModalOpen(false)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveProduct} className="mt-4 space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-600">
                    SAP Material Code *
                  </label>
                  <input
                    type="text"
                    value={sapMaterialCode}
                    onChange={(e) => setSapMaterialCode(e.target.value)}
                    disabled={submittingProduct}
                    placeholder="e.g., MAT-10025"
                    className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                    required
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-600">
                    Brand Name *
                  </label>
                  <input
                    type="text"
                    value={brandName}
                    onChange={(e) => setBrandName(e.target.value)}
                    disabled={submittingProduct}
                    placeholder="e.g., Napa Extend"
                    className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-600">
                    Generic Name *
                  </label>
                  <input
                    type="text"
                    value={genericName}
                    onChange={(e) => setGenericName(e.target.value)}
                    disabled={submittingProduct}
                    placeholder="e.g., Paracetamol"
                    className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                    required
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-600">
                    Strength / Dosage *
                  </label>
                  <input
                    type="text"
                    value={strengthDosage}
                    onChange={(e) => setStrengthDosage(e.target.value)}
                    disabled={submittingProduct}
                    placeholder="e.g., 665 mg Tablet"
                    className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-600">
                  Therapeutic Class *
                </label>
                <input
                  type="text"
                  value={therapeuticClass}
                  onChange={(e) => setTherapeuticClass(e.target.value)}
                  disabled={submittingProduct}
                  placeholder="e.g., Analgesic & Antipyretic"
                  className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                  required
                />
              </div>

              <label className="flex cursor-pointer items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm">
                <span className="font-medium text-slate-700">Active in Catalog</span>
                <input
                  type="checkbox"
                  checked={productActive}
                  onChange={(e) => setProductActive(e.target.checked)}
                  disabled={submittingProduct}
                  className="h-4 w-4 rounded border-slate-300 text-emerald-600"
                />
              </label>

              {productFormError && (
                <p className="text-xs text-red-600">{productFormError}</p>
              )}

              <div className="flex justify-end gap-2.5 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  disabled={submittingProduct}
                  onClick={() => setProductModalOpen(false)}
                  className="h-9 rounded-lg border border-slate-300 bg-white px-4 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingProduct}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-blue-600 px-4 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  {submittingProduct && (
                    <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" />
                  )}
                  <span>{editingProduct ? 'Save Medicine' : 'Add Medicine'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add / Edit Promotional Item Modal */}
      {giftModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => {
            if (!submittingGift) setGiftModalOpen(false);
          }}
        >
          <div
            className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between border-b border-slate-200 pb-4">
              <h3 className="text-base font-semibold text-slate-900">
                {editingGift ? 'Edit Promotional Item' : 'Add Promotional Item'}
              </h3>
              <button
                type="button"
                disabled={submittingGift}
                onClick={() => setGiftModalOpen(false)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveGift} className="mt-4 space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-600">
                    Gift Code *
                  </label>
                  <input
                    type="text"
                    value={giftCode}
                    onChange={(e) => setGiftCode(e.target.value)}
                    disabled={submittingGift}
                    placeholder="e.g., GIFT-201"
                    className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                    required
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-600">
                    Unit *
                  </label>
                  <select
                    value={giftUnit}
                    onChange={(e) => setGiftUnit(e.target.value)}
                    disabled={submittingGift}
                    className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                  >
                    {UNIT_OPTIONS.map((unit) => (
                      <option key={unit} value={unit}>
                        {unit}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-600">
                  Gift Name *
                </label>
                <input
                  type="text"
                  value={giftName}
                  onChange={(e) => setGiftName(e.target.value)}
                  disabled={submittingGift}
                  placeholder="e.g., Clinical Desk Pad & Pen Set"
                  className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                  required
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-600">
                  Category *
                </label>
                <input
                  type="text"
                  value={giftCategory}
                  onChange={(e) => setGiftCategory(e.target.value)}
                  disabled={submittingGift}
                  placeholder="e.g., Stationery, Medical Literature, Clinic Aid"
                  className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                  required
                />
              </div>

              <label className="flex cursor-pointer items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm">
                <span className="font-medium text-slate-700">Active Item</span>
                <input
                  type="checkbox"
                  checked={giftActive}
                  onChange={(e) => setGiftActive(e.target.checked)}
                  disabled={submittingGift}
                  className="h-4 w-4 rounded border-slate-300 text-emerald-600"
                />
              </label>

              {giftFormError && (
                <p className="text-xs text-red-600">{giftFormError}</p>
              )}

              <div className="flex justify-end gap-2.5 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  disabled={submittingGift}
                  onClick={() => setGiftModalOpen(false)}
                  className="h-9 rounded-lg border border-slate-300 bg-white px-4 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingGift}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-blue-600 px-4 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  {submittingGift && (
                    <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" />
                  )}
                  <span>{editingGift ? 'Save Item' : 'Add Item'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Allocate Stock Modal */}
      {allocateModalOpen && selectedMpo && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => {
            if (!submittingAllocate) setAllocateModalOpen(false);
          }}
        >
          <div
            className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between border-b border-slate-200 pb-4">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  Allocate Stock to MPO
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  {selectedMpo.full_name} ({selectedMpo.sap_employee_code})
                </p>
              </div>
              <button
                type="button"
                disabled={submittingAllocate}
                onClick={() => setAllocateModalOpen(false)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleAllocateSubmit} className="mt-4 space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-600">
                  Item Type
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setAllocateType('SAMPLE');
                      setAllocateItemId('');
                    }}
                    className={`flex h-10 items-center justify-center gap-2 rounded-lg border text-xs font-semibold transition-colors ${
                      allocateType === 'SAMPLE'
                        ? 'border-blue-300 bg-blue-50 text-blue-700'
                        : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <Pill className="h-3.5 w-3.5 text-blue-600" />
                    <span>Physician Sample</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setAllocateType('GIFT');
                      setAllocateItemId('');
                    }}
                    className={`flex h-10 items-center justify-center gap-2 rounded-lg border text-xs font-semibold transition-colors ${
                      allocateType === 'GIFT'
                        ? 'border-amber-300 bg-amber-50 text-amber-800'
                        : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <Gift className="h-3.5 w-3.5 text-amber-600" />
                    <span>Promotional Gift</span>
                  </button>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-600">
                  {allocateType === 'SAMPLE'
                    ? 'Select Physician Sample *'
                    : 'Select Promotional Gift *'}
                </label>
                <select
                  value={allocateItemId}
                  onChange={(e) => setAllocateItemId(e.target.value)}
                  disabled={submittingAllocate}
                  className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                  required
                >
                  <option value="">Choose an item...</option>
                  {allocateType === 'SAMPLE'
                    ? products
                        .filter((p) => p.is_active)
                        .map((p) => (
                          <option key={p.product_id} value={String(p.product_id)}>
                            {p.brand_name} ({p.strength_dosage}) · {p.sap_material_code}
                          </option>
                        ))
                    : gifts
                        .filter((g) => g.is_active)
                        .map((g) => (
                          <option key={g.gift_id} value={String(g.gift_id)}>
                            {g.gift_name} ({g.unit}) · {g.gift_code}
                          </option>
                        ))}
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-600">
                  Quantity *
                </label>
                <input
                  type="number"
                  min={1}
                  step={1}
                  value={allocateQty}
                  onChange={(e) => setAllocateQty(e.target.value)}
                  disabled={submittingAllocate}
                  placeholder="Enter quantity (> 0)"
                  className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                  required
                />
              </div>

              {allocateError && (
                <p className="text-xs text-red-600">{allocateError}</p>
              )}

              <div className="flex justify-end gap-2.5 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  disabled={submittingAllocate}
                  onClick={() => setAllocateModalOpen(false)}
                  className="h-9 rounded-lg border border-slate-300 bg-white px-4 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingAllocate}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-blue-600 px-4 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  {submittingAllocate && (
                    <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" />
                  )}
                  <span>Confirm Allocation</span>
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

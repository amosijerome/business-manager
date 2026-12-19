import { useCallback, useEffect, useMemo, useState } from 'react';
import { isAxiosError } from 'axios';
import { AlertTriangle, ChevronLeft, ChevronRight, ClipboardCheck, History, Package, Search, X } from 'lucide-react';
import { inventoryService, type InventoryBranch, type InventoryItem, type InventoryMovement } from '../services/inventory.service';
import { productService } from '../services/product.service';
import { useAuthStore } from '../store/authStore';
import api from '../services/api';

const PAGE_SIZE = 25;

type StockFilter = 'all' | 'in' | 'low' | 'out';
type AdjustmentType = 'ADD' | 'SUBTRACT' | 'SET';

const errorMessage = (error: unknown) =>
  isAxiosError(error)
    ? error.response?.data?.message || 'The request could not be completed.'
    : error instanceof Error ? error.message : 'The request could not be completed.';

const formatDate = (value: string) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString();
};

const formatNumber = (value: number) => new Intl.NumberFormat('en-TZ').format(value);

function getStockStatus(item: InventoryItem) {
  if (item.quantity === 0) return { label: 'Out of stock', className: 'bg-red-100 text-red-700' };
  if (item.isLowStock) return { label: 'Low stock', className: 'bg-amber-100 text-amber-800' };
  return { label: 'In stock', className: 'bg-green-100 text-green-700' };
}

export function Inventory() {
  const user = useAuthStore(state => state.user);
  const canAdjust = Boolean(user?.permissions?.includes('inventory.adjust'));
  const [branches, setBranches] = useState<InventoryBranch[]>([]);
  const [branchId, setBranchId] = useState<number | ''>(user?.branchId ?? '');
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [movements, setMovements] = useState<InventoryMovement[]>([]);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<StockFilter>('all');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loadingBranches, setLoadingBranches] = useState(true);
  const [branchRetry, setBranchRetry] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [reservedMap, setReservedMap] = useState<Record<number, number>>({});
  const [adjustItem, setAdjustItem] = useState<InventoryItem | null>(null);
  const [adjustmentType, setAdjustmentType] = useState<AdjustmentType>('ADD');
  const [quantity, setQuantity] = useState('');
  const [reason, setReason] = useState('');
  const [adjustmentError, setAdjustmentError] = useState('');
  const [saving, setSaving] = useState(false);
  const [stockTakeOpen, setStockTakeOpen] = useState(false);
  const [countedQuantities, setCountedQuantities] = useState<Record<number, string>>({});
  const [stockTakeNotes, setStockTakeNotes] = useState('');
  const [stockTakeError, setStockTakeError] = useState('');
  const [stockTakeSaving, setStockTakeSaving] = useState(false);

  useEffect(() => {
    if (!user?.businessId) {
      setLoadingBranches(false);
      setError('Your account is not associated with a business.');
      return;
    }

    let active = true;
    setLoadingBranches(true);
    inventoryService.getBranches(user.businessId)
      .then(result => {
        if (!active) return;
        const available = result.filter(branch => branch.status === 'active');
        setBranches(available);
        const assignedBranch = user.branchId && available.some(branch => branch.id === user.branchId)
          ? user.branchId
          : '';
        setBranchId(current => assignedBranch ||
          (available.some(branch => branch.id === current) ? current : available[0]?.id || ''));
      })
      .catch(branchError => {
        if (active) setError(errorMessage(branchError));
      })
      .finally(() => {
        if (active) setLoadingBranches(false);
      });

    return () => { active = false; };
  }, [user?.businessId, user?.branchId, branchRetry]);

  const loadInventory = useCallback(async () => {
    if (!user?.businessId || !branchId) {
      setItems([]);
      setMovements([]);
      setTotal(0);
      setTotalPages(1);
      return;
    }

    setLoading(true);
    setError('');
    try {
      const [inventoryResult, movementResult] = await Promise.all([
        inventoryService.getAll({
          page,
          limit: PAGE_SIZE,
          search: search.trim() || undefined,
          branchId: Number(branchId),
        }),
        inventoryService.getMovements({ page: 1, limit: 10, branchId: Number(branchId) }),
      ]);
      setItems(inventoryResult.data);
      setTotal(inventoryResult.pagination.total);
      setTotalPages(Math.max(inventoryResult.pagination.totalPages, 1));
      setMovements(movementResult.data);

      // Load reserved quantities with graceful fallback
      const [reservedResult] = await Promise.allSettled([
        api.get(`/inventory/reserved?branchId=${branchId}`),
      ]);

      if (reservedResult.status === 'fulfilled') {
        const rows: { productId: number; reserved: number }[] = reservedResult.value.data?.data ?? [];
        const rmap: Record<number, number> = {};
        rows.forEach(r => { rmap[r.productId] = r.reserved; });
        setReservedMap(rmap);
      } else {
        setReservedMap({});
      }
    } catch (loadError) {
      setError(errorMessage(loadError));
    } finally {
      setLoading(false);
    }
  }, [user?.businessId, branchId, page, search]);

  useEffect(() => {
    void loadInventory();
  }, [loadInventory]);

  const visibleItems = useMemo(() => items.filter(item => {
    if (filter === 'out') return item.quantity === 0;
    if (filter === 'low') return item.isLowStock && item.quantity > 0;
    if (filter === 'in') return !item.isLowStock && item.quantity > 0;
    return true;
  }), [filter, items]);

  const alerts = items.filter(item => item.isLowStock);
  const nextQuantity = adjustItem
    ? adjustmentType === 'SET'
      ? Number(quantity || 0)
      : adjustItem.quantity + (adjustmentType === 'ADD' ? 1 : -1) * Number(quantity || 0)
    : 0;

  const openAdjustment = (item: InventoryItem) => {
    setAdjustItem(item);
    setAdjustmentType('ADD');
    setQuantity('');
    setReason('');
    setAdjustmentError('');
  };

  const saveAdjustment = async () => {
    if (!adjustItem || !user?.businessId || !branchId) return;
    const parsedQuantity = Number(quantity);
    if (!Number.isInteger(parsedQuantity) || parsedQuantity < 0 ||
      (adjustmentType !== 'SET' && parsedQuantity === 0)) {
      setAdjustmentError('Enter a whole number greater than zero for additions or removals; a stock count can be zero.');
      return;
    }
    if (nextQuantity < 0) {
      setAdjustmentError('The adjustment cannot reduce stock below zero.');
      return;
    }
    if (reason.trim().length < 3) {
      setAdjustmentError('Enter a reason with at least three characters.');
      return;
    }

    setSaving(true);
    setAdjustmentError('');
    try {
      await inventoryService.adjustStock({
        businessId: user.businessId,
        branchId: Number(branchId),
        productId: adjustItem.productId,
        adjustmentType,
        quantity: parsedQuantity,
        reason: reason.trim(),
      });
      setAdjustItem(null);
      setNotice('Stock adjustment recorded.');
      await loadInventory();
    } catch (saveError) {
      setAdjustmentError(errorMessage(saveError));
    } finally {
      setSaving(false);
    }
  };

  const changeBranch = (value: string) => {
    setBranchId(value ? Number(value) : '');
    setPage(1);
    setNotice('');
  };

  const changeSearch = (value: string) => {
    setSearch(value);
    setPage(1);
  };

  const openStockTake = () => {
    setCountedQuantities(Object.fromEntries(items.map(item => [item.productId, ''])));
    setStockTakeNotes('');
    setStockTakeError('');
    setStockTakeOpen(true);
  };

  const submitStockTake = async () => {
    if (!user?.businessId || !branchId) return;
    const missingCount = items.find(item => {
      const value = countedQuantities[item.productId];
      return value === undefined || value.trim() === '' || !Number.isInteger(Number(value)) || Number(value) < 0;
    });
    if (missingCount) {
      setStockTakeError(`Enter a whole-number physical count for ${missingCount.product.name}.`);
      return;
    }

    setStockTakeSaving(true);
    setStockTakeError('');
    try {
      const result = await inventoryService.submitStockTake({
        businessId: user.businessId,
        branchId: Number(branchId),
        items: items.map(item => ({
          productId: item.productId,
          countedQuantity: Number(countedQuantities[item.productId]),
        })),
        notes: stockTakeNotes.trim() || undefined,
      });
      setStockTakeOpen(false);
      const discrepancyLabel = result.discrepancies === 1 ? 'discrepancy' : 'discrepancies';
      setNotice(`Stock count recorded for ${result.totalItems} products; ${result.discrepancies} ${discrepancyLabel} adjusted.`);
      await loadInventory();
    } catch (submitError) {
      setStockTakeError(errorMessage(submitError));
    } finally {
      setStockTakeSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Inventory</h1>
          <p className="mt-1 text-sm text-gray-500">Branch stock balances, alerts, and traceable movements.</p>
        </div>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          {canAdjust && (
            <button type="button" onClick={openStockTake} disabled={loading || items.length === 0}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-indigo-200 bg-white px-3 py-2 text-sm font-semibold text-indigo-700 hover:bg-indigo-50 disabled:cursor-not-allowed disabled:opacity-50">
              <ClipboardCheck className="h-4 w-4" />
              Count current page
            </button>
          )}
          <label className="text-sm font-medium text-gray-700">
            Branch
            <select
              value={branchId}
              onChange={event => changeBranch(event.target.value)}
              disabled={Boolean(user?.branchId) || loadingBranches}
              className="mt-1 block min-w-56 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm disabled:bg-gray-100"
            >
              <option value="">Select a branch</option>
              {branches.map(branch => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
            </select>
          </label>
        </div>
      </header>

      {error && (
        <div role="alert" className="flex items-start justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => branches.length === 0 ? setBranchRetry(current => current + 1) : void loadInventory()}
            className="font-semibold underline"
          >
            Retry
          </button>
        </div>
      )}
      {notice && <p role="status" className="rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-800">{notice}</p>}

      {!loadingBranches && branches.length === 0 && !error && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          No active branch is available for this business. Create or activate a branch before managing stock.
        </div>
      )}

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[
          { label: 'Products on this page', value: items.length, color: 'text-gray-900' },
          { label: 'In stock', value: items.filter(item => item.quantity > 0 && !item.isLowStock).length, color: 'text-green-700' },
          { label: 'Low stock', value: items.filter(item => item.isLowStock && item.quantity > 0).length, color: 'text-amber-700' },
          { label: 'Out of stock', value: items.filter(item => item.quantity === 0).length, color: 'text-red-700' },
        ].map(stat => (
          <div key={stat.label} className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
            <p className="text-sm text-gray-500">{stat.label}</p>
            <p className={`mt-1 text-2xl font-bold ${stat.color}`}>{formatNumber(stat.value)}</p>
          </div>
        ))}
      </div>
      <p className="-mt-4 text-xs text-gray-400">Stock status counts reflect the current result page.</p>

      {alerts.length > 0 && (
        <section className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
          <div className="min-w-0">
            <h2 className="font-semibold text-amber-900">Stock alerts ({alerts.length} on this page)</h2>
            <div className="mt-2 flex flex-wrap gap-2">
              {alerts.map(item => (
                <span key={item.productId} className="rounded bg-white/70 px-2 py-1 text-xs text-amber-900">
                  {item.product.name}: {formatNumber(item.quantity)} / reorder at {formatNumber(item.product.reorderLevel)}
                </span>
              ))}
            </div>
          </div>
        </section>
      )}

      {alerts.length > 0 && (
        <section className="overflow-hidden rounded-xl border border-red-200 bg-white shadow-sm">
          <div className="flex items-center gap-2 border-b border-red-200 bg-red-50 px-4 py-3">
            <AlertTriangle className="h-4 w-4 text-red-600" />
            <h2 className="font-semibold text-red-800">Reorder suggestions</h2>
            <span className="ml-auto rounded-full bg-red-100 px-2 py-0.5 text-xs font-semibold text-red-700">{alerts.length} items</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] text-left text-sm">
              <thead className="bg-gray-50 text-xs font-semibold uppercase tracking-wide text-gray-500">
                <tr>
                  <th className="px-4 py-3">Product</th>
                  <th className="px-4 py-3">Current Stock</th>
                  <th className="px-4 py-3">Reorder Level</th>
                  <th className="px-4 py-3">Suggested Order Qty</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {alerts.map(item => {
                  const suggestedQty = 20;
                  return (
                    <tr key={item.productId} className="hover:bg-gray-50">
                      <td className="px-4 py-3">
                        <p className="font-medium text-gray-900">{item.product.name}</p>
                        <p className="text-xs text-gray-500">{item.product.sku || 'No SKU'}</p>
                      </td>
                      <td className="px-4 py-3 font-semibold text-red-600">{formatNumber(item.quantity)} {item.product.unit}</td>
                      <td className="px-4 py-3 text-gray-600">{formatNumber(item.product.reorderLevel)} {item.product.unit}</td>
                      <td className="px-4 py-3 font-semibold text-indigo-600">{formatNumber(suggestedQty)} {item.product.unit}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b border-gray-200 p-4 sm:flex-row">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <input
              type="search"
              value={search}
              onChange={event => changeSearch(event.target.value)}
              placeholder="Search product name, SKU, or barcode"
              className="w-full rounded-lg border border-gray-300 py-2 pl-9 pr-3 text-sm"
            />
          </div>
          <select value={filter} onChange={event => setFilter(event.target.value as StockFilter)}
            className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm">
            <option value="all">All stock statuses</option>
            <option value="in">In stock</option>
            <option value="low">Low stock</option>
            <option value="out">Out of stock</option>
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[850px] text-left text-sm">
            <thead className="bg-gray-50 text-xs font-semibold uppercase tracking-wide text-gray-500">
              <tr>
                <th className="px-4 py-3">Product</th>
                <th className="px-4 py-3">On hand</th>
                <th className="px-4 py-3">Reserved</th>
                <th className="px-4 py-3">Available</th>
                <th className="px-4 py-3">Reorder level</th>
                <th className="px-4 py-3">Stock cost value</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Last updated</th>
                {canAdjust && <th className="px-4 py-3">Action</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {loading ? (
                <tr><td colSpan={canAdjust ? 9 : 8} className="px-4 py-10 text-center text-gray-500">Loading inventory…</td></tr>
              ) : visibleItems.length === 0 ? (
                <tr><td colSpan={canAdjust ? 9 : 8} className="px-4 py-10 text-center text-gray-500">
                  {branchId ? 'No products match this search and stock filter.' : 'Select a branch to view its stock.'}
                </td></tr>
              ) : visibleItems.map(item => {
                const status = getStockStatus(item);
                const reserved = reservedMap[item.productId] || 0;
                const available = item.quantity - reserved;
                const isLowAvailable = available < 5;
                return (
                  <tr key={item.productId} className={`hover:bg-gray-50 ${isLowAvailable ? 'bg-yellow-50' : ''}`}>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        {productService.resolveImage(item.product.image)
                          ? <img src={productService.resolveImage(item.product.image)} alt="" className="h-9 w-9 rounded-md object-cover" />
                          : <Package className="h-5 w-5 text-gray-400" />}
                        <div>
                          <p className="font-medium text-gray-900">{item.product.name}</p>
                          <p className="text-xs text-gray-500">{item.product.sku || 'No SKU'} · {item.branch.name}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 font-semibold text-gray-900">
                      {formatNumber(item.quantity)} <span className="font-normal text-gray-500">{item.product.unit}</span>
                    </td>
                    <td className="px-4 py-3 text-gray-600">{formatNumber(reserved)} {item.product.unit}</td>
                    <td className={`px-4 py-3 font-semibold ${isLowAvailable ? 'text-red-700' : 'text-gray-900'}`}>
                      {formatNumber(available)} {item.product.unit}
                    </td>
                    <td className="px-4 py-3 text-gray-600">{formatNumber(item.product.reorderLevel)} {item.product.unit}</td>
                    <td className="px-4 py-3 text-gray-600">{formatNumber(item.stockValue)}</td>
                    <td className="px-4 py-3"><span className={`rounded-full px-2 py-1 text-xs font-medium ${status.className}`}>{status.label}</span></td>
                    <td className="px-4 py-3 text-xs text-gray-500">{formatDate(item.lastUpdated)}</td>
                    {canAdjust && (
                      <td className="px-4 py-3">
                        <button type="button" onClick={() => openAdjustment(item)}
                          className="rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100">
                          Adjust stock
                        </button>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="flex items-center justify-between border-t border-gray-200 px-4 py-3 text-sm text-gray-600">
          <span>{formatNumber(total)} products · Page {page} of {totalPages}</span>
          <div className="flex gap-2">
            <button type="button" onClick={() => setPage(current => Math.max(current - 1, 1))} disabled={page <= 1 || loading}
              className="rounded-md border border-gray-300 p-1.5 disabled:cursor-not-allowed disabled:opacity-40" aria-label="Previous page">
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button type="button" onClick={() => setPage(current => Math.min(current + 1, totalPages))} disabled={page >= totalPages || loading}
              className="rounded-md border border-gray-300 p-1.5 disabled:cursor-not-allowed disabled:opacity-40" aria-label="Next page">
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </section>

      <section className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
        <div className="flex items-center gap-2 border-b border-gray-200 px-4 py-3">
          <History className="h-4 w-4 text-gray-500" />
          <h2 className="font-semibold text-gray-900">Recent stock movements</h2>
          <span className="text-xs text-gray-500">Last 10 for this branch</span>
        </div>
        {movements.length === 0 ? (
          <p className="px-4 py-6 text-sm text-gray-500">No stock movements have been recorded for this branch.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] text-left text-sm">
              <thead className="bg-gray-50 text-xs font-semibold uppercase tracking-wide text-gray-500">
                <tr>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Product</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Change</th>
                  <th className="px-4 py-3">Balance</th>
                  <th className="px-4 py-3">Recorded by</th>
                  <th className="px-4 py-3">Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {movements.map(movement => (
                  <tr key={movement.id}>
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-gray-500">{formatDate(movement.createdAt)}</td>
                    <td className="px-4 py-3 font-medium text-gray-900">{movement.product.name}</td>
                    <td className="px-4 py-3 capitalize text-gray-600">{movement.movementType.replace('_', ' ')}</td>
                    <td className={`px-4 py-3 font-semibold ${movement.quantity < 0 ? 'text-red-700' : 'text-green-700'}`}>
                      {movement.quantity > 0 ? '+' : ''}{formatNumber(movement.quantity)} {movement.product.unit}
                    </td>
                    <td className="px-4 py-3 text-gray-600">{formatNumber(movement.previousStock)} → {formatNumber(movement.newStock)}</td>
                    <td className="px-4 py-3 text-gray-600">{movement.user?.fullName || 'System'}</td>
                    <td className="max-w-56 truncate px-4 py-3 text-gray-500" title={movement.notes || ''}>{movement.notes || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {adjustItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="presentation">
          <div role="dialog" aria-modal="true" aria-labelledby="stock-adjustment-title" className="w-full max-w-md rounded-2xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-gray-200 p-5">
              <div>
                <h2 id="stock-adjustment-title" className="text-lg font-bold text-gray-900">Adjust stock</h2>
                <p className="mt-1 text-sm text-gray-500">{adjustItem.product.name} · current {formatNumber(adjustItem.quantity)} {adjustItem.product.unit}</p>
              </div>
              <button type="button" onClick={() => setAdjustItem(null)} className="rounded p-1 text-gray-400 hover:bg-gray-100" aria-label="Close">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-4 p-5">
              <label className="block text-sm font-medium text-gray-700">
                Adjustment type
                <select value={adjustmentType} onChange={event => setAdjustmentType(event.target.value as AdjustmentType)}
                  className="mt-1 block w-full rounded-lg border border-gray-300 bg-white px-3 py-2">
                  <option value="ADD">Add stock received</option>
                  <option value="SUBTRACT">Remove stock</option>
                  <option value="SET">Set counted stock</option>
                </select>
              </label>
              <label className="block text-sm font-medium text-gray-700">
                {adjustmentType === 'SET' ? 'Counted quantity' : 'Quantity'}
                <input type="number" min={adjustmentType === 'SET' ? 0 : 1} step="1" value={quantity}
                  onChange={event => setQuantity(event.target.value)}
                  className="mt-1 block w-full rounded-lg border border-gray-300 px-3 py-2" />
              </label>
              <p className={`text-sm ${nextQuantity < 0 ? 'text-red-700' : 'text-gray-600'}`}>
                New branch stock: <strong>{formatNumber(nextQuantity)} {adjustItem.product.unit}</strong>
              </p>
              <label className="block text-sm font-medium text-gray-700">
                Reason <span className="font-normal text-gray-500">(required for audit)</span>
                <textarea value={reason} onChange={event => setReason(event.target.value)} rows={3} maxLength={500}
                  placeholder="For example: received supplier delivery"
                  className="mt-1 block w-full resize-y rounded-lg border border-gray-300 px-3 py-2" />
              </label>
              {adjustmentError && <p role="alert" className="text-sm text-red-700">{adjustmentError}</p>}
            </div>
            <div className="flex justify-end gap-3 border-t border-gray-200 p-5">
              <button type="button" onClick={() => setAdjustItem(null)} disabled={saving}
                className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700">Cancel</button>
              <button type="button" onClick={() => void saveAdjustment()} disabled={saving}
                className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50">
                {saving ? 'Saving…' : 'Save adjustment'}
              </button>
            </div>
          </div>
        </div>
      )}

      {stockTakeOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="presentation">
          <div role="dialog" aria-modal="true" aria-labelledby="stock-take-title" className="flex max-h-[90vh] w-full max-w-3xl flex-col rounded-2xl bg-white shadow-xl">
            <div className="flex items-start justify-between gap-4 border-b border-gray-200 p-5">
              <div>
                <h2 id="stock-take-title" className="text-lg font-bold text-gray-900">Physical stock count</h2>
                <p className="mt-1 text-sm text-gray-500">
                  Enter actual quantities for these {items.length} products at {branches.find(branch => branch.id === branchId)?.name}.
                  Only the current inventory page will be counted.
                </p>
              </div>
              <button type="button" onClick={() => setStockTakeOpen(false)} disabled={stockTakeSaving}
                className="rounded p-1 text-gray-400 hover:bg-gray-100" aria-label="Close stock take">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="overflow-auto p-5">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[560px] text-left text-sm">
                  <thead className="bg-gray-50 text-xs font-semibold uppercase text-gray-500">
                    <tr>
                      <th className="px-3 py-2">Product</th>
                      <th className="px-3 py-2">System quantity</th>
                      <th className="px-3 py-2">Physical count</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {items.map(item => (
                      <tr key={item.productId}>
                        <td className="px-3 py-3">
                          <p className="font-medium text-gray-900">{item.product.name}</p>
                          <p className="text-xs text-gray-500">{item.product.sku || 'No SKU'}</p>
                        </td>
                        <td className="px-3 py-3 text-gray-600">{formatNumber(item.quantity)} {item.product.unit}</td>
                        <td className="px-3 py-3">
                          <label className="sr-only" htmlFor={`stock-count-${item.productId}`}>Physical count for {item.product.name}</label>
                          <input
                            id={`stock-count-${item.productId}`}
                            type="number"
                            min="0"
                            step="1"
                            inputMode="numeric"
                            value={countedQuantities[item.productId] ?? ''}
                            onChange={event => setCountedQuantities(current => ({
                              ...current,
                              [item.productId]: event.target.value,
                            }))}
                            className="w-36 rounded-lg border border-gray-300 px-3 py-2"
                          />
                          <span className="ml-2 text-xs text-gray-500">{item.product.unit}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <label className="mt-4 block text-sm font-medium text-gray-700">
                Count notes <span className="font-normal text-gray-500">(optional, included in movement history)</span>
                <textarea value={stockTakeNotes} onChange={event => setStockTakeNotes(event.target.value)} rows={2} maxLength={1000}
                  className="mt-1 block w-full resize-y rounded-lg border border-gray-300 px-3 py-2"
                  placeholder="For example: shelf count on closing shift" />
              </label>
              {stockTakeError && <p role="alert" className="mt-3 text-sm text-red-700">{stockTakeError}</p>}
              <p className="mt-3 rounded-lg bg-amber-50 p-3 text-xs text-amber-900">
                Submitting applies any differences immediately and records them in the stock movements and audit trail. The submission is atomic: if one item fails, no counts are applied.
              </p>
            </div>
            <div className="flex justify-end gap-3 border-t border-gray-200 p-5">
              <button type="button" onClick={() => setStockTakeOpen(false)} disabled={stockTakeSaving}
                className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700">Cancel</button>
              <button type="button" onClick={() => void submitStockTake()} disabled={stockTakeSaving || items.length === 0}
                className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50">
                {stockTakeSaving ? 'Applying count…' : `Apply count (${items.length} products)`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

import { useCallback, useEffect, useMemo, useState } from 'react';
import { isAxiosError } from 'axios';
import { CheckCircle, ChevronLeft, ChevronRight, Clock, Eye, Plus, Search, ShoppingCart, X, XCircle } from 'lucide-react';
import { useAuthStore } from '../store/authStore';
import { customerService } from '../services/customer.service';
import { saleService } from '../services/sale.service';
import type { SaleBranch, SaleProduct, SaleRecord } from '../services/sale.service';
import type { Customer } from '../types';
import { formatCurrency, formatDate } from '../utils/format';

type CartLine = { product: SaleProduct; quantity: number };

const statusStyles: Record<SaleRecord['status'], string> = {
  completed: 'bg-green-100 text-green-700',
  returned: 'bg-yellow-100 text-yellow-700',
  cancelled: 'bg-red-100 text-red-700',
};

function getErrorMessage(error: unknown): string {
  if (isAxiosError<{ message?: string; errors?: string[] }>(error)) {
    return error.response?.data?.errors?.join(', ') || error.response?.data?.message || 'The request failed. Please try again.';
  }
  return error instanceof Error ? error.message : 'The request failed. Please try again.';
}

export function Sales() {
  const user = useAuthStore((state) => state.user);
  const [sales, setSales] = useState<SaleRecord[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [branches, setBranches] = useState<SaleBranch[]>([]);
  const [products, setProducts] = useState<SaleProduct[]>([]);
  const [currency, setCurrency] = useState(user?.currency ?? 'TZS');
  const [branchId, setBranchId] = useState<number | ''>(user?.branchId ?? '');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalSales, setTotalSales] = useState(0);
  const [loading, setLoading] = useState(true);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [modal, setModal] = useState(false);
  const [viewSale, setViewSale] = useState<SaleRecord | null>(null);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [customerId, setCustomerId] = useState<number | ''>('');
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [paidAmount, setPaidAmount] = useState('');

  const cartTotal = useMemo(
    () => cart.reduce((total, line) => total + line.product.sellingPrice * line.quantity, 0),
    [cart],
  );
  const paidValue = paidAmount === '' ? cartTotal : Number(paidAmount);

  const loadSales = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await saleService.getAll(page, 20, search || undefined, statusFilter);
      setSales(result.data);
      setTotalSales(result.pagination.total);
      setTotalPages(Math.max(result.pagination.totalPages, 1));
    } catch (requestError: unknown) {
      setError(getErrorMessage(requestError));
    } finally {
      setLoading(false);
    }
  }, [page, search, statusFilter]);

  useEffect(() => {
    void loadSales();
  }, [loadSales]);

  const loadCatalog = useCallback(async (selectedBranchId?: number) => {
    setCatalogLoading(true);
    setFormError(null);
    try {
      const catalog = await saleService.getCatalog(selectedBranchId);
      setCurrency(catalog.currency);
      setBranches(catalog.branches);
      setProducts(catalog.products);
    } catch (requestError: unknown) {
      setFormError(getErrorMessage(requestError));
      setProducts([]);
    } finally {
      setCatalogLoading(false);
    }
  }, []);

  const openNewSale = async () => {
    setModal(true);
    setFormError(null);
    setCart([]);
    setCustomerId('');
    setPaymentMethod('cash');
    setPaidAmount('');
    try {
      const [initialCatalog, customerResult] = await Promise.all([
        saleService.getCatalog(branchId || undefined),
        customerService.getAll(1, 100),
      ]);
      const defaultBranchId = branchId || (initialCatalog.branches.length === 1 ? initialCatalog.branches[0].id : '');
      const catalog = defaultBranchId && defaultBranchId !== branchId
        ? await saleService.getCatalog(defaultBranchId)
        : initialCatalog;
      if (defaultBranchId) setBranchId(defaultBranchId);
      setCurrency(catalog.currency);
      setBranches(catalog.branches);
      setProducts(catalog.products);
      setCustomers(customerResult.data);
    } catch (requestError: unknown) {
      setFormError(getErrorMessage(requestError));
    }
  };

  const changeBranch = async (value: string) => {
    const selected = value ? Number(value) : '';
    setBranchId(selected);
    setCart([]);
    await loadCatalog(selected || undefined);
  };

  const addToCart = (product: SaleProduct) => {
    setCart((current) => {
      const existing = current.find((line) => line.product.id === product.id);
      if (existing) {
        if (existing.quantity >= product.quantity) return current;
        return current.map((line) => line.product.id === product.id
          ? { ...line, quantity: line.quantity + 1 }
          : line);
      }
      if (product.quantity < 1) return current;
      return [...current, { product, quantity: 1 }];
    });
  };

  const setQuantity = (productId: number, quantity: number) => {
    setCart((current) => current.flatMap((line) => {
      if (line.product.id !== productId) return [line];
      if (quantity <= 0) return [];
      if (quantity > line.product.quantity) return [line];
      return [{ ...line, quantity }];
    }));
  };

  const completeSale = async () => {
    if (!branchId) {
      setFormError('Choose a branch before recording a sale.');
      return;
    }
    if (cart.length === 0) {
      setFormError('Add at least one in-stock product.');
      return;
    }
    if (!Number.isFinite(paidValue) || paidValue < 0 || paidValue > cartTotal) {
      setFormError('Amount received must be between zero and the sale total.');
      return;
    }
    if (paidValue < cartTotal && !customerId) {
      setFormError('Select a customer to record an outstanding balance.');
      return;
    }

    setSaving(true);
    setFormError(null);
    try {
      await saleService.create({
        branchId,
        customerId: customerId || undefined,
        items: cart.map(({ product, quantity }) => ({
          productId: product.id,
          quantity,
          unitPrice: product.sellingPrice,
          totalPrice: product.sellingPrice * quantity,
        })),
        discountPercent: 0,
        discountAmount: 0,
        taxAmount: 0,
        paidAmount: paidValue,
        paymentMethod,
      });
      setModal(false);
      setPage(1);
      await loadSales();
    } catch (requestError: unknown) {
      setFormError(getErrorMessage(requestError));
    } finally {
      setSaving(false);
    }
  };

  const totals = useMemo(() => sales.reduce((result, sale) => {
    result.completed += sale.status === 'completed' ? 1 : 0;
    result.revenue += sale.status === 'completed' ? Number(sale.totalAmount) : 0;
    result.outstanding += Number(sale.balance);
    return result;
  }, { completed: 0, revenue: 0, outstanding: 0 }), [sales]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Sales</h1>
          <p className="text-sm text-gray-500">{totalSales.toLocaleString()} recorded transactions</p>
        </div>
        <button onClick={() => void openNewSale()} className="flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700">
          <Plus className="h-4 w-4" /> New sale
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {[
          { label: 'Sales on this page', value: sales.length.toLocaleString(), color: 'text-gray-900' },
          { label: 'Completed on this page', value: totals.completed.toLocaleString(), color: 'text-green-600' },
          { label: 'Outstanding on this page', value: formatCurrency(totals.outstanding, currency), color: 'text-amber-600' },
        ].map((item) => (
          <div key={item.label} className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
            <p className="text-sm text-gray-500">{item.label}</p>
            <p className={`mt-1 text-2xl font-bold ${item.color}`}>{item.value}</p>
          </div>
        ))}
      </div>

      <div className="flex flex-col gap-3 rounded-xl border border-gray-200 bg-white p-4 shadow-sm sm:flex-row">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <input type="search" placeholder="Search sale number or customer..." value={search}
            onChange={(event) => { setSearch(event.target.value); setPage(1); }}
            className="w-full rounded-lg border border-gray-300 py-2 pl-9 pr-4 text-sm" />
        </div>
        <select value={statusFilter} onChange={(event) => { setStatusFilter(event.target.value); setPage(1); }}
          className="rounded-lg border border-gray-300 px-3 py-2 text-sm">
          <option value="all">All statuses</option>
          <option value="completed">Completed</option>
          <option value="returned">Returned</option>
          <option value="cancelled">Cancelled</option>
        </select>
      </div>

      {error && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          <span>{error}</span>
          <button onClick={() => void loadSales()} className="font-medium underline">Retry</button>
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-gray-200 bg-gray-50">
              <tr>
                {['Sale number', 'Customer', 'Items', 'Total', 'Paid', 'Payment', 'Date', 'Status', ''].map((heading) => (
                  <th key={heading} className="px-4 py-3 text-left font-semibold text-gray-600">{heading}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {loading ? (
                <tr><td colSpan={9} className="p-8 text-center text-gray-500">Loading sales...</td></tr>
              ) : sales.length === 0 ? (
                <tr><td colSpan={9} className="p-8 text-center text-gray-500">No sales match your search.</td></tr>
              ) : sales.map((sale) => (
                <tr key={sale.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3 font-mono text-xs font-medium text-indigo-600">{sale.saleNumber}</td>
                  <td className="px-4 py-3 font-medium text-gray-900">{sale.customer?.fullName || 'Walk-in customer'}</td>
                  <td className="px-4 py-3 text-gray-600">{sale._count?.items ?? '—'}</td>
                  <td className="px-4 py-3 font-semibold text-gray-900">{formatCurrency(Number(sale.totalAmount), currency)}</td>
                  <td className="px-4 py-3 font-medium text-green-700">{formatCurrency(Number(sale.paidAmount), currency)}</td>
                  <td className="px-4 py-3 capitalize text-gray-600">{sale.paymentMethod?.replace('_', ' ') || '—'}</td>
                  <td className="px-4 py-3 text-gray-500">{formatDate(sale.saleDate, 'PP')}</td>
                  <td className="px-4 py-3">
                    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs font-medium ${statusStyles[sale.status]}`}>
                      {sale.status === 'completed' ? <CheckCircle className="h-3.5 w-3.5" /> : sale.status === 'returned' ? <Clock className="h-3.5 w-3.5" /> : <XCircle className="h-3.5 w-3.5" />}
                      {sale.status}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <button aria-label={`View ${sale.saleNumber}`} onClick={() => setViewSale(sale)}
                      className="rounded-lg border border-gray-200 p-1.5 hover:bg-indigo-50 hover:text-indigo-600">
                      <Eye className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="flex items-center justify-between border-t border-gray-100 px-4 py-3 text-sm text-gray-600">
          <span>Page {page} of {totalPages}</span>
          <div className="flex gap-2">
            <button disabled={page <= 1} onClick={() => setPage((current) => current - 1)} className="rounded border p-1.5 disabled:opacity-40" aria-label="Previous page">
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button disabled={page >= totalPages} onClick={() => setPage((current) => current + 1)} className="rounded border p-1.5 disabled:opacity-40" aria-label="Next page">
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {modal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white shadow-xl">
            <div className="sticky top-0 z-10 flex items-center justify-between border-b bg-white p-5">
              <h2 className="flex items-center gap-2 text-lg font-bold"><ShoppingCart className="h-5 w-5 text-indigo-600" /> New sale</h2>
              <button onClick={() => setModal(false)} aria-label="Close sale dialog"><X className="h-5 w-5 text-gray-400" /></button>
            </div>
            <div className="space-y-5 p-5">
              {formError && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{formError}</p>}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <label className="text-sm font-medium text-gray-700">
                  Branch *
                  <select value={branchId} disabled={Boolean(user?.branchId)} onChange={(event) => void changeBranch(event.target.value)}
                    className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm disabled:bg-gray-100">
                    <option value="">Select branch</option>
                    {branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name} ({branch.code})</option>)}
                  </select>
                </label>
                <label className="text-sm font-medium text-gray-700">
                  Customer
                  <select value={customerId} onChange={(event) => setCustomerId(event.target.value ? Number(event.target.value) : '')}
                    className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm">
                    <option value="">Walk-in customer</option>
                    {customers.map((customer) => <option key={customer.id} value={customer.id}>{customer.fullName}</option>)}
                  </select>
                </label>
                <label className="text-sm font-medium text-gray-700">
                  Payment method
                  <select value={paymentMethod} onChange={(event) => setPaymentMethod(event.target.value)}
                    className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm">
                    <option value="cash">Cash</option>
                    <option value="mobile_money">Mobile money</option>
                    <option value="bank_transfer">Bank transfer</option>
                    <option value="card">Card</option>
                    <option value="credit">Credit</option>
                  </select>
                </label>
              </div>

              <div>
                <h3 className="mb-2 text-sm font-semibold text-gray-700">Available stock</h3>
                {catalogLoading ? <p className="py-4 text-sm text-gray-500">Loading branch stock...</p> : products.length === 0 ? (
                  <p className="rounded-lg bg-gray-50 p-4 text-sm text-gray-500">{branchId ? 'No stock is available for this branch.' : 'Select a branch to see available stock.'}</p>
                ) : (
                  <div className="grid max-h-56 grid-cols-1 gap-2 overflow-y-auto sm:grid-cols-2">
                    {products.map((product) => (
                      <button key={product.id} disabled={product.quantity < 1} onClick={() => addToCart(product)}
                        className="flex items-center justify-between rounded-lg border border-gray-200 p-3 text-left text-sm transition hover:border-indigo-300 hover:bg-indigo-50 disabled:cursor-not-allowed disabled:opacity-50">
                        <span className="min-w-0">
                          <span className="block truncate font-medium">{product.name}</span>
                          <span className="text-xs text-gray-500">{product.quantity} {product.unit} available</span>
                        </span>
                        <span className="ml-3 shrink-0 font-bold text-indigo-600">{formatCurrency(product.sellingPrice, currency)}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="overflow-hidden rounded-xl border border-gray-200">
                <div className="bg-gray-50 px-4 py-2 text-sm font-semibold text-gray-600">Cart</div>
                {cart.length === 0 ? <p className="p-4 text-sm text-gray-500">Add products to start this sale.</p> : cart.map(({ product, quantity }) => (
                  <div key={product.id} className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 px-4 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{product.name}</p>
                      <p className="text-xs text-gray-500">{formatCurrency(product.sellingPrice, currency)} each</p>
                    </div>
                    <div className="flex items-center gap-3">
                      <input aria-label={`Quantity for ${product.name}`} type="number" min="1" max={product.quantity} value={quantity}
                        onChange={(event) => setQuantity(product.id, Number(event.target.value))}
                        className="w-20 rounded border border-gray-300 px-2 py-1 text-sm" />
                      <span className="w-24 text-right text-sm font-semibold">{formatCurrency(product.sellingPrice * quantity, currency)}</span>
                      <button onClick={() => setQuantity(product.id, 0)} aria-label={`Remove ${product.name}`} className="text-red-500 hover:text-red-700"><X className="h-4 w-4" /></button>
                    </div>
                  </div>
                ))}
                <div className="flex flex-wrap items-center justify-between gap-3 border-t bg-indigo-50 px-4 py-3">
                  <span className="font-bold">Total</span>
                  <span className="text-lg font-bold text-indigo-700">{formatCurrency(cartTotal, currency)}</span>
                </div>
              </div>

              <label className="block max-w-xs text-sm font-medium text-gray-700">
                Amount received
                <input type="number" min="0" max={cartTotal} step="0.01" value={paidAmount}
                  onChange={(event) => setPaidAmount(event.target.value)} placeholder={cartTotal.toFixed(2)}
                  className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2" />
                <span className="mt-1 block text-xs text-gray-500">Leave blank to record full payment. Balance due: {formatCurrency(Math.max(0, cartTotal - paidValue), currency)}</span>
              </label>
            </div>
            <div className="flex gap-3 border-t p-5">
              <button onClick={() => setModal(false)} disabled={saving} className="flex-1 rounded-lg border border-gray-300 px-4 py-2 text-sm">Cancel</button>
              <button onClick={() => void completeSale()} disabled={saving || !branchId || cart.length === 0}
                className="flex-1 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50">
                {saving ? 'Recording sale...' : 'Complete sale'}
              </button>
            </div>
          </div>
        </div>
      )}

      {viewSale && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b p-5">
              <h2 className="text-lg font-bold">Sale {viewSale.saleNumber}</h2>
              <button onClick={() => setViewSale(null)} aria-label="Close sale details"><X className="h-5 w-5 text-gray-400" /></button>
            </div>
            <div className="space-y-3 p-5 text-sm">
              {[
                ['Customer', viewSale.customer?.fullName || 'Walk-in customer'],
                ['Total', formatCurrency(Number(viewSale.totalAmount), currency)],
                ['Paid', formatCurrency(Number(viewSale.paidAmount), currency)],
                ['Balance', formatCurrency(Number(viewSale.balance), currency)],
                ['Payment', viewSale.paymentMethod?.replace('_', ' ') || '—'],
                ['Date', formatDate(viewSale.saleDate, 'PPpp')],
                ['Status', `${viewSale.status} · ${viewSale.paymentStatus}`],
              ].map(([label, value]) => (
                <div key={label} className="flex justify-between gap-3 border-b border-gray-100 py-2">
                  <span className="text-gray-500">{label}</span><span className="text-right font-medium capitalize">{value}</span>
                </div>
              ))}
            </div>
            <div className="border-t p-5">
              <button onClick={() => setViewSale(null)} className="w-full rounded-lg border border-gray-300 px-4 py-2 text-sm">Close</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

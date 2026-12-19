import { useCallback, useEffect, useMemo, useState } from 'react';
import { isAxiosError } from 'axios';
import { CheckCircle2, FileText, Plus, Search, Send, X } from 'lucide-react';
import { useAuthStore } from '../store/authStore';
import { customerService } from '../services/customer.service';
import { productService } from '../services/product.service';
import { quotationService } from '../services/quotation.service';
import type { Customer, Product, Quotation } from '../types';
import { formatCurrency, formatDate } from '../utils/format';

const statusStyles: Record<Quotation['status'], string> = {
  draft: 'bg-slate-100 text-slate-700',
  sent: 'bg-amber-100 text-amber-700',
  accepted: 'bg-green-100 text-green-700',
  rejected: 'bg-red-100 text-red-700',
  expired: 'bg-gray-200 text-gray-700',
  converted: 'bg-indigo-100 text-indigo-700',
};

const createDefaultForm = () => ({
  customerId: '',
  productId: '',
  validUntil: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
  discountAmount: 0,
  taxAmount: 0,
  notes: '',
  itemDescription: '',
  quantity: 1,
  unitPrice: 0,
});

function getErrorMessage(error: unknown): string {
  if (isAxiosError<{ message?: string; errors?: string[] }>(error)) {
    return error.response?.data?.errors?.join(', ') || error.response?.data?.message || 'The request failed. Please try again.';
  }
  return error instanceof Error ? error.message : 'The request failed. Please try again.';
}

export function Quotations() {
  const user = useAuthStore((state) => state.user);
  const [quotations, setQuotations] = useState<Quotation[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [modal, setModal] = useState(false);
  const [form, setForm] = useState(createDefaultForm());
  const [detailQuotationId, setDetailQuotationId] = useState<number | null>(null);
  const [detailQuotation, setDetailQuotation] = useState<Quotation | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');

  useEffect(() => {
    if (detailQuotationId === null) return;

    let active = true;
    setDetailLoading(true);
    setDetailError('');
    quotationService.getById(detailQuotationId)
      .then((quotation) => {
        if (active) setDetailQuotation(quotation);
      })
      .catch((requestError: unknown) => {
        if (active) setDetailError(getErrorMessage(requestError));
      })
      .finally(() => {
        if (active) setDetailLoading(false);
      });

    return () => { active = false; };
  }, [detailQuotationId]);

  const loadQuotations = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      const result = await quotationService.getAll(page, 10, statusFilter === 'all' ? undefined : statusFilter, search.trim() || undefined);
      setQuotations(result.data);
      setTotalPages(result.pagination.totalPages ?? result.pagination.pages ?? 1);
    } catch (requestError: unknown) {
      setError(getErrorMessage(requestError));
    } finally {
      setLoading(false);
    }
  }, [page, search, statusFilter]);

  useEffect(() => {
    void loadQuotations();
  }, [loadQuotations]);

  useEffect(() => {
    if (!user?.businessId) return;

    Promise.all([
      customerService.getAll(1, 100),
      productService.getAll(1, 100),
    ])
      .then(([customerResult, productResult]) => {
        setCustomers(customerResult.data);
        setProducts(productResult.data);
      })
      .catch((requestError: unknown) => {
        setError(getErrorMessage(requestError));
      });
  }, [user?.businessId]);

  const totals = useMemo(() => quotations.reduce((summary, quotation) => {
    summary.totalValue += Number(quotation.totalAmount ?? 0);
    summary.pending += quotation.status === 'sent' || quotation.status === 'accepted' ? Number(quotation.totalAmount ?? 0) : 0;
    return summary;
  }, { totalValue: 0, pending: 0 }), [quotations]);

  const openNewQuotation = () => {
    setForm(createDefaultForm());
    setModal(true);
    setError('');
  };

  const submitQuotation = async () => {
    if (!user?.businessId) {
      setError('Your account is not assigned to a business.');
      return;
    }

    if (!form.customerId) {
      setError('Select a customer before creating a quotation.');
      return;
    }

    if (!form.productId || (!form.itemDescription.trim() && !products.find((product) => String(product.id) === String(form.productId)))) {
      setError('Select a valid product before creating a quotation.');
      return;
    }

    if (Number(form.quantity) <= 0 || Number(form.unitPrice) < 0) {
      setError('Provide a valid quantity and unit price.');
      return;
    }

    setSaving(true);
    setError('');

    try {
      const selectedProduct = products.find((product) => String(product.id) === String(form.productId));
      await quotationService.create({
        businessId: user.businessId,
        branchId: user.branchId || 1,
        customerId: Number(form.customerId),
        quoteDate: new Date().toISOString().slice(0, 10),
        validUntil: form.validUntil,
        items: [{
          productId: Number(form.productId),
          description: form.itemDescription.trim() || selectedProduct?.name || 'Quotation item',
          quantity: Number(form.quantity),
          unitPrice: Number(form.unitPrice || selectedProduct?.sellingPrice || 0),
          totalPrice: Number(form.quantity) * Number(form.unitPrice || selectedProduct?.sellingPrice || 0),
        }],
        discountAmount: Number(form.discountAmount),
        taxAmount: Number(form.taxAmount),
        notes: '',
      });

      setModal(false);
      setForm(createDefaultForm());
      setPage(1);
      await loadQuotations();
    } catch (requestError: unknown) {
      setError(getErrorMessage(requestError));
    } finally {
      setSaving(false);
    }
  };

  const sendQuotation = async (quotationId: number) => {
    try {
      await quotationService.send(quotationId);
      await loadQuotations();
    } catch (requestError: unknown) {
      setError(getErrorMessage(requestError));
    }
  };

  const acceptQuotation = async (quotationId: number) => {
    try {
      await quotationService.accept(quotationId);
      await loadQuotations();
    } catch (requestError: unknown) {
      setError(getErrorMessage(requestError));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Quotations</h1>
          <p className="text-sm text-gray-500">Turn customer interest into a priced offer and convert it to an order when accepted.</p>
        </div>
        <button
          onClick={openNewQuotation}
          className="flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
        >
          <Plus className="h-4 w-4" /> New quotation
        </button>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        {[
          { label: 'Quoted value', value: formatCurrency(totals.totalValue), tone: 'text-indigo-600' },
          { label: 'Awaiting action', value: formatCurrency(totals.pending), tone: 'text-amber-600' },
          { label: 'Records', value: quotations.length.toString(), tone: 'text-gray-900' },
        ].map((card) => (
          <div key={card.label} className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
            <p className="text-sm text-gray-500">{card.label}</p>
            <p className={`mt-2 text-2xl font-bold ${card.tone}`}>{card.value}</p>
          </div>
        ))}
      </div>

      <div className="flex flex-col gap-3 rounded-xl border border-gray-200 bg-white p-4 shadow-sm md:flex-row">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search quotation number or customer"
            className="w-full rounded-lg border border-gray-300 py-2 pl-9 pr-4 text-sm focus:border-indigo-500 focus:outline-none"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(event) => {
            setStatusFilter(event.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
        >
          <option value="all">All statuses</option>
          <option value="draft">Draft</option>
          <option value="sent">Sent</option>
          <option value="accepted">Accepted</option>
          <option value="rejected">Rejected</option>
          <option value="expired">Expired</option>
          <option value="converted">Converted</option>
        </select>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="bg-gray-50">
              <tr>
                {['Quote #', 'Customer', 'Amount', 'Valid until', 'Status', 'Actions'].map((heading) => (
                  <th key={heading} className="px-4 py-3 text-left font-semibold text-gray-600">{heading}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-gray-500">Loading quotations...</td>
                </tr>
              ) : quotations.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-gray-500">No quotations match the current filter.</td>
                </tr>
              ) : (
                quotations.map((quotation) => (
                  <tr key={quotation.id} className="hover:bg-gray-50">
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-indigo-600">{quotation.quoteNumber}</td>
                    <td className="px-4 py-3 font-medium text-gray-900">{quotation.customer?.companyName || quotation.customer?.fullName || 'Customer'}</td>
                    <td className="px-4 py-3 font-semibold text-gray-900">{formatCurrency(Number(quotation.totalAmount ?? 0))}</td>
                    <td className="px-4 py-3 text-gray-600">{formatDate(quotation.validUntil, 'PPP')}</td>
                    <td className="px-4 py-3">
                      <span className={`rounded-full px-2 py-1 text-xs font-medium ${statusStyles[quotation.status]}`}>
                        {quotation.status}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        {quotation.status === 'draft' && (
                          <button onClick={() => void sendQuotation(quotation.id)} className="rounded-lg bg-amber-100 px-2 py-1 text-xs font-medium text-amber-700 hover:bg-amber-200">
                            <span className="inline-flex items-center gap-1"><Send className="h-3.5 w-3.5" />Send</span>
                          </button>
                        )}
                        {quotation.status === 'sent' && (
                          <button onClick={() => void acceptQuotation(quotation.id)} className="rounded-lg bg-green-100 px-2 py-1 text-xs font-medium text-green-700 hover:bg-green-200">
                            <span className="inline-flex items-center gap-1"><CheckCircle2 className="h-3.5 w-3.5" />Accept</span>
                          </button>
                        )}
                        <button
                          onClick={() => {
                            setDetailQuotation(quotation);
                            setDetailQuotationId(quotation.id);
                          }}
                          className="rounded-lg border border-gray-200 p-1.5 text-gray-600 hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-600"
                          title="View quote"
                          aria-label={`View quotation ${quotation.quoteNumber}`}
                        >
                          <FileText className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-end gap-2">
          <button
            disabled={page === 1}
            onClick={() => setPage((current) => Math.max(1, current - 1))}
            className="rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Previous
          </button>
          <span className="text-sm text-gray-600">Page {page} of {totalPages}</span>
          <button
            disabled={page >= totalPages}
            onClick={() => setPage((current) => Math.min(totalPages, current + 1))}
            className="rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Next
          </button>
        </div>
      )}

      {modal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-2xl rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-gray-200 p-5">
              <div className="flex items-center gap-2">
                <FileText className="h-5 w-5 text-indigo-600" />
                <h2 className="text-lg font-bold text-gray-900">Create quotation</h2>
              </div>
              <button onClick={() => setModal(false)} className="rounded-lg p-2 text-gray-500 hover:bg-gray-100">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-4 p-5">
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">Customer</label>
                <select
                  value={form.customerId}
                  onChange={(event) => setForm((current) => ({ ...current, customerId: event.target.value }))}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                >
                  <option value="">Select customer</option>
                  {customers.map((customer) => (
                    <option key={customer.id} value={customer.id}>
                      {customer.companyName || customer.fullName}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">Product</label>
                  <select
                    value={form.productId}
                    onChange={(event) => {
                      const nextProductId = event.target.value;
                      const product = products.find((item) => String(item.id) === String(nextProductId));
                      setForm((current) => ({
                        ...current,
                        productId: nextProductId,
                        itemDescription: product?.name || current.itemDescription,
                        unitPrice: product?.sellingPrice ?? current.unitPrice,
                      }));
                    }}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                  >
                    <option value="">Select product</option>
                    {products.map((product) => (
                      <option key={product.id} value={product.id}>
                        {product.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">Valid until</label>
                  <input
                    type="date"
                    value={form.validUntil}
                    onChange={(event) => setForm((current) => ({ ...current, validUntil: event.target.value }))}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">Quantity</label>
                  <input
                    type="number"
                    min="1"
                    value={form.quantity}
                    onChange={(event) => setForm((current) => ({ ...current, quantity: Math.max(1, Number(event.target.value) || 1) }))}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">Unit price</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.unitPrice}
                    onChange={(event) => setForm((current) => ({ ...current, unitPrice: Number(event.target.value) }))}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">Discount</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.discountAmount}
                    onChange={(event) => setForm((current) => ({ ...current, discountAmount: Number(event.target.value) }))}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">Tax</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.taxAmount}
                    onChange={(event) => setForm((current) => ({ ...current, taxAmount: Number(event.target.value) }))}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="rounded-xl bg-indigo-50 p-3 text-sm text-indigo-800">
                Total: {formatCurrency(Number(form.quantity) * Number(form.unitPrice) - Number(form.discountAmount) + Number(form.taxAmount))}
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button type="button" onClick={() => setModal(false)} className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100">
                  Cancel
                </button>
                <button type="button" onClick={() => void submitQuotation()} disabled={saving} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60">
                  {saving ? 'Saving...' : 'Save quotation'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {detailQuotation && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true" aria-labelledby="quotation-detail-title">
          <div className="w-full max-w-2xl rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-gray-200 p-5">
              <div>
                <h2 id="quotation-detail-title" className="text-lg font-bold text-gray-900">
                  Quotation {detailQuotation.quoteNumber}
                </h2>
                <p className="mt-1 text-sm text-gray-500">
                  {detailQuotation.customer?.companyName || detailQuotation.customer?.fullName || 'Customer'} · Created {formatDate(detailQuotation.quoteDate, 'PPP')}
                </p>
              </div>
              <button
                onClick={() => {
                  setDetailQuotationId(null);
                  setDetailQuotation(null);
                }}
                className="rounded-lg p-2 text-gray-500 hover:bg-gray-100"
                aria-label="Close quotation details"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-4 p-5">
              {detailLoading && <p role="status" className="text-sm text-gray-500">Loading quotation details...</p>}
              {detailError && <p role="alert" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">{detailError}</p>}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${statusStyles[detailQuotation.status]}`}>
                  {detailQuotation.status}
                </span>
                <p className="text-sm text-gray-600">Valid until {formatDate(detailQuotation.validUntil, 'PPP')}</p>
              </div>
              <div className="overflow-x-auto rounded-lg border border-gray-200">
                <table className="min-w-full text-sm">
                  <thead className="bg-gray-50 text-left text-gray-600">
                    <tr>
                      <th className="px-4 py-2 font-semibold">Item</th>
                      <th className="px-4 py-2 text-right font-semibold">Qty</th>
                      <th className="px-4 py-2 text-right font-semibold">Unit price</th>
                      <th className="px-4 py-2 text-right font-semibold">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {detailQuotation.items?.length ? detailQuotation.items.map((item) => (
                      <tr key={item.id}>
                        <td className="px-4 py-2 text-gray-900">{item.description || item.product?.name || 'Quotation item'}</td>
                        <td className="px-4 py-2 text-right text-gray-600">{item.quantity}</td>
                        <td className="px-4 py-2 text-right text-gray-600">{formatCurrency(Number(item.unitPrice))}</td>
                        <td className="px-4 py-2 text-right font-medium text-gray-900">{formatCurrency(Number(item.totalPrice))}</td>
                      </tr>
                    )) : (
                      <tr><td colSpan={4} className="px-4 py-4 text-center text-gray-500">No item details are available.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
              <div className="ml-auto max-w-xs space-y-2 text-sm">
                <div className="flex justify-between text-gray-600"><span>Subtotal</span><span>{formatCurrency(Number(detailQuotation.subtotal))}</span></div>
                <div className="flex justify-between text-gray-600"><span>Discount</span><span>{formatCurrency(Number(detailQuotation.discountAmount))}</span></div>
                <div className="flex justify-between text-gray-600"><span>Tax</span><span>{formatCurrency(Number(detailQuotation.taxAmount))}</span></div>
                <div className="flex justify-between border-t border-gray-200 pt-2 font-semibold text-gray-900"><span>Total</span><span>{formatCurrency(Number(detailQuotation.totalAmount))}</span></div>
              </div>
              {detailQuotation.notes && <p className="rounded-lg bg-gray-50 p-3 text-sm text-gray-600">{detailQuotation.notes}</p>}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

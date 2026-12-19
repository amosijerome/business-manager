import { useCallback, useEffect, useMemo, useState } from 'react';
import { isAxiosError } from 'axios';
import { AlertTriangle, CheckCircle2, Download, Eye, FileText, Plus, Search, Trash2, X } from 'lucide-react';
import { useAuthStore } from '../store/authStore';
import { customerService } from '../services/customer.service';
import { invoiceService } from '../services/invoice.service';
import { paymentService } from '../services/payment.service';
import type { Customer, Invoice } from '../types';
import { formatCurrency, formatDate } from '../utils/format';

const statusStyles: Record<Invoice['status'], string> = {
  draft: 'bg-slate-100 text-slate-700',
  sent: 'bg-amber-100 text-amber-700',
  partial: 'bg-blue-100 text-blue-700',
  paid: 'bg-green-100 text-green-700',
  overdue: 'bg-red-100 text-red-700',
  cancelled: 'bg-gray-200 text-gray-700',
};

interface LineItem {
  description: string;
  quantity: number;
  unitPrice: number;
}

const createDefaultLineItem = (): LineItem => ({
  description: '',
  quantity: 1,
  unitPrice: 0,
});

const createDefaultForm = () => ({
  customerId: '',
  dueDate: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
  discountAmount: 0,
  taxAmount: 0,
  notes: '',
  lineItems: [createDefaultLineItem()],
});

function getErrorMessage(error: unknown): string {
  if (isAxiosError<{ message?: string; errors?: string[] }>(error)) {
    return error.response?.data?.errors?.join(', ') || error.response?.data?.message || 'The request failed. Please try again.';
  }
  return error instanceof Error ? error.message : 'The request failed. Please try again.';
}

export function Invoices() {
  const user = useAuthStore((state) => state.user);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [overdueQueue, setOverdueQueue] = useState<Array<Invoice & { daysOverdue?: number }>>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [modal, setModal] = useState(false);
  const [selected, setSelected] = useState<Invoice | null>(null);
  const [form, setForm] = useState(createDefaultForm());

  const loadInvoices = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const result = await invoiceService.getAll(
        page,
        10,
        statusFilter === 'all' ? undefined : statusFilter,
        search.trim() || undefined,
      );
      setInvoices(result.data);
      setTotalPages(result.pagination.totalPages ?? result.pagination.pages ?? 1);
    } catch (requestError: unknown) {
      setError(getErrorMessage(requestError));
    } finally {
      setLoading(false);
    }
  }, [page, search, statusFilter]);

  const loadOverdueQueue = useCallback(async () => {
    try {
      const queue = await invoiceService.getOverdue();
      setOverdueQueue(queue);
    } catch (requestError: unknown) {
      setError((current) => current || getErrorMessage(requestError));
    }
  }, []);

  useEffect(() => {
    void loadInvoices();
  }, [loadInvoices]);

  useEffect(() => {
    void loadOverdueQueue();
  }, [loadOverdueQueue]);

  useEffect(() => {
    if (!user?.businessId) return;
    customerService.getAll(1, 100)
      .then((result) => setCustomers(result.data))
      .catch((requestError: unknown) => {
        setError(getErrorMessage(requestError));
      });
  }, [user?.businessId]);

  const totals = useMemo(() => invoices.reduce((summary, invoice) => {
    const amount = Number(invoice.totalAmount ?? 0);
    const paid = Number(invoice.paidAmount ?? 0);
    const balance = Number(invoice.balance ?? 0);

    summary.totalAmount += amount;
    summary.paid += paid;
    summary.balance += balance;
    return summary;
  }, { totalAmount: 0, paid: 0, balance: 0 }), [invoices]);

  const lineSubtotal = useMemo(
    () => form.lineItems.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0),
    [form.lineItems],
  );

  const grandTotal = useMemo(
    () => lineSubtotal - Number(form.discountAmount) + Number(form.taxAmount),
    [lineSubtotal, form.discountAmount, form.taxAmount],
  );

  const updateLineItem = (index: number, field: keyof LineItem, value: string | number) => {
    setForm((current) => {
      const updated = current.lineItems.map((item, i) => {
        if (i !== index) return item;
        if (field === 'quantity') {
          return { ...item, quantity: Math.max(1, Number(value) || 1) };
        }
        if (field === 'unitPrice') {
          return { ...item, unitPrice: Number(value) };
        }
        if (field === 'description') {
          return { ...item, description: String(value) };
        }
        return { ...item, [field]: value };
      });
      return { ...current, lineItems: updated };
    });
  };

  const addLineItem = () => {
    setForm((current) => ({
      ...current,
      lineItems: [...current.lineItems, createDefaultLineItem()],
    }));
  };

  const removeLineItem = (index: number) => {
    setForm((current) => ({
      ...current,
      lineItems: current.lineItems.filter((_, i) => i !== index),
    }));
  };

  const openNewInvoice = () => {
    setSelected(null);
    setForm(createDefaultForm());
    setModal(true);
    setError('');
  };

  const submitInvoice = async () => {
    if (!user?.businessId) {
      setError('Your account is not assigned to a business.');
      return;
    }

    if (!form.customerId) {
      setError('Choose a customer before saving the invoice.');
      return;
    }

    const hasInvalidItem = form.lineItems.some(
      (item) => !item.description.trim() || item.quantity <= 0 || item.unitPrice < 0,
    );
    if (form.lineItems.length === 0 || hasInvalidItem) {
      setError('Every line item needs a description, a valid quantity, and a price.');
      return;
    }

    const discountAmount = Number(form.discountAmount);
    const taxAmount = Number(form.taxAmount);
    if (discountAmount < 0 || taxAmount < 0) {
      setError('Discount and tax cannot be negative.');
      return;
    }

    setSaving(true);
    setError('');

    try {
      await invoiceService.create({
        businessId: user.businessId,
        branchId: user.branchId || 1,
        customerId: Number(form.customerId),
        invoiceDate: new Date().toISOString().slice(0, 10),
        dueDate: form.dueDate,
        items: form.lineItems.map((item) => ({
          description: item.description.trim(),
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          totalPrice: item.quantity * item.unitPrice,
        })),
        discountAmount,
        taxAmount,
        notes: form.notes.trim() || undefined,
      });

      setModal(false);
      setForm(createDefaultForm());
      setPage(1);
      await loadInvoices();
    } catch (requestError: unknown) {
      setError(getErrorMessage(requestError));
    } finally {
      setSaving(false);
    }
  };

  const markPaid = async (invoice: Invoice) => {
    const branchId = invoice.branchId ?? user?.branchId;
    if (!branchId) {
      setError('This invoice has no branch assigned. Assign a branch before recording payment.');
      return false;
    }
    if (Number(invoice.balance) <= 0) {
      setError('This invoice has no outstanding balance.');
      return false;
    }
    if (!window.confirm(`Record ${formatCurrency(Number(invoice.balance))} as a cash payment for ${invoice.invoiceNumber}?`)) {
      return false;
    }
    try {
      await paymentService.create({
        businessId: invoice.businessId,
        branchId,
        invoiceId: invoice.id,
        customerId: invoice.customerId,
        amount: Number(invoice.balance),
        paymentMethod: 'cash',
      });
      await Promise.all([loadInvoices(), loadOverdueQueue()]);
      return true;
    } catch (requestError: unknown) {
      setError(getErrorMessage(requestError));
      return false;
    }
  };

  const downloadPdf = async (invoice: Invoice) => {
    const token = localStorage.getItem('accessToken') ?? '';
    try {
      const res = await fetch(`/api/invoices/${invoice.id}/pdf`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error(`Server returned ${res.status}`);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `invoice-${invoice.invoiceNumber}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (requestError: unknown) {
      setError(getErrorMessage(requestError));
    }
  };

  const renderCustomerName = (invoice: Invoice) => {
    const customer = invoice.customer;
    if (!customer) return 'N/A';
    return customer.companyName || customer.fullName || 'Unnamed customer';
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Invoices</h1>
          <p className="text-sm text-gray-500">{invoices.length} invoice records for this business</p>
        </div>
        <button
          onClick={openNewInvoice}
          className="flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
        >
          <Plus className="h-4 w-4" /> New invoice
        </button>
      </div>

      <div className="grid gap-4 md:grid-cols-4">
        {[
          { label: 'Invoices', value: invoices.length, tone: 'text-gray-900' },
          { label: 'Gross amount', value: formatCurrency(totals.totalAmount), tone: 'text-indigo-600' },
          { label: 'Collected', value: formatCurrency(totals.paid), tone: 'text-green-600' },
          { label: 'Outstanding', value: formatCurrency(totals.balance), tone: 'text-red-600' },
        ].map((card) => (
          <div key={card.label} className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
            <p className="text-sm text-gray-500">{card.label}</p>
            <p className={`mt-2 text-2xl font-bold ${card.tone}`}>{card.value}</p>
          </div>
        ))}
      </div>

      {overdueQueue.length > 0 && (
        <section className="rounded-xl border border-red-200 bg-red-50 p-4 shadow-sm">
          <div className="mb-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-red-600" />
              <h2 className="text-base font-semibold text-red-800">Collections priority</h2>
            </div>
            <span className="rounded-full bg-red-100 px-2.5 py-1 text-xs font-semibold text-red-700">
              {overdueQueue.length} overdue
            </span>
          </div>

          <div className="grid gap-3 md:grid-cols-3">
            {overdueQueue.slice(0, 3).map((invoice) => (
              <div key={invoice.id} className="rounded-xl border border-red-200 bg-white p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-gray-900">{invoice.invoiceNumber}</span>
                  <span className="rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-medium text-red-700">
                    {invoice.daysOverdue ?? 0}d overdue
                  </span>
                </div>
                <p className="mt-2 text-sm text-gray-700">{invoice.customer?.companyName || invoice.customer?.fullName || 'Customer'}</p>
                <p className="mt-1 text-sm text-gray-600">Balance: {formatCurrency(Number(invoice.balance ?? 0))}</p>
                <p className="mt-1 text-xs text-gray-500">Due {formatDate(invoice.dueDate, 'PPP')}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      <div className="flex flex-col gap-3 rounded-xl border border-gray-200 bg-white p-4 shadow-sm md:flex-row">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search invoice number or customer"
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
          <option value="partial">Partial</option>
          <option value="paid">Paid</option>
          <option value="overdue">Overdue</option>
          <option value="cancelled">Cancelled</option>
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
                {['Invoice #', 'Customer', 'Amount', 'Paid', 'Balance', 'Due date', 'Status', 'Actions'].map((heading) => (
                  <th key={heading} className="px-4 py-3 text-left font-semibold text-gray-600">{heading}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-gray-500">Loading invoices...</td>
                </tr>
              ) : invoices.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-gray-500">No invoices match the current filter.</td>
                </tr>
              ) : (
                invoices.map((invoice) => (
                  <tr key={invoice.id} className="hover:bg-gray-50">
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-indigo-600">{invoice.invoiceNumber}</td>
                    <td className="px-4 py-3 font-medium text-gray-900">{renderCustomerName(invoice)}</td>
                    <td className="px-4 py-3 font-semibold text-gray-900">{formatCurrency(Number(invoice.totalAmount ?? 0))}</td>
                    <td className="px-4 py-3 text-green-600">{formatCurrency(Number(invoice.paidAmount ?? 0))}</td>
                    <td className="px-4 py-3 text-red-600">{formatCurrency(Number(invoice.balance ?? 0))}</td>
                    <td className="px-4 py-3 text-gray-600">{formatDate(invoice.dueDate, 'PPP')}</td>
                    <td className="px-4 py-3">
                      <span className={`rounded-full px-2 py-1 text-xs font-medium ${statusStyles[invoice.status]}`}>
                        {invoice.status}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => setSelected(invoice)}
                          className="rounded-lg border border-gray-200 p-1.5 text-gray-600 hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-600"
                          title="View invoice"
                        >
                          <Eye className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => void downloadPdf(invoice)}
                          className="rounded-lg border border-gray-200 p-1.5 text-gray-600 hover:border-blue-200 hover:bg-blue-50 hover:text-blue-600"
                          title="Download PDF"
                        >
                          <Download className="h-4 w-4" />
                        </button>
                        {invoice.status !== 'paid' && invoice.status !== 'cancelled' && (
                          <button
                            onClick={() => void markPaid(invoice)}
                            className="rounded-lg bg-green-100 px-2 py-1 text-xs font-medium text-green-700 hover:bg-green-200"
                          >
                            Record cash payment
                          </button>
                        )}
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
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4">
          <div className="my-8 w-full max-w-3xl rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-gray-200 p-5">
              <div className="flex items-center gap-2">
                <FileText className="h-5 w-5 text-indigo-600" />
                <h2 className="text-lg font-bold text-gray-900">Create invoice</h2>
              </div>
              <button onClick={() => setModal(false)} className="rounded-lg p-2 text-gray-500 hover:bg-gray-100">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-5 p-5">
              {/* Customer and due date */}
              <div className="grid gap-4 md:grid-cols-2">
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
                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">Due date</label>
                  <input
                    type="date"
                    value={form.dueDate}
                    onChange={(event) => setForm((current) => ({ ...current, dueDate: event.target.value }))}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                  />
                </div>
              </div>

              {/* Line items */}
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <label className="text-sm font-medium text-gray-700">Line items</label>
                  <button
                    type="button"
                    onClick={addLineItem}
                    className="flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-100"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add item
                  </button>
                </div>

                <div className="overflow-x-auto rounded-lg border border-gray-200">
                  <table className="min-w-full text-sm">
                    <thead className="bg-gray-50">
                      <tr>
                        <th className="px-3 py-2 text-left text-xs font-semibold text-gray-600">Description</th>
                        <th className="w-24 px-3 py-2 text-right text-xs font-semibold text-gray-600">Qty</th>
                        <th className="w-28 px-3 py-2 text-right text-xs font-semibold text-gray-600">Unit price</th>
                        <th className="w-28 px-3 py-2 text-right text-xs font-semibold text-gray-600">Total</th>
                        <th className="w-10 px-3 py-2" />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {form.lineItems.map((item, index) => (
                        <tr key={index}>
                          <td className="px-3 py-2">
                            <input
                              value={item.description}
                              onChange={(event) => updateLineItem(index, 'description', event.target.value)}
                              placeholder="Product or service"
                              className="w-full rounded border border-gray-300 px-2 py-1.5 text-sm focus:border-indigo-500 focus:outline-none"
                            />
                          </td>
                          <td className="px-3 py-2">
                            <input
                              type="number"
                              min="1"
                              value={item.quantity}
                              onChange={(event) => updateLineItem(index, 'quantity', event.target.value)}
                              className="w-full rounded border border-gray-300 px-2 py-1.5 text-right text-sm focus:border-indigo-500 focus:outline-none"
                            />
                          </td>
                          <td className="px-3 py-2">
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              value={item.unitPrice}
                              onChange={(event) => updateLineItem(index, 'unitPrice', event.target.value)}
                              className="w-full rounded border border-gray-300 px-2 py-1.5 text-right text-sm focus:border-indigo-500 focus:outline-none"
                            />
                          </td>
                          <td className="px-3 py-2 text-right font-medium text-gray-800">
                            {formatCurrency(item.quantity * item.unitPrice)}
                          </td>
                          <td className="px-3 py-2 text-center">
                            <button
                              type="button"
                              onClick={() => removeLineItem(index)}
                              disabled={form.lineItems.length === 1}
                              className="rounded p-1 text-gray-400 hover:bg-red-50 hover:text-red-500 disabled:cursor-not-allowed disabled:opacity-30"
                              title="Remove line"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Discount, tax, notes */}
              <div className="grid gap-4 md:grid-cols-2">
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

              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">Notes</label>
                <textarea
                  value={form.notes}
                  onChange={(event) => setForm((current) => ({ ...current, notes: event.target.value }))}
                  rows={3}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                  placeholder="Optional terms or remarks"
                />
              </div>

              {/* Totals summary */}
              <div className="rounded-xl bg-gray-50 p-4 text-sm">
                <div className="flex items-center justify-between py-1 text-gray-700">
                  <span>Subtotal</span>
                  <span className="font-medium">{formatCurrency(lineSubtotal)}</span>
                </div>
                <div className="flex items-center justify-between py-1 text-gray-700">
                  <span>Discount</span>
                  <span className="font-medium text-red-600">- {formatCurrency(Number(form.discountAmount))}</span>
                </div>
                <div className="flex items-center justify-between py-1 text-gray-700">
                  <span>Tax</span>
                  <span className="font-medium text-indigo-600">+ {formatCurrency(Number(form.taxAmount))}</span>
                </div>
                <div className="mt-1 flex items-center justify-between border-t border-gray-200 pt-2 text-base font-bold text-gray-900">
                  <span>Grand total</span>
                  <span>{formatCurrency(grandTotal)}</span>
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setModal(false)}
                  className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => void submitInvoice()}
                  disabled={saving}
                  className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {saving ? 'Saving...' : 'Save invoice'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-xl rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-gray-200 p-5">
              <div>
                <p className="text-sm font-medium uppercase tracking-wide text-indigo-600">Invoice</p>
                <h3 className="text-xl font-bold text-gray-900">{selected.invoiceNumber}</h3>
              </div>
              <button onClick={() => setSelected(null)} className="rounded-lg p-2 text-gray-500 hover:bg-gray-100">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-4 p-5 text-sm text-gray-700">
              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <p className="text-gray-500">Customer</p>
                  <p className="font-semibold text-gray-900">{renderCustomerName(selected)}</p>
                </div>
                <div>
                  <p className="text-gray-500">Status</p>
                  <span className={`inline-flex rounded-full px-2 py-1 text-xs font-medium ${statusStyles[selected.status]}`}>
                    {selected.status}
                  </span>
                </div>
                <div>
                  <p className="text-gray-500">Invoice date</p>
                  <p>{formatDate(selected.invoiceDate, 'PPP')}</p>
                </div>
                <div>
                  <p className="text-gray-500">Due date</p>
                  <p>{formatDate(selected.dueDate, 'PPP')}</p>
                </div>
              </div>

              <div className="rounded-xl border border-gray-200 bg-gray-50 p-4">
                <div className="flex items-center justify-between text-sm">
                  <span>Total</span>
                  <span className="font-semibold text-gray-900">{formatCurrency(Number(selected.totalAmount ?? 0))}</span>
                </div>
                <div className="mt-2 flex items-center justify-between text-sm">
                  <span>Paid</span>
                  <span className="font-semibold text-green-600">{formatCurrency(Number(selected.paidAmount ?? 0))}</span>
                </div>
                <div className="mt-2 flex items-center justify-between text-sm">
                  <span>Outstanding</span>
                  <span className="font-semibold text-red-600">{formatCurrency(Number(selected.balance ?? 0))}</span>
                </div>
              </div>

              {selected.notes && (
                <div className="rounded-lg border border-gray-200 p-3 text-gray-600">
                  <p className="mb-1 text-xs uppercase tracking-wide text-gray-500">Notes</p>
                  <p>{selected.notes}</p>
                </div>
              )}

              <div className="flex justify-end gap-3">
                {selected.status !== 'paid' && selected.status !== 'cancelled' && (
                  <button
                    onClick={async () => {
                      if (await markPaid(selected)) setSelected(null);
                    }}
                    className="inline-flex items-center gap-2 rounded-lg bg-green-600 px-3 py-2 text-sm font-medium text-white hover:bg-green-700"
                  >
                    <CheckCircle2 className="h-4 w-4" /> Record cash payment
                  </button>
                )}
                <button
                  onClick={() => void downloadPdf(selected)}
                  className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-3 py-2 text-sm font-medium text-white hover:bg-blue-700"
                >
                  <Download className="h-4 w-4" /> Download PDF
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

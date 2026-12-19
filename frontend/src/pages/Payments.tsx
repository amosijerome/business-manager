import { useCallback, useEffect, useMemo, useState } from 'react';
import { isAxiosError } from 'axios';
import { DollarSign, Plus, Search, X } from 'lucide-react';
import { useAuthStore } from '../store/authStore';
import { invoiceService } from '../services/invoice.service';
import { customerService } from '../services/customer.service';
import { paymentService, type PaymentRecord } from '../services/payment.service';
import type { Customer, Invoice } from '../types';
import { formatCurrency, formatDate } from '../utils/format';

const PAYMENT_METHODS = [
  { label: 'Cash', value: 'cash' },
  { label: 'M-Pesa', value: 'mobile_money' },
  { label: 'Bank Transfer', value: 'bank_transfer' },
  { label: 'Cheque', value: 'cheque' },
  { label: 'Credit Card', value: 'card' },
] as const;

const statusStyles: Record<PaymentRecord['status'], string> = {
  pending: 'bg-amber-100 text-amber-700',
  successful: 'bg-green-100 text-green-700',
  failed: 'bg-red-100 text-red-700',
  cancelled: 'bg-gray-200 text-gray-700',
};

const getDefaultForm = () => ({
  customerId: '',
  invoiceId: '',
  amount: 0,
  paymentDate: new Date().toISOString().slice(0, 10),
  method: 'cash' as (typeof PAYMENT_METHODS)[number]['value'],
  reference: '',
  notes: '',
});

function getErrorMessage(error: unknown): string {
  if (isAxiosError<{ message?: string; errors?: string[] }>(error)) {
    return error.response?.data?.errors?.join(', ') || error.response?.data?.message || 'The request failed. Please try again.';
  }
  return error instanceof Error ? error.message : 'The request failed. Please try again.';
}

export function Payments() {
  const user = useAuthStore((state) => state.user);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');
  const [methodFilter, setMethodFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [modal, setModal] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const [error, setError] = useState('');
  const [form, setForm] = useState(getDefaultForm());

  const loadPayments = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const result = await paymentService.getAll(
        page,
        10,
        statusFilter === 'all' ? undefined : statusFilter,
        methodFilter === 'all' ? undefined : methodFilter,
      );
      setPayments(result.data);
      setTotalPages(result.pagination.totalPages ?? result.pagination.pages ?? 1);
    } catch (requestError: unknown) {
      setError(getErrorMessage(requestError));
    } finally {
      setLoading(false);
    }
  }, [methodFilter, page, statusFilter]);

  useEffect(() => {
    void loadPayments();
  }, [loadPayments]);

  useEffect(() => {
    if (!user?.businessId) return;
    Promise.all([
      customerService.getAll(1, 100),
      invoiceService.getAll(1, 100),
    ])
      .then(([customerResult, invoiceResult]) => {
        setCustomers(customerResult.data);
        setInvoices(invoiceResult.data);
      })
      .catch((requestError: unknown) => {
        setError(getErrorMessage(requestError));
      });
  }, [user?.businessId]);

  const totals = useMemo(() => payments.reduce((summary, payment) => {
    const amount = Number(payment.amount ?? 0);
    summary.total += amount;
    summary.byMethod[payment.paymentMethod] = (summary.byMethod[payment.paymentMethod] || 0) + amount;
    return summary;
  }, { total: 0, byMethod: {} as Record<string, number> }), [payments]);

  const shown = payments.filter((payment) => {
    const customerName = payment.customer?.companyName || payment.customer?.fullName || '';
    const invoiceNumber = payment.invoice?.invoiceNumber || '';
    const paymentRef = payment.reference || payment.paymentNumber || '';
    const matchesSearch = !search ||
      customerName.toLowerCase().includes(search.toLowerCase()) ||
      invoiceNumber.toLowerCase().includes(search.toLowerCase()) ||
      paymentRef.toLowerCase().includes(search.toLowerCase());
    return matchesSearch;
  });

  const openNewPayment = () => {
    setForm(getDefaultForm());
    setReviewing(false);
    setError('');
    setModal(true);
  };

  const savePayment = async () => {
    if (!user?.businessId) {
      setError('Your account is not assigned to a business.');
      return;
    }

    const amount = Number(form.amount);
    const invoiceId = form.invoiceId ? Number(form.invoiceId) : undefined;
    const customerId = form.customerId ? Number(form.customerId) : undefined;

    if (!invoiceId && !customerId) {
      setError('Select a customer or an invoice before saving the payment.');
      return;
    }

    if (!Number.isFinite(amount) || amount <= 0) {
      setError('Amount must be greater than zero.');
      return;
    }

    if (!form.paymentDate || Number.isNaN(Date.parse(form.paymentDate))) {
      setError('Enter a valid payment date.');
      return;
    }

    if (form.reference.length > 100 || form.notes.length > 1000) {
      setError('Reference must be 100 characters or fewer and notes must be 1,000 characters or fewer.');
      return;
    }

    if (!reviewing) {
      setError('');
      setReviewing(true);
      return;
    }

    setSaving(true);
    setError('');

    try {
      await paymentService.create({
        businessId: user.businessId,
        branchId: user.branchId || 1,
        invoiceId,
        customerId,
        paymentDate: form.paymentDate,
        amount,
        paymentMethod: form.method,
        reference: form.reference.trim() || null,
        notes: form.notes.trim() || undefined,
      });

      setModal(false);
      setForm(getDefaultForm());
      setPage(1);
      await loadPayments();
    } catch (requestError: unknown) {
      setError(getErrorMessage(requestError));
    } finally {
      setSaving(false);
    }
  };

  const getCustomerName = (payment: PaymentRecord) => {
    if (!payment.customer) return 'Unknown customer';
    return payment.customer.companyName || payment.customer.fullName || 'Unknown customer';
  };

  const getMethodLabel = (value: string) => PAYMENT_METHODS.find((method) => method.value === value)?.label || value;
  const selectedCustomer = customers.find((customer) => String(customer.id) === form.customerId);
  const selectedInvoice = invoices.find((invoice) => String(invoice.id) === form.invoiceId);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Payments</h1>
          <p className="text-sm text-gray-500">{payments.length} payment records</p>
        </div>
        <button
          onClick={openNewPayment}
          className="flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
        >
          <Plus className="h-4 w-4" /> Record payment
        </button>
      </div>

      <div className="grid gap-4 md:grid-cols-4">
        <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
          <p className="text-sm text-gray-500">Total received</p>
          <p className="mt-2 text-2xl font-bold text-green-600">{formatCurrency(Number(totals.total || 0))}</p>
        </div>
        {PAYMENT_METHODS.slice(0, 3).map((method) => (
          <div key={method.value} className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
            <p className="text-sm text-gray-500">{method.label}</p>
            <p className="mt-2 text-2xl font-bold text-indigo-600">{formatCurrency(Number(totals.byMethod[method.value] || 0))}</p>
          </div>
        ))}
      </div>

      <div className="flex flex-col gap-3 rounded-xl border border-gray-200 bg-white p-4 shadow-sm md:flex-row">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search payment reference, customer, or invoice"
            className="w-full rounded-lg border border-gray-300 py-2 pl-9 pr-4 text-sm focus:border-indigo-500 focus:outline-none"
          />
        </div>
        <select
          value={methodFilter}
          onChange={(event) => {
            setMethodFilter(event.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
        >
          <option value="all">All methods</option>
          {PAYMENT_METHODS.map((method) => (
            <option key={method.value} value={method.value}>{method.label}</option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(event) => {
            setStatusFilter(event.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
        >
          <option value="all">All statuses</option>
          <option value="pending">Pending</option>
          <option value="successful">Successful</option>
          <option value="failed">Failed</option>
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
                {['Reference', 'Customer', 'Amount', 'Method', 'Invoice', 'Date', 'Status', 'Notes'].map((heading) => (
                  <th key={heading} className="px-4 py-3 text-left font-semibold text-gray-600">{heading}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-gray-500">Loading payments...</td>
                </tr>
              ) : shown.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-gray-500">No payments match the current filter.</td>
                </tr>
              ) : (
                shown.map((payment) => (
                  <tr key={payment.id} className="hover:bg-gray-50">
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-indigo-600">
                      {payment.paymentNumber || payment.reference || 'PAY-NEW'}
                    </td>
                    <td className="px-4 py-3 font-medium text-gray-900">{getCustomerName(payment)}</td>
                    <td className="px-4 py-3 font-semibold text-green-700">{formatCurrency(Number(payment.amount ?? 0))}</td>
                    <td className="px-4 py-3">
                      <span className="rounded-full bg-blue-50 px-2 py-1 text-xs font-medium text-blue-700">
                        {getMethodLabel(payment.paymentMethod)}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-indigo-600">{payment.invoice?.invoiceNumber || '—'}</td>
                    <td className="px-4 py-3 text-gray-600">{formatDate(payment.paymentDate, 'PPP')}</td>
                    <td className="px-4 py-3">
                      <span className={`rounded-full px-2 py-1 text-xs font-medium ${statusStyles[payment.status]}`}>
                        {payment.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-gray-500">{payment.notes || '—'}</td>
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
          <div className="w-full max-w-xl rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-gray-200 p-5">
              <div className="flex items-center gap-2">
                <DollarSign className="h-5 w-5 text-green-600" />
                <h2 className="text-lg font-bold text-gray-900">Record payment</h2>
              </div>
              <button onClick={() => setModal(false)} className="rounded-lg p-2 text-gray-500 hover:bg-gray-100">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-4 p-5">
              {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
              {reviewing ? (
                <div className="rounded-lg border border-gray-200 bg-gray-50 p-4" aria-label="Payment details to verify">
                  <h3 className="font-semibold text-gray-900">Review payment details</h3>
                  <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
                    <dt className="text-gray-500">Customer</dt>
                    <dd className="text-right font-medium text-gray-900">{selectedCustomer?.companyName || selectedCustomer?.fullName || (selectedInvoice ? 'Customer on invoice' : 'Not selected')}</dd>
                    <dt className="text-gray-500">Invoice</dt>
                    <dd className="text-right font-medium text-gray-900">{selectedInvoice?.invoiceNumber || 'None'}</dd>
                    <dt className="text-gray-500">Amount</dt>
                    <dd className="text-right font-semibold text-gray-900">{formatCurrency(Number(form.amount))}</dd>
                    <dt className="text-gray-500">Payment date</dt>
                    <dd className="text-right font-medium text-gray-900">{form.paymentDate}</dd>
                    <dt className="text-gray-500">Method</dt>
                    <dd className="text-right font-medium text-gray-900">{getMethodLabel(form.method)}</dd>
                    <dt className="text-gray-500">Reference</dt>
                    <dd className="break-all text-right font-medium text-gray-900">{form.reference.trim() || 'None'}</dd>
                  </dl>
                  {form.notes.trim() && <p className="mt-3 border-t border-gray-200 pt-3 text-sm text-gray-600">{form.notes.trim()}</p>}
                </div>
              ) : (
                <>
              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">Customer</label>
                  <select
                    value={form.customerId}
                    onChange={(event) => setForm((current) => ({ ...current, customerId: event.target.value, invoiceId: event.target.value ? current.invoiceId : '' }))}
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
                  <label className="mb-1 block text-sm font-medium text-gray-700">Invoice</label>
                  <select
                    value={form.invoiceId}
                    onChange={(event) => setForm((current) => ({ ...current, invoiceId: event.target.value }))}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                  >
                    <option value="">No invoice selected</option>
                    {invoices.map((invoice) => (
                      <option key={invoice.id} value={invoice.id}>{invoice.invoiceNumber}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">Amount</label>
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={form.amount}
                    onChange={(event) => setForm((current) => ({ ...current, amount: Number(event.target.value) }))}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">Payment date</label>
                  <input
                    type="date"
                    value={form.paymentDate}
                    onChange={(event) => setForm((current) => ({ ...current, paymentDate: event.target.value }))}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">Method</label>
                  <select
                    value={form.method}
                    onChange={(event) => setForm((current) => ({ ...current, method: event.target.value as typeof current.method }))}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                  >
                    {PAYMENT_METHODS.map((method) => (
                      <option key={method.value} value={method.value}>{method.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">Reference</label>
                  <input
                    value={form.reference}
                    onChange={(event) => setForm((current) => ({ ...current, reference: event.target.value }))}
                    placeholder="Receipt/RRN"
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">Notes</label>
                <textarea
                  rows={3}
                  maxLength={1000}
                  value={form.notes}
                  onChange={(event) => setForm((current) => ({ ...current, notes: event.target.value }))}
                  placeholder="Optional note"
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>
                </>
              )}

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setModal(false)}
                  className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100"
                >
                  Cancel
                </button>
                {reviewing && (
                  <button
                    type="button"
                    onClick={() => setReviewing(false)}
                    className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100"
                  >
                    Edit details
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void savePayment()}
                  disabled={saving}
                  className="rounded-lg bg-green-600 px-4 py-2 text-sm font-medium text-white hover:bg-green-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {saving ? 'Saving...' : reviewing ? 'Confirm payment' : 'Review payment'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

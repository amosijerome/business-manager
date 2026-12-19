import { useCallback, useEffect, useMemo, useState } from 'react';
import { isAxiosError } from 'axios';
import { BadgeCheck, CalendarDays, Check, ClipboardList, Clock3, FileText, Plus, Search, X } from 'lucide-react';
import { useAuthStore } from '../store/authStore';
import { productService } from '../services/product.service';
import { purchaseRequisitionService } from '../services/purchaseRequisition.service';
import { supplierService } from '../services/supplier.service';
import type { Product, Supplier } from '../types';
import type { PurchaseRequisition, RequisitionStatus, SupplierQuote } from '../services/purchaseRequisition.service';
import { formatCurrency, getBusinessCurrency } from '../utils/format';

type RequestItemForm = { productId: string; quantity: string };
type QuoteItemForm = { productId: number; quantity: number; unitPrice: string; name: string };

const statusStyles: Record<RequisitionStatus, string> = {
  pending: 'bg-amber-50 text-amber-700 ring-amber-200',
  approved: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  rejected: 'bg-rose-50 text-rose-700 ring-rose-200',
  converted: 'bg-indigo-50 text-indigo-700 ring-indigo-200',
};

const currency = (amount: number | string | null | undefined) =>
  formatCurrency(Number(amount ?? 0) || 0, getBusinessCurrency());

const dateLabel = (date?: string | null) => date
  ? new Date(date).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
  : 'Not set';

function errorMessage(error: unknown) {
  if (isAxiosError<{ message?: string; errors?: string[] }>(error)) {
    return error.response?.data?.errors?.join(', ') || error.response?.data?.message || 'The request could not be completed. Please try again.';
  }
  return error instanceof Error ? error.message : 'The request could not be completed. Please try again.';
}

function StatusBadge({ status }: { status: RequisitionStatus }) {
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold capitalize ring-1 ring-inset ${statusStyles[status]}`}>{status}</span>;
}

export function PurchaseRequisitions() {
  const user = useAuthStore((state) => state.user);
  const permissions = user?.permissions ?? [];
  const canCreate = permissions.includes('purchase.create');
  const canApprove = permissions.includes('purchase.approve');
  const [requests, setRequests] = useState<PurchaseRequisition[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [statusFilter, setStatusFilter] = useState<'all' | RequisitionStatus>('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [detail, setDetail] = useState<PurchaseRequisition | null>(null);
  const [form, setForm] = useState({ requiredDate: '', notes: '', items: [{ productId: '', quantity: '1' }] as RequestItemForm[] });
  const [approvalNote, setApprovalNote] = useState('');
  const [rejectionReason, setRejectionReason] = useState('');
  const [quotes, setQuotes] = useState<SupplierQuote[]>([]);
  const [bestQuoteId, setBestQuoteId] = useState<number | null>(null);
  const [quotesLoading, setQuotesLoading] = useState(false);
  const [quoteOpen, setQuoteOpen] = useState(false);
  const [quoteForm, setQuoteForm] = useState({ supplierId: '', validUntil: '', notes: '', items: [] as QuoteItemForm[] });

  const loadRequests = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const result = await purchaseRequisitionService.getAll(1, 100, statusFilter === 'all' ? undefined : statusFilter, search);
      setRequests(result.data);
    } catch (requestError) {
      setError(errorMessage(requestError));
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter]);

  useEffect(() => { void loadRequests(); }, [loadRequests]);

  useEffect(() => {
    if (!canCreate) return;
    void Promise.all([
      productService.getAll(1, 200).then((result) => setProducts(result.data.filter((product) => product.status === 'active'))),
      supplierService.getAll(1, 200, undefined, 'active').then((result) => setSuppliers(result.data)),
    ]).catch((requestError: unknown) => setError(errorMessage(requestError)));
  }, [canCreate]);

  const totals = useMemo(() => requests.reduce((result, request) => {
    result.count += 1;
    result[request.status] += 1;
    return result;
  }, { count: 0, pending: 0, approved: 0, rejected: 0, converted: 0 }), [requests]);

  const addRequestItem = () => setForm((current) => ({ ...current, items: [...current.items, { productId: '', quantity: '1' }] }));
  const updateRequestItem = (index: number, field: keyof RequestItemForm, value: string) => setForm((current) => ({
    ...current,
    items: current.items.map((item, itemIndex) => itemIndex === index ? { ...item, [field]: value } : item),
  }));
  const removeRequestItem = (index: number) => setForm((current) => ({
    ...current,
    items: current.items.length > 1 ? current.items.filter((_, itemIndex) => itemIndex !== index) : current.items,
  }));

  const saveRequest = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const items = form.items.map((item) => ({ productId: Number(item.productId), quantity: Number(item.quantity) }));
    if (items.some((item) => !item.productId || !Number.isInteger(item.quantity) || item.quantity < 1)) {
      setError('Choose a product and enter a whole-number quantity for every line.');
      return;
    }
    if (new Set(items.map((item) => item.productId)).size !== items.length) {
      setError('Each product can appear only once. Update the quantity on its existing line.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await purchaseRequisitionService.create({
        requiredDate: form.requiredDate || undefined,
        notes: form.notes.trim() || undefined,
        items,
      });
      setCreateOpen(false);
      setForm({ requiredDate: '', notes: '', items: [{ productId: '', quantity: '1' }] });
      setNotice('Purchase request submitted for approval.');
      await loadRequests();
    } catch (requestError) {
      setError(errorMessage(requestError));
    } finally {
      setSaving(false);
    }
  };

  const openDetails = async (request: PurchaseRequisition) => {
    setDetail(request);
    setQuotes([]);
    setBestQuoteId(null);
    setApprovalNote('');
    setRejectionReason('');
    setNotice('');
    setQuotesLoading(true);
    try {
      const comparison = await purchaseRequisitionService.compareQuotes(request.id);
      setQuotes(comparison.rankings ?? []);
      setBestQuoteId(comparison.bestQuote?.id ?? null);
    } catch {
      setQuotes([]);
    } finally {
      setQuotesLoading(false);
    }
  };

  const refreshQuoteComparison = async (requestId: number) => {
    setQuotesLoading(true);
    try {
      const comparison = await purchaseRequisitionService.compareQuotes(requestId);
      setQuotes(comparison.rankings ?? []);
      setBestQuoteId(comparison.bestQuote?.id ?? null);
    } catch (requestError) {
      setError(errorMessage(requestError));
    } finally {
      setQuotesLoading(false);
    }
  };

  const decide = async (decision: 'approve' | 'reject') => {
    if (!detail) return;
    if (decision === 'reject' && !rejectionReason.trim()) {
      setError('Add a reason before rejecting this request.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const updated = decision === 'approve'
        ? await purchaseRequisitionService.approve(detail.id, approvalNote.trim() || undefined)
        : await purchaseRequisitionService.reject(detail.id, rejectionReason.trim());
      setDetail(updated);
      setNotice(decision === 'approve' ? 'Request approved.' : 'Request rejected with reason recorded.');
      await loadRequests();
    } catch (requestError) {
      setError(errorMessage(requestError));
    } finally {
      setSaving(false);
    }
  };

  const openQuoteForm = () => {
    if (!detail) return;
    setQuoteForm({
      supplierId: '',
      validUntil: '',
      notes: '',
      items: detail.items.map((item) => ({ productId: item.productId, quantity: item.quantity, unitPrice: '', name: item.product?.name ?? `Product ${item.productId}` })),
    });
    setQuoteOpen(true);
  };

  const saveQuote = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!detail || !quoteForm.supplierId || quoteForm.items.some((item) => !Number.isFinite(Number(item.unitPrice)) || Number(item.unitPrice) <= 0)) {
      setError('Choose a supplier and enter a positive unit price for every item.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await purchaseRequisitionService.createQuote(detail.id, {
        supplierId: Number(quoteForm.supplierId),
        validUntil: quoteForm.validUntil || undefined,
        notes: quoteForm.notes.trim() || undefined,
        items: quoteForm.items.map(({ productId, quantity, unitPrice }) => ({ productId, quantity, unitPrice: Number(unitPrice) })),
      });
      setQuoteOpen(false);
      setNotice('Supplier quote recorded. Compare the available quotes below.');
      await refreshQuoteComparison(detail.id);
    } catch (requestError) {
      setError(errorMessage(requestError));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm font-medium text-indigo-600">Procurement</p>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">Purchase requisitions</h1>
          <p className="mt-1 text-sm text-slate-500">Request stock, collect supplier pricing, and keep approvals traceable.</p>
        </div>
        {canCreate && <button onClick={() => { setError(''); setCreateOpen(true); }} className="inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700">
          <Plus className="h-4 w-4" /> New request
        </button>}
      </div>

      {error && <div role="alert" className="flex items-start justify-between gap-4 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"><span>{error}</span><button aria-label="Dismiss error" onClick={() => setError('')}><X className="h-4 w-4" /></button></div>}
      {notice && <div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{notice}</div>}

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {[
          { label: 'Requests shown', value: totals.count, icon: <ClipboardList className="h-4 w-4" />, tone: 'text-slate-700 bg-slate-100' },
          { label: 'Awaiting approval', value: totals.pending, icon: <Clock3 className="h-4 w-4" />, tone: 'text-amber-700 bg-amber-100' },
          { label: 'Approved', value: totals.approved, icon: <BadgeCheck className="h-4 w-4" />, tone: 'text-emerald-700 bg-emerald-100' },
          { label: 'Converted to order', value: totals.converted, icon: <Check className="h-4 w-4" />, tone: 'text-indigo-700 bg-indigo-100' },
        ].map((card) => <div key={card.label} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-sm text-slate-500"><span>{card.label}</span><span className={`rounded-lg p-2 ${card.tone}`}>{card.icon}</span></div>
          <p className="mt-3 text-2xl font-bold text-slate-900">{card.value}</p>
        </div>)}
      </div>

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative min-w-0 flex-1 sm:max-w-sm">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input aria-label="Search requisitions" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search request, requester, or note" className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100" />
          </div>
          <select aria-label="Filter requisitions by status" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as 'all' | RequisitionStatus)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-700 outline-none focus:border-indigo-500">
            <option value="all">All statuses</option><option value="pending">Pending</option><option value="approved">Approved</option><option value="rejected">Rejected</option><option value="converted">Converted</option>
          </select>
        </div>
        {loading ? <p className="p-12 text-center text-sm text-slate-500">Loading purchase requests…</p> : requests.length === 0 ? <div className="p-12 text-center">
          <ClipboardList className="mx-auto h-8 w-8 text-slate-300" />
          <p className="mt-3 font-medium text-slate-800">No purchase requests found</p>
          <p className="mt-1 text-sm text-slate-500">Create a request to start the approval and supplier quote process.</p>
        </div> : <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500"><tr>
              <th className="px-5 py-3 font-semibold">Request</th><th className="px-5 py-3 font-semibold">Requested by</th><th className="px-5 py-3 font-semibold">Line items</th><th className="px-5 py-3 font-semibold">Required by</th><th className="px-5 py-3 font-semibold">Status</th><th className="px-5 py-3 text-right font-semibold">Details</th>
            </tr></thead>
            <tbody className="divide-y divide-slate-100">
              {requests.map((request) => <tr key={request.id} className="hover:bg-slate-50/70">
                <td className="px-5 py-4"><p className="font-semibold text-slate-900">{request.requisitionNumber}</p><p className="mt-1 text-xs text-slate-500">Created {dateLabel(request.createdAt)}</p></td>
                <td className="px-5 py-4 text-slate-700">{request.user?.fullName ?? '—'}</td>
                <td className="px-5 py-4 text-slate-700">{request.items.length} {request.items.length === 1 ? 'item' : 'items'}</td>
                <td className="px-5 py-4 text-slate-700">{dateLabel(request.requiredDate)}</td>
                <td className="px-5 py-4"><StatusBadge status={request.status} /></td>
                <td className="px-5 py-4 text-right"><button onClick={() => void openDetails(request)} className="rounded-md px-3 py-1.5 font-semibold text-indigo-600 hover:bg-indigo-50">Review</button></td>
              </tr>)}
            </tbody>
          </table>
        </div>}
      </section>

      {createOpen && <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) setCreateOpen(false); }}>
        <form onSubmit={(event) => void saveRequest(event)} className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white shadow-2xl">
          <div className="flex items-start justify-between border-b border-slate-200 px-6 py-5"><div><h2 className="text-lg font-bold text-slate-900">New purchase request</h2><p className="mt-1 text-sm text-slate-500">Requests start in pending status and are scoped to your branch.</p></div><button type="button" onClick={() => setCreateOpen(false)} className="rounded-md p-1 text-slate-400 hover:bg-slate-100" aria-label="Close"><X className="h-5 w-5" /></button></div>
          <div className="space-y-5 px-6 py-5">
            <div className="grid gap-4 sm:grid-cols-2"><label className="text-sm font-medium text-slate-700">Required by <span className="font-normal text-slate-400">(optional)</span><input type="date" value={form.requiredDate} onChange={(event) => setForm({ ...form, requiredDate: event.target.value })} min={new Date().toISOString().slice(0, 10)} className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 font-normal outline-none focus:border-indigo-500" /></label>
              <label className="text-sm font-medium text-slate-700">Business notes <span className="font-normal text-slate-400">(optional)</span><input value={form.notes} onChange={(event) => setForm({ ...form, notes: event.target.value })} maxLength={1000} placeholder="Reason, project, or budget reference" className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 font-normal outline-none focus:border-indigo-500" /></label></div>
            <div><div className="mb-2 flex items-center justify-between"><h3 className="text-sm font-semibold text-slate-800">Requested items</h3><button type="button" onClick={addRequestItem} className="text-sm font-semibold text-indigo-600 hover:text-indigo-800">Add item</button></div>
              <div className="space-y-3">{form.items.map((item, index) => <div key={index} className="grid grid-cols-[1fr_110px_36px] items-end gap-3 rounded-lg border border-slate-200 p-3">
                <label className="min-w-0 text-xs font-semibold text-slate-600">Product<select required value={item.productId} onChange={(event) => updateRequestItem(index, 'productId', event.target.value)} className="mt-1 block w-full rounded-md border border-slate-300 px-2.5 py-2 text-sm font-normal text-slate-800"><option value="">Select a product</option>{products.map((product) => <option key={product.id} value={product.id} disabled={form.items.some((other, otherIndex) => otherIndex !== index && Number(other.productId) === product.id)}>{product.name} · {product.sku || product.productCode}</option>)}</select></label>
                <label className="text-xs font-semibold text-slate-600">Quantity<input required type="number" min="1" step="1" value={item.quantity} onChange={(event) => updateRequestItem(index, 'quantity', event.target.value)} className="mt-1 block w-full rounded-md border border-slate-300 px-2.5 py-2 text-sm font-normal text-slate-800" /></label>
                <button type="button" disabled={form.items.length === 1} onClick={() => removeRequestItem(index)} className="mb-0.5 rounded-md p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-30" aria-label="Remove item"><X className="h-4 w-4" /></button>
              </div>)}</div>
              {products.length === 0 && <p className="mt-2 text-xs text-amber-700">No active products are available for requests.</p>}
            </div>
          </div>
          <div className="flex justify-end gap-3 border-t border-slate-200 px-6 py-4"><button type="button" onClick={() => setCreateOpen(false)} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">Cancel</button><button disabled={saving || products.length === 0} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50">{saving ? 'Submitting…' : 'Submit request'}</button></div>
        </form>
      </div>}

      {detail && <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/50 p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) setDetail(null); }}>
        <div className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white shadow-2xl">
          <div className="flex items-start justify-between border-b border-slate-200 px-6 py-5"><div><div className="flex flex-wrap items-center gap-3"><h2 className="text-lg font-bold text-slate-900">{detail.requisitionNumber}</h2><StatusBadge status={detail.status} /></div><p className="mt-1 text-sm text-slate-500">Requested by {detail.user?.fullName ?? '—'} on {dateLabel(detail.createdAt)}</p></div><button onClick={() => setDetail(null)} className="rounded-md p-1 text-slate-400 hover:bg-slate-100" aria-label="Close details"><X className="h-5 w-5" /></button></div>
          <div className="space-y-6 px-6 py-5">
            {notice && <p role="status" className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{notice}</p>}
            <div className="grid gap-4 sm:grid-cols-2"><div className="rounded-lg bg-slate-50 p-3"><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Required by</p><p className="mt-1 flex items-center gap-2 text-sm font-medium text-slate-800"><CalendarDays className="h-4 w-4 text-slate-400" />{dateLabel(detail.requiredDate)}</p></div><div className="rounded-lg bg-slate-50 p-3"><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Approval</p><p className="mt-1 text-sm font-medium text-slate-800">{detail.approver?.fullName ?? (detail.status === 'pending' ? 'Awaiting reviewer' : 'No approver recorded')}</p></div></div>
            <div><h3 className="mb-2 text-sm font-semibold text-slate-800">Items</h3><div className="overflow-x-auto rounded-lg border border-slate-200"><table className="w-full text-sm"><thead className="bg-slate-50 text-left text-xs text-slate-500"><tr><th className="px-4 py-2.5">Product</th><th className="px-4 py-2.5">SKU</th><th className="px-4 py-2.5 text-right">Quantity</th></tr></thead><tbody className="divide-y divide-slate-100">{detail.items.map((item) => <tr key={item.id}><td className="px-4 py-3 font-medium text-slate-800">{item.product?.name ?? `Product ${item.productId}`}</td><td className="px-4 py-3 text-slate-500">{item.product?.sku || '—'}</td><td className="px-4 py-3 text-right text-slate-700">{item.quantity}</td></tr>)}</tbody></table></div></div>
            {detail.notes && <div className="rounded-lg border border-slate-200 p-3"><p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-500"><FileText className="h-3.5 w-3.5" /> Notes and decision history</p><p className="mt-2 whitespace-pre-wrap text-sm text-slate-700">{detail.notes}</p></div>}

            <div><div className="mb-3 flex flex-wrap items-center justify-between gap-3"><div><h3 className="text-sm font-semibold text-slate-800">Supplier quote comparison</h3><p className="mt-0.5 text-xs text-slate-500">Quotes are ranked by total amount. Validate delivery and terms before award.</p></div>{canCreate && suppliers.length > 0 && <button onClick={openQuoteForm} className="rounded-lg border border-indigo-200 px-3 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-50">Record quote</button>}</div>
              {quotesLoading ? <p className="py-4 text-center text-sm text-slate-500">Loading quotes…</p> : quotes.length === 0 ? <p className="rounded-lg border border-dashed border-slate-300 p-5 text-center text-sm text-slate-500">No supplier quotes have been recorded.</p> : <div className="space-y-2">{quotes.map((quote) => <div key={quote.id} className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3 ${quote.id === bestQuoteId ? 'border-emerald-300 bg-emerald-50/60' : 'border-slate-200'}`}><div className="flex items-center gap-3"><span className={`flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold ${quote.rank === 1 ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>#{quote.rank}</span><div><p className="text-sm font-semibold text-slate-800">{quote.supplier?.name ?? 'Supplier'} {quote.id === bestQuoteId && <span className="ml-1 text-xs font-medium text-emerald-700">Lowest quote</span>}</p><p className="text-xs text-slate-500">{quote.quoteNumber} · valid until {dateLabel(quote.validUntil)}</p></div></div><p className="text-sm font-bold text-slate-900">{currency(quote.totalAmount)}</p></div>)}</div>}
            </div>

            {canApprove && detail.status === 'pending' && <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-4"><h3 className="text-sm font-semibold text-slate-800">Approval decision</h3><label className="mt-3 block text-xs font-semibold text-slate-600">Approval note <span className="font-normal text-slate-400">(optional)</span><input value={approvalNote} onChange={(event) => setApprovalNote(event.target.value)} maxLength={500} placeholder="Add a decision note" className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal outline-none focus:border-indigo-500" /></label>
              <div className="mt-3 flex flex-wrap items-end gap-3"><div className="min-w-[220px] flex-1"><label className="block text-xs font-semibold text-slate-600">Rejection reason <span className="font-normal text-slate-400">(required to reject)</span><input value={rejectionReason} onChange={(event) => setRejectionReason(event.target.value)} maxLength={500} placeholder="Explain what needs to change" className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal outline-none focus:border-rose-500" /></label></div><button disabled={saving} onClick={() => void decide('reject')} className="rounded-lg border border-rose-300 bg-white px-4 py-2 text-sm font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50">Reject</button><button disabled={saving} onClick={() => void decide('approve')} className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"><Check className="h-4 w-4" /> Approve</button></div>
            </div>}
          </div>
        </div>
      </div>}

      {quoteOpen && detail && <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/50 p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) setQuoteOpen(false); }}>
        <form onSubmit={(event) => void saveQuote(event)} className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white shadow-2xl">
          <div className="flex items-start justify-between border-b border-slate-200 px-5 py-4"><div><h2 className="font-bold text-slate-900">Record supplier quote</h2><p className="mt-1 text-xs text-slate-500">Enter the quoted unit price for each requested item.</p></div><button type="button" onClick={() => setQuoteOpen(false)} aria-label="Close quote form" className="text-slate-400"><X className="h-5 w-5" /></button></div>
          <div className="space-y-4 px-5 py-4"><label className="block text-sm font-medium text-slate-700">Supplier<select required value={quoteForm.supplierId} onChange={(event) => setQuoteForm({ ...quoteForm, supplierId: event.target.value })} className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-indigo-500"><option value="">Choose supplier</option>{suppliers.map((supplier) => <option key={supplier.id} value={supplier.id}>{supplier.name}</option>)}</select></label>
            <label className="block text-sm font-medium text-slate-700">Quote valid until <span className="font-normal text-slate-400">(optional)</span><input type="date" min={new Date().toISOString().slice(0, 10)} value={quoteForm.validUntil} onChange={(event) => setQuoteForm({ ...quoteForm, validUntil: event.target.value })} className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-indigo-500" /></label>
            <div className="space-y-2">{quoteForm.items.map((item, index) => <div key={item.productId} className="grid grid-cols-[1fr_130px] items-center gap-3 rounded-lg bg-slate-50 p-3"><div><p className="text-sm font-medium text-slate-800">{item.name}</p><p className="text-xs text-slate-500">Quantity: {item.quantity}</p></div><label className="text-xs font-semibold text-slate-600">Unit price<input required type="number" min="0.01" step="0.01" value={item.unitPrice} onChange={(event) => setQuoteForm((current) => ({ ...current, items: current.items.map((line, lineIndex) => lineIndex === index ? { ...line, unitPrice: event.target.value } : line) }))} className="mt-1 block w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-sm font-normal" /></label></div>)}</div>
            <label className="block text-sm font-medium text-slate-700">Quote notes <span className="font-normal text-slate-400">(optional)</span><textarea rows={2} value={quoteForm.notes} maxLength={500} onChange={(event) => setQuoteForm({ ...quoteForm, notes: event.target.value })} placeholder="Delivery, warranty, or payment terms" className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-500" /></label>
            <p className="rounded-lg bg-indigo-50 px-3 py-2 text-sm text-indigo-800">Quoted total: <strong>{currency(quoteForm.items.reduce((sum, item) => sum + item.quantity * (Number(item.unitPrice) || 0), 0))}</strong></p>
          </div>
          <div className="flex justify-end gap-2 border-t border-slate-200 px-5 py-4"><button type="button" onClick={() => setQuoteOpen(false)} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700">Cancel</button><button disabled={saving} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{saving ? 'Saving…' : 'Save quote'}</button></div>
        </form>
      </div>}
    </div>
  );
}

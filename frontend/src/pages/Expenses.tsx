import { useCallback, useEffect, useState } from 'react';
import { isAxiosError } from 'axios';
import { DollarSign, Edit, Plus, Search, Trash2, X } from 'lucide-react';
import { useAuthStore } from '../store/authStore';
import { expenseService, type ExpenseRecord, type ExpenseSummary } from '../services/expense.service';
import type { ExpenseCategory } from '../types';
import { formatCurrency, formatDate } from '../utils/format';

const PAYMENT_METHODS = ['cash', 'mobile_money', 'bank_transfer', 'cheque', 'card'];

const EMPTY_FORM = {
  categoryId: '',
  description: '',
  amount: 0,
  expenseDate: new Date().toISOString().slice(0, 10),
  paymentMethod: 'cash',
  notes: '',
};

const statusStyles: Record<ExpenseRecord['approvalStatus'], string> = {
  pending: 'bg-amber-100 text-amber-700',
  approved: 'bg-green-100 text-green-700',
  rejected: 'bg-red-100 text-red-700',
};

function getErrorMessage(error: unknown): string {
  if (isAxiosError<{ message?: string; errors?: Record<string, string[]> }>(error)) {
    const validationMessage = Object.values(error.response?.data?.errors ?? {}).flat().join(', ');
    return validationMessage || error.response?.data?.message || 'The request failed. Please try again.';
  }
  return error instanceof Error ? error.message : 'The request failed. Please try again.';
}

export function Expenses() {
  const user = useAuthStore((state) => state.user);
  const permissions = user?.permissions ?? [];
  const canCreate = permissions.includes('expenses.create');
  const canUpdate = permissions.includes('expenses.update');
  const canDelete = permissions.includes('expenses.delete');
  const canApprove = permissions.includes('expenses.approve');
  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);
  const [categories, setCategories] = useState<ExpenseCategory[]>([]);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [catFilter, setCatFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [summary, setSummary] = useState<ExpenseSummary>({
    totalCount: 0,
    totalAmount: 0,
    approvedAmount: 0,
    pendingAmount: 0,
    rejectedAmount: 0,
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [modal, setModal] = useState(false);
  const [editing, setEditing] = useState<ExpenseRecord | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);

  const loadCategories = useCallback(async () => {
    if (!user?.businessId) return;
    try {
      const result = await expenseService.getCategories(user.businessId);
      setCategories(result.filter((category) => category.status === 'active'));
    } catch (requestError: unknown) {
      setError(getErrorMessage(requestError));
    }
  }, [user?.businessId]);

  const loadExpenses = useCallback(async () => {
    if (!user?.businessId) {
      setExpenses([]);
      setSummary({ totalCount: 0, totalAmount: 0, approvedAmount: 0, pendingAmount: 0, rejectedAmount: 0 });
      setLoading(false);
      return;
    }

    setLoading(true);
    setError('');
    try {
      const categoryId = catFilter === 'all' ? undefined : Number(catFilter);
      const result = await expenseService.getAll(page, 10, statusFilter === 'all' ? undefined : statusFilter, categoryId, debouncedSearch);
      setExpenses(result.data);
      setSummary(result.summary);
      setTotalPages(result.pagination.totalPages ?? result.pagination.pages ?? 1);
    } catch (requestError: unknown) {
      setError(getErrorMessage(requestError));
    } finally {
      setLoading(false);
    }
  }, [catFilter, debouncedSearch, page, statusFilter, user?.businessId]);

  useEffect(() => {
    void loadCategories();
  }, [loadCategories]);

  useEffect(() => {
    void loadExpenses();
  }, [loadExpenses]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(search.trim());
      setPage(1);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [search]);

  const shown = expenses;

  const openAdd = () => {
    setEditing(null);
    setForm({
      ...EMPTY_FORM,
      categoryId: categories[0]?.id ? String(categories[0].id) : '',
    });
    setError('');
    setModal(true);
  };

  const openEdit = (expense: ExpenseRecord) => {
    setEditing(expense);
    setForm({
      categoryId: String(expense.categoryId ?? ''),
      description: expense.description,
      amount: Number(expense.amount || 0),
      expenseDate: expense.expenseDate ? expense.expenseDate.slice(0, 10) : new Date().toISOString().slice(0, 10),
      paymentMethod: expense.paymentMethod || 'cash',
      notes: expense.notes || '',
    });
    setError('');
    setModal(true);
  };

  const saveExpense = async () => {
    if (!user?.businessId) {
      setError('Your account is not assigned to a business.');
      return;
    }

    if (!user?.branchId) {
      setError('Your account needs a branch before creating an expense.');
      return;
    }

    if (!form.categoryId || !form.description.trim()) {
      setError('Select a category and enter a valid expense description.');
      return;
    }

    const amount = Number(form.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      setError('Expense amount must be greater than zero.');
      return;
    }

    setSaving(true);
    setError('');

    try {
      const payload = {
        businessId: user.businessId,
        branchId: user.branchId,
        categoryId: Number(form.categoryId),
        description: form.description.trim(),
        amount,
        expenseDate: form.expenseDate,
        paymentMethod: form.paymentMethod || null,
        notes: form.notes.trim() || null,
      };

      if (editing) {
        await expenseService.update(editing.id, payload);
      } else {
        await expenseService.create(payload);
      }

      setModal(false);
      setForm(EMPTY_FORM);
      setPage(1);
      await loadExpenses();
    } catch (requestError: unknown) {
      setError(getErrorMessage(requestError));
    } finally {
      setSaving(false);
    }
  };

  const deleteExpense = async (id: number) => {
    if (!window.confirm('Delete this expense record?')) return;
    try {
      await expenseService.delete(id);
      await loadExpenses();
    } catch (requestError: unknown) {
      setError(getErrorMessage(requestError));
    }
  };

  const approveExpense = async (id: number) => {
    try {
      await expenseService.approve(id, 'Approved from the expense dashboard');
      await loadExpenses();
    } catch (requestError: unknown) {
      setError(getErrorMessage(requestError));
    }
  };

  const rejectExpense = async (id: number) => {
    const reason = window.prompt('Enter rejection reason');
    if (!reason || !reason.trim()) return;
    try {
      await expenseService.reject(id, reason.trim());
      await loadExpenses();
    } catch (requestError: unknown) {
      setError(getErrorMessage(requestError));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Expenses</h1>
          <p className="text-sm text-gray-500">{summary.totalCount} expense records matching the filters</p>
        </div>
        {canCreate && <button
          onClick={openAdd}
          className="flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
        >
          <Plus className="h-4 w-4" /> Add expense
        </button>}
      </div>

      <div className="grid gap-4 md:grid-cols-4">
        {[
          { label: 'Total amount', value: formatCurrency(summary.totalAmount, user?.currency), tone: 'text-gray-900' },
          { label: 'Approved', value: formatCurrency(summary.approvedAmount, user?.currency), tone: 'text-green-600' },
          { label: 'Pending', value: formatCurrency(summary.pendingAmount, user?.currency), tone: 'text-amber-600' },
          { label: 'Rejected', value: formatCurrency(summary.rejectedAmount, user?.currency), tone: 'text-red-600' },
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
            placeholder="Search expense description or category"
            className="w-full rounded-lg border border-gray-300 py-2 pl-9 pr-4 text-sm focus:border-indigo-500 focus:outline-none"
          />
        </div>
        <select
          value={catFilter}
          onChange={(event) => {
            setCatFilter(event.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
        >
          <option value="all">All categories</option>
          {categories.map((category) => (
            <option key={category.id} value={String(category.id)}>{category.name}</option>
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
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
        </select>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
      )}

      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="bg-gray-50">
              <tr>
                {['Description', 'Category', 'Amount', 'Date', 'Status', 'Payment', 'Notes', 'Actions'].map((heading) => (
                  <th key={heading} className="px-4 py-3 text-left font-semibold text-gray-600">{heading}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-gray-500">Loading expenses...</td>
                </tr>
              ) : shown.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-gray-500">No expenses match the current filter.</td>
                </tr>
              ) : (
                shown.map((expense) => (
                  <tr key={expense.id} className="hover:bg-gray-50">
                    <td className="px-4 py-3 font-medium text-gray-900">{expense.description}</td>
                    <td className="px-4 py-3">
                      <span className="rounded-full bg-slate-100 px-2 py-1 text-xs font-medium text-slate-700">
                        {expense.category?.name || categories.find((category) => category.id === expense.categoryId)?.name || 'Uncategorized'}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-bold text-gray-900">{formatCurrency(Number(expense.amount || 0), user?.currency)}</td>
                    <td className="px-4 py-3 text-gray-600">{formatDate(expense.expenseDate, 'PPP')}</td>
                    <td className="px-4 py-3">
                      <span className={`rounded-full px-2 py-1 text-xs font-medium ${statusStyles[expense.approvalStatus]}`}>
                        {expense.approvalStatus}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-gray-600">{expense.paymentMethod || '—'}</td>
                    <td className="px-4 py-3 text-gray-500">{expense.notes || '—'}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        {canUpdate && expense.approvalStatus === 'pending' && <button
                          onClick={() => openEdit(expense)}
                          className="rounded-lg border border-gray-200 p-1.5 text-gray-600 hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-600"
                          title="Edit expense"
                        >
                          <Edit className="h-4 w-4" />
                        </button>}
                        {canDelete && ['pending', 'rejected'].includes(expense.approvalStatus) && <button
                          onClick={() => void deleteExpense(expense.id)}
                          className="rounded-lg border border-gray-200 p-1.5 text-gray-600 hover:border-red-200 hover:bg-red-50 hover:text-red-600"
                          title="Delete expense"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>}
                        {canApprove && expense.approvalStatus === 'pending' && (
                          <button
                            onClick={() => void approveExpense(expense.id)}
                            className="rounded-lg bg-green-100 px-2 py-1 text-xs font-medium text-green-700 hover:bg-green-200"
                          >
                            Approve
                          </button>
                        )}
                        {canApprove && expense.approvalStatus === 'pending' && (
                          <button
                            onClick={() => void rejectExpense(expense.id)}
                            className="rounded-lg bg-red-100 px-2 py-1 text-xs font-medium text-red-700 hover:bg-red-200"
                          >
                            Reject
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-xl rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-gray-200 p-5">
              <div className="flex items-center gap-2">
                <DollarSign className="h-5 w-5 text-indigo-600" />
                <h2 className="text-lg font-bold text-gray-900">{editing ? 'Edit expense' : 'Add expense'}</h2>
              </div>
              <button onClick={() => setModal(false)} className="rounded-lg p-2 text-gray-500 hover:bg-gray-100">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-4 p-5">
              <div className="grid gap-4 md:grid-cols-2">
                <div className="md:col-span-2">
                  <label className="mb-1 block text-sm font-medium text-gray-700">Category</label>
                  <select
                    value={form.categoryId}
                    onChange={(event) => setForm((current) => ({ ...current, categoryId: event.target.value }))}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                  >
                    <option value="">Select category</option>
                    {categories.map((category) => (
                      <option key={category.id} value={String(category.id)}>{category.name}</option>
                    ))}
                  </select>
                </div>
                <div className="md:col-span-2">
                  <label className="mb-1 block text-sm font-medium text-gray-700">Description</label>
                  <input
                    value={form.description}
                    onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))}
                    placeholder="Office rent, fuel, salaries, etc."
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                  />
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
                  <label className="mb-1 block text-sm font-medium text-gray-700">Expense date</label>
                  <input
                    type="date"
                    value={form.expenseDate}
                    onChange={(event) => setForm((current) => ({ ...current, expenseDate: event.target.value }))}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">Payment method</label>
                  <select
                    value={form.paymentMethod}
                    onChange={(event) => setForm((current) => ({ ...current, paymentMethod: event.target.value }))}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                  >
                    {PAYMENT_METHODS.map((method) => (
                      <option key={method} value={method}>{method.replace('_', ' ')}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">Notes</label>
                <textarea
                  rows={3}
                  value={form.notes}
                  onChange={(event) => setForm((current) => ({ ...current, notes: event.target.value }))}
                  placeholder="Optional details or vendor information"
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                />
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
                  onClick={() => void saveExpense()}
                  disabled={saving}
                  className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {saving ? 'Saving...' : editing ? 'Update expense' : 'Save expense'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, ClipboardList, RefreshCw } from 'lucide-react';
import { isAxiosError } from 'axios';
import api from '../services/api';
import type { ApiResponse } from '../types';

interface AuditLog {
  id: number;
  module: string;
  action: string;
  resourceType: string | null;
  resourceId: number | null;
  oldValues: Record<string, unknown> | null;
  newValues: Record<string, unknown> | null;
  ipAddress: string | null;
  createdAt: string;
  user: { id: number; fullName: string; email: string } | null;
}

interface AuditResult {
  data: AuditLog[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
}

const PAGE_SIZE = 25;

const getErrorMessage = (error: unknown) =>
  isAxiosError(error)
    ? error.response?.data?.message || 'Could not load the audit trail.'
    : error instanceof Error ? error.message : 'Could not load the audit trail.';

export function AuditLogs() {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [module, setModule] = useState('');
  const [action, setAction] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState<AuditResult['pagination']>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await api.get<ApiResponse<AuditResult>>('/audit-logs', {
        params: {
          page,
          limit: PAGE_SIZE,
          ...(module ? { module } : {}),
          ...(action ? { action } : {}),
          ...(startDate ? { startDate: new Date(`${startDate}T00:00:00.000Z`).toISOString() } : {}),
          ...(endDate ? { endDate: new Date(`${endDate}T23:59:59.999Z`).toISOString() } : {}),
        },
      });
      if (!response.data.data) throw new Error('The audit API returned no data.');
      setLogs(response.data.data.data);
      setPagination(response.data.data.pagination);
    } catch (loadError) {
      setError(getErrorMessage(loadError));
      setLogs([]);
    } finally {
      setLoading(false);
    }
  }, [page, module, action, startDate, endDate]);

  useEffect(() => {
    void loadLogs();
  }, [loadLogs]);

  const resetFilters = () => {
    setModule('');
    setAction('');
    setStartDate('');
    setEndDate('');
    setPage(1);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Audit Trail</h1>
          <p className="mt-1 text-sm text-gray-500">A read-only record of product and inventory changes in your business.</p>
        </div>
        <button onClick={() => void loadLogs()} disabled={loading} className="inline-flex items-center gap-2 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50">
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /> Refresh
        </button>
      </div>

      <section aria-label="Audit filters" className="grid grid-cols-1 gap-3 rounded-xl border border-gray-200 bg-white p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-5">
        <label className="text-sm font-medium text-gray-700">Module
          <select value={module} onChange={event => { setModule(event.target.value); setPage(1); }} className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm">
            <option value="">All tracked modules</option>
            <option value="products">Products</option>
            <option value="inventory">Inventory</option>
          </select>
        </label>
        <label className="text-sm font-medium text-gray-700">Action
          <select value={action} onChange={event => { setAction(event.target.value); setPage(1); }} className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm">
            <option value="">All actions</option>
            <option value="create">Create</option>
            <option value="update">Update</option>
            <option value="delete">Delete</option>
            <option value="adjust_stock">Stock adjustment</option>
            <option value="stock_take">Physical stock count</option>
            <option value="opening_stock">Opening stock</option>
            <option value="upload_image">Image upload</option>
            <option value="remove_image">Image removal</option>
          </select>
        </label>
        <label className="text-sm font-medium text-gray-700">From
          <input type="date" value={startDate} max={endDate || undefined} onChange={event => { setStartDate(event.target.value); setPage(1); }} className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" />
        </label>
        <label className="text-sm font-medium text-gray-700">To
          <input type="date" value={endDate} min={startDate || undefined} onChange={event => { setEndDate(event.target.value); setPage(1); }} className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" />
        </label>
        <div className="flex items-end">
          <button onClick={resetFilters} className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50">Clear filters</button>
        </div>
      </section>

      {error && <div role="alert" className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
        <AlertCircle className="h-4 w-4 shrink-0" />{error}
      </div>}

      <section className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-gray-200 px-4 py-3">
          <div className="flex items-center gap-2 font-semibold text-gray-800"><ClipboardList className="h-4 w-4 text-indigo-600" /> Recorded events</div>
          <span className="text-sm text-gray-500">{pagination?.total ?? 0} events</span>
        </div>
        {loading ? <p className="p-8 text-center text-sm text-gray-500">Loading audit events...</p>
          : error ? <p className="p-8 text-center text-sm text-gray-500">Audit events could not be loaded.</p>
          : logs.length === 0 ? <p className="p-8 text-center text-sm text-gray-500">No audit events match these filters.</p>
          : <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-sm">
              <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
                <tr>
                  <th className="px-4 py-3">Date and time</th>
                  <th className="px-4 py-3">User</th>
                  <th className="px-4 py-3">Module / action</th>
                  <th className="px-4 py-3">Record</th>
                  <th className="px-4 py-3">Changes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {logs.map(log => (
                  <tr key={log.id} className="align-top hover:bg-gray-50">
                    <td className="whitespace-nowrap px-4 py-3 text-gray-700">{new Date(log.createdAt).toLocaleString()}</td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-gray-800">{log.user?.fullName || 'Deleted user'}</p>
                      {log.user?.email && <p className="text-xs text-gray-500">{log.user.email}</p>}
                    </td>
                    <td className="px-4 py-3">
                      <span className="rounded bg-indigo-50 px-2 py-1 text-xs font-medium text-indigo-700">{log.module}</span>
                      <p className="mt-1 capitalize text-gray-600">{log.action.replaceAll('_', ' ')}</p>
                    </td>
                    <td className="px-4 py-3 text-gray-700">{log.resourceType || '—'}{log.resourceId ? ` #${log.resourceId}` : ''}</td>
                    <td className="max-w-md px-4 py-3">
                      {log.oldValues || log.newValues ? <details>
                        <summary className="cursor-pointer text-indigo-700 hover:text-indigo-900">View before and after</summary>
                        <div className="mt-2 space-y-2 text-xs">
                          {log.oldValues && <div><p className="font-semibold text-gray-600">Before</p><pre className="mt-1 max-h-40 overflow-auto whitespace-pre-wrap rounded bg-gray-50 p-2 text-gray-700">{JSON.stringify(log.oldValues, null, 2)}</pre></div>}
                          {log.newValues && <div><p className="font-semibold text-gray-600">After</p><pre className="mt-1 max-h-40 overflow-auto whitespace-pre-wrap rounded bg-gray-50 p-2 text-gray-700">{JSON.stringify(log.newValues, null, 2)}</pre></div>}
                        </div>
                      </details> : <span className="text-gray-400">No field changes</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>}
      </section>

      {pagination && pagination.totalPages > 1 && <div className="flex items-center justify-end gap-3 text-sm">
        <span className="text-gray-500">Page {page} of {pagination.totalPages}</span>
        <button disabled={page <= 1} onClick={() => setPage(current => current - 1)} className="rounded border border-gray-300 px-3 py-1 disabled:opacity-40">Previous</button>
        <button disabled={page >= pagination.totalPages} onClick={() => setPage(current => current + 1)} className="rounded border border-gray-300 px-3 py-1 disabled:opacity-40">Next</button>
      </div>}
    </div>
  );
}

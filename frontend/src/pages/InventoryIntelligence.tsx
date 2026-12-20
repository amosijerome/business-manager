import { useCallback, useEffect, useMemo, useState } from 'react';
import { isAxiosError } from 'axios';
import {
  AlertTriangle,
  Bell,
  Boxes,
  CheckCircle2,
  Package,
  Plus,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';
import { inventoryService } from '../services/inventory.service';

type Severity = 'low' | 'medium' | 'high' | 'critical';

const SEVERITY_LABELS: Record<Severity, string> = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  critical: 'Critical',
};

const SEVERITY_COLORS: Record<Severity, string> = {
  low: 'bg-green-100 text-green-800 border-green-200',
  medium: 'bg-amber-100 text-amber-800 border-amber-200',
  high: 'bg-orange-100 text-orange-800 border-orange-200',
  critical: 'bg-red-100 text-red-800 border-red-200',
};

export function InventoryIntelligence() {
  const user = useAuthStore((state) => state.user);
  const [period, setPeriod] = useState<7 | 30 | 90 | 365>(30);
  const [severityFilter, setSeverityFilter] = useState<Severity | 'all'>('all');
  const [resolvedFilter, setResolvedFilter] = useState<'all' | 'unresolved' | 'resolved'>('unresolved');
  const [alerts, setAlerts] = useState<{
    data: Awaited<ReturnType<typeof inventoryService.getAlerts>>['data'];
    pagination: Awaited<ReturnType<typeof inventoryService.getAlerts>>['pagination'];
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [creating, setCreating] = useState(false);
  const [newAlert, setNewAlert] = useState<{
    productId: string;
    branchId: string;
    alertType: string;
    severity: Severity;
    title: string;
    message: string;
  }>({ productId: '', branchId: '', alertType: '', severity: 'medium', title: '', message: '' });
  const canManageInventory = user?.permissions?.includes('inventory.manage') === true || user?.permissions?.includes('inventory.view') === true;

  const loadData = useCallback(async () => {
    if (!user?.businessId || !canManageInventory) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const result = await inventoryService.getAlerts({
        limit: 50,
        severity: severityFilter === 'all' ? undefined : severityFilter,
        isResolved: resolvedFilter === 'all' ? undefined : resolvedFilter === 'unresolved' ? false : true,
      });
      setAlerts(result);
    } catch (requestError) {
      setError(isAxiosError(requestError)
        ? requestError.response?.data?.message || 'Inventory alerts could not be loaded.'
        : requestError instanceof Error ? requestError.message : 'Inventory alerts could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, [user?.businessId, canManageInventory, severityFilter, resolvedFilter]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const unresolvedCount = alerts?.data.filter((a) => !a.isResolved).length ?? 0;
  const highSeverityCount = alerts?.data.filter((a) => (a.severity === 'high' || a.severity === 'critical') && !a.isResolved).length ?? 0;
  const resolvedCount = alerts?.data.filter((a) => a.isResolved).length ?? 0;

  const filteredAlerts = useMemo(() => {
    return alerts?.data ?? [];
  }, [alerts]);

  const handleCreateAlert = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!newAlert.alertType || !newAlert.title || !newAlert.message) return;
    setCreating(true);
    try {
      await inventoryService.createAlert({
        productId: newAlert.productId ? Number(newAlert.productId) : null,
        branchId: newAlert.branchId ? Number(newAlert.branchId) : null,
        alertType: newAlert.alertType,
        severity: newAlert.severity,
        title: newAlert.title,
        message: newAlert.message,
      });
      setNewAlert({ productId: '', branchId: '', alertType: '', severity: 'medium', title: '', message: '' });
      setCreating(false);
      void loadData();
    } catch (requestError) {
      setCreating(false);
      setError(isAxiosError(requestError)
        ? requestError.response?.data?.message || 'Failed to create alert.'
        : requestError instanceof Error ? requestError.message : 'Failed to create alert.');
    }
  };

  const handleResolveAlert = async (id: number) => {
    try {
      await inventoryService.resolveAlert(id);
      void loadData();
    } catch (requestError) {
      setError(isAxiosError(requestError)
        ? requestError.response?.data?.message || 'Failed to resolve alert.'
        : requestError instanceof Error ? requestError.message : 'Failed to resolve alert.');
    }
  };

  if (!canManageInventory) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-bold text-gray-900">Inventory Intelligence</h1>
        <p className="text-sm text-gray-500">Request inventory.view or inventory.manage access from your business administrator to see inventory intelligence.</p>
      </div>
    );
  }

  if (loading) {
    return <div className="rounded-xl border border-gray-200 bg-white p-8 text-center text-gray-500">Loading inventory intelligence…</div>;
  }

  if (error) {
    return (
      <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-6">
        <p className="font-medium text-red-800">{error}</p>
        <button onClick={() => void loadData()} className="mt-4 inline-flex items-center gap-2 rounded-lg border border-red-200 bg-white px-3 py-2 text-sm font-medium text-red-700">
          <RefreshCw className="h-4 w-4" /> Retry
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Inventory Intelligence</h1>
          <p className="mt-1 text-sm text-gray-500">Inventory alerts, stock levels, and reorder recommendations.</p>
        </div>
        <div className="flex gap-2">
          <select
            value={period}
            onChange={(event) => setPeriod(Number(event.target.value) as 7 | 30 | 90 | 365)}
            className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm"
          >
            <option value="7">7 days</option>
            <option value="30">30 days</option>
            <option value="90">90 days</option>
            <option value="365">1 year</option>
          </select>
          <Link to="/inventory" className="rounded-lg border border-gray-200 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50">
            Stock management
          </Link>
        </div>
      </header>

      {error && <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

      <section aria-label="Inventory summary" className="grid gap-4 sm:grid-cols-4">
        <div className="rounded-xl border border-gray-200 bg-white p-5">
          <p className="text-xs font-medium uppercase tracking-wide text-gray-500">Unresolved alerts</p>
          <p className="text-2xl font-bold text-gray-900">{unresolvedCount}</p>
        </div>
        <div className="rounded-xl border border-red-200 bg-red-50 p-5">
          <p className="text-xs font-medium uppercase tracking-wide text-red-500">High + critical</p>
          <p className="text-2xl font-bold text-red-800">{highSeverityCount}</p>
        </div>
        <div className="rounded-xl border border-green-200 bg-green-50 p-5">
          <p className="text-xs font-medium uppercase tracking-wide text-green-500">Resolved this period</p>
          <p className="text-2xl font-bold text-green-800">{resolvedCount}</p>
        </div>
        <div className="rounded-xl border border-blue-200 bg-blue-50 p-5">
          <p className="text-xs font-medium uppercase tracking-wide text-blue-500">Analysis period</p>
          <p className="mt-1 text-sm font-bold text-blue-800">{period} days</p>
        </div>
      </section>

      <section className="grid gap-4 lg:grid-cols-3" aria-label="Alerts management">
        <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm lg:col-span-2">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <h2 className="font-semibold text-gray-900">Active alerts</h2>
              {unresolvedCount > 0 && (
                <span className="rounded-full bg-red-500 px-1.5 py-0.5 text-[10px] font-bold text-white">{unresolvedCount}</span>
              )}
            </div>
            <button
              onClick={() => void loadData()}
              className="rounded-lg border border-gray-200 bg-white px-2 py-1.5 text-sm text-gray-600 hover:bg-gray-50"
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="flex gap-2 mb-3">
            <select
              value={severityFilter}
              onChange={(event) => setSeverityFilter(event.target.value as Severity | 'all')}
              className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm"
            >
              <option value="all">All severities</option>
              <option value="critical">Critical</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
            <select
              value={resolvedFilter}
              onChange={(event) => setResolvedFilter(event.target.value as 'all' | 'unresolved' | 'resolved')}
              className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm"
            >
              <option value="unresolved">Unresolved</option>
              <option value="resolved">Resolved</option>
              <option value="all">All</option>
            </select>
          </div>
          {filteredAlerts.length === 0 ? (
            <div className="rounded-xl border border-gray-200 bg-gray-50 p-8 text-center">
              <Bell className="h-8 w-8 text-gray-400 mx-auto mb-3" />
              <p className="text-sm text-gray-500">No alerts matching your filters.</p>
            </div>
          ) : (
            <div className="divide-y divide-gray-100">
              {filteredAlerts.map((alert) => {
                const isResolved = alert.isResolved;
                return (
                  <div key={alert.id} className="p-4 rounded-lg border border-gray-100 bg-white">
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <p className={`font-bold text-gray-900 ${isResolved ? 'line-through text-gray-400' : ''}`}>{alert.title}</p>
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold border ${SEVERITY_COLORS[alert.severity]}`}>
                          {SEVERITY_LABELS[alert.severity]}
                        </span>
                        {isResolved && (
                          <CheckCircle2 className="h-3 w-3 text-green-500" />
                        )}
                      </div>
                      <p className="text-[10px] text-gray-400">{new Date(alert.createdAt).toLocaleDateString()}</p>
                    </div>
                    <p className="mt-1 text-sm text-gray-600 line-clamp-2">{alert.message}</p>
                    <div className="mt-3 flex items-center gap-2">
                      <p className="text-xs text-gray-500">
                        {alert.alertType} · {alert.productId ? `Product #${alert.productId}` : 'No product'} · {alert.branchId ? `Branch #${alert.branchId}` : 'All branches'}
                      </p>
                      {!isResolved && (
                        <button
                          onClick={() => handleResolveAlert(alert.id)}
                          className="flex items-center gap-1 rounded-lg border border-gray-200 bg-white px-2 py-1.5 text-xs font-medium text-green-700 hover:bg-green-50"
                          title="Resolve alert"
                        >
                          <CheckCircle2 className="h-3 w-3" /> Resolve
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <h2 className="font-semibold text-gray-900 mb-4">Create alert</h2>
          <form onSubmit={handleCreateAlert} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Product ID</label>
                <input
                  type="number"
                  value={newAlert.productId}
                  onChange={(event) => setNewAlert({ ...newAlert, productId: event.target.value })}
                  placeholder="e.g. 42"
                  className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Branch ID</label>
                <input
                  type="number"
                  value={newAlert.branchId}
                  onChange={(event) => setNewAlert({ ...newAlert, branchId: event.target.value })}
                  placeholder="e.g. 1"
                  className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Alert type</label>
                <input
                  type="text"
                  value={newAlert.alertType}
                  onChange={(event) => setNewAlert({ ...newAlert, alertType: event.target.value })}
                  placeholder="e.g. low_stock"
                  className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Severity</label>
                <select
                  value={newAlert.severity}
                  onChange={(event) => setNewAlert({ ...newAlert, severity: event.target.value as Severity })}
                  className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none"
                >
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                  <option value="critical">Critical</option>
                </select>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-gray-700 mb-1">Title</label>
                <input
                  type="text"
                  value={newAlert.title}
                  onChange={(event) => setNewAlert({ ...newAlert, title: event.target.value })}
                  placeholder="e.g. Low stock on Product #42"
                  className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-gray-700 mb-1">Message</label>
                <textarea
                  value={newAlert.message}
                  onChange={(event) => setNewAlert({ ...newAlert, message: event.target.value })}
                  rows={2}
                  placeholder="Describe the alert condition and recommended action…"
                  className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={creating}
              className="w-full rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white disabled:opacity-50 disabled:cursor-not-allowed hover:bg-indigo-700"
            >
              {creating ? <span className="flex items-center gap-1"><Plus className="h-3 w-3 animate-spin" /> Creating…</span> : <span className="flex items-center gap-1"><Plus className="h-3 w-3" /> Create alert</span>}
            </button>
          </form>
        </div>
      </section>

      {highSeverityCount > 0 && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-red-600" />
            <p className="text-sm font-medium text-red-800">
              {highSeverityCount} high-severity alert(s) require immediate attention. Resolve them from the alert list above.
            </p>
          </div>
        </div>
      )}

      <section className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm" aria-label="Recommended actions">
        <h2 className="font-semibold text-gray-900 mb-3">Recommended actions</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          <Link
            to="/inventory"
            className="flex items-center gap-2 rounded-lg border border-gray-200 bg-white p-3 text-sm text-gray-700 hover:bg-gray-50"
          >
            <Boxes className="h-4 w-4 text-gray-500" /> Review stock levels
          </Link>
          {highSeverityCount > 0 && (
            <button
              className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 hover:bg-red-100"
              onClick={() => setResolvedFilter('unresolved')}
            >
              <AlertTriangle className="h-4 w-4 text-red-500" /> Resolve high-severity alerts
            </button>
          )}
          <Link
            to="/products"
            className="flex items-center gap-2 rounded-lg border border-gray-200 bg-white p-3 text-sm text-gray-700 hover:bg-gray-50"
          >
            <Package className="h-4 w-4 text-gray-500" /> Manage products
          </Link>
        </div>
      </section>
    </div>
  );
}

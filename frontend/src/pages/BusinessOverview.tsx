import { useCallback, useEffect, useState } from 'react';
import { isAxiosError } from 'axios';
import {
  AlertTriangle,
  ArrowRight,
  Boxes,
  CreditCard,
  DollarSign,
  ShoppingCart,
  Truck,
  Users,
  WalletCards,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';
import { dashboardService } from '../services/dashboard.service';
import { inventoryService } from '../services/inventory.service';
import { formatCurrency } from '../utils/format';

interface BusinessIntelligence {
  periodDays: number;
  kpis: {
    salesRevenue: number;
    purchases: number;
    operatingExpenses: number;
    grossProfit: number | null;
    netProfit: number | null;
    inventoryValue: number;
    customerDebt: number;
    supplierDebt: number;
    outstandingDebts: number;
  };
  comparison: {
    salesRevenue: number | null;
    purchases: number | null;
    operatingExpenses: number | null;
    previousPeriod: { salesRevenue: number; purchases: number; operatingExpenses: number };
  };
  trend: Array<{ date: string; sales: number; expenses: number }>;
  bestProducts: Array<{ productId: number; name: string; revenue: number; grossProfit: number; grossMarginPercent: number | null }>;
  worstProducts: Array<{ productId: number; name: string; revenue: number; grossProfit: number; grossMarginPercent: number | null }>;
  slowMovingProducts: Array<{ productId: number; name: string; revenue: number; currentStock: number; inventoryValue: number }>;
  recentTransactions: Array<{ id: number; reference: string; date: string; amount: number; status: string; paymentStatus: string | null; customerName: string | null }>;
  alerts: Array<{ id: number | null; type: string; title: string; message: string; createdAt: string; source: string }>;
  insights: Array<{ title: string; message: string; value: number }>;
  movement: Record<string, number>;
  limitations: string[];
}

export function BusinessOverview() {
  const user = useAuthStore((state) => state.user);
  const [period, setPeriod] = useState<7 | 30 | 90 | 365>(30);
  const [intelligence, setIntelligence] = useState<BusinessIntelligence | null>(null);
  const [alerts, setAlerts] = useState<Array<{ id: number; title: string; severity: string; message: string; isResolved: boolean }>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const canViewReports = user?.permissions?.includes('reports.view') === true;

  const loadData = useCallback(async () => {
    if (!user?.businessId || !canViewReports) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const [intelResult, alertsResult] = await Promise.allSettled([
        dashboardService.getIntelligence(period),
        inventoryService.getAlerts({ limit: 8, isResolved: false }),
      ]);

      if (intelResult.status === 'fulfilled') setIntelligence(intelResult.value);
      if (alertsResult.status === 'fulfilled') setAlerts(alertsResult.value.data);
    } catch (requestError) {
      setError(isAxiosError(requestError)
        ? requestError.response?.data?.message || 'Business overview could not be loaded.'
        : requestError instanceof Error ? requestError.message : 'Business overview could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, [user?.businessId, canViewReports, period, setIntelligence, setAlerts, setLoading, setError]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const currency = user?.currency || 'TZS';
  const kpis = [
    { id: 'revenue', label: 'Revenue', value: intelligence?.kpis.salesRevenue ?? 0, icon: ShoppingCart, color: 'bg-indigo-600', note: 'Net sales this period' },
    { id: 'expenses', label: 'Operating Expenses', value: intelligence?.kpis.operatingExpenses ?? 0, icon: WalletCards, color: 'bg-orange-600', note: 'Approved operating costs' },
    { id: 'grossProfit', label: 'Gross Profit', value: intelligence?.kpis.grossProfit ?? 0, icon: DollarSign, color: 'bg-emerald-600', note: 'Revenue less cost of goods' },
    { id: 'netProfit', label: 'Net Profit', value: intelligence?.kpis.netProfit ?? 0, icon: CreditCard, color: 'bg-green-600', note: 'Gross profit less expenses' },
    { id: 'inventoryValue', label: 'Inventory Value', value: intelligence?.kpis.inventoryValue ?? 0, icon: Boxes, color: 'bg-blue-600', note: 'Stock on hand at cost' },
    { id: 'debts', label: 'Outstanding Debts', value: intelligence?.kpis.outstandingDebts ?? 0, icon: AlertTriangle, color: 'bg-rose-600', note: 'Customer + supplier balances' },
  ];

  if (!canViewReports) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-bold text-gray-900">Business Overview</h1>
        <p className="text-sm text-gray-500">Request reports.view access from your business administrator to see the consolidated business overview.</p>
      </div>
    );
  }

  if (loading) {
    return <div className="rounded-xl border border-gray-200 bg-white p-8 text-center text-gray-500">Loading business overview…</div>;
  }

  if (error) {
    return (
      <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-6">
        <p className="font-medium text-red-800">{error}</p>
        <button onClick={() => void loadData()} className="mt-4 inline-flex items-center gap-2 rounded-lg border border-red-200 bg-white px-3 py-2 text-sm font-medium text-red-700">
          <ArrowRight className="h-4 w-4" /> Retry
        </button>
      </div>
    );
  }

  const unresolvedAlerts = alerts.filter((a) => !a.isResolved);
  const highSeverityAlerts = unresolvedAlerts.filter((a) => a.severity === 'high' || a.severity === 'critical');

  return (
    <div className="space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Business Overview</h1>
          <p className="mt-1 text-sm text-gray-500">
            Key performance indicators for {user?.businessId ? 'your business' : 'this business'} over the last {period} days.
          </p>
        </div>
        <div className="flex gap-2">
          <select
            value={String(period)}
            onChange={(event) => setPeriod(Number(event.target.value) as 7 | 30 | 90 | 365)}
            className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm"
          >
            <option value="7">7 days</option>
            <option value="30">30 days</option>
            <option value="90">90 days</option>
            <option value="365">1 year</option>
          </select>
          <Link to="/reports" className="rounded-lg border border-gray-200 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50">
            Full reports
          </Link>
        </div>
      </header>

      {error && <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

      <section aria-label="Key business metrics" className="grid gap-4 sm:grid-cols-3 lg:grid-cols-6">
        {kpis.map((card) => (
          <div key={card.id} className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
            <div className="mb-3 flex items-center justify-between">
              <p className="text-xs font-medium uppercase tracking-wide text-gray-500">{card.label}</p>
              <span className={`rounded-lg p-2 ${card.color}`}><card.icon className="h-4 w-4 text-white" /></span>
            </div>
            <p className="text-2xl font-bold text-gray-900">{formatCurrency(card.value, currency)}</p>
            <p className="mt-1 text-xs text-gray-500">{card.note}</p>
          </div>
        ))}
      </section>

      <section className="grid gap-4 lg:grid-cols-3" aria-label="Business insights">
        <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm lg:col-span-2">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-semibold text-gray-900">Recent activity</h2>
            <Link to="/sales" className="text-xs font-medium text-indigo-700 hover:underline">View all sales</Link>
          </div>
          {intelligence?.recentTransactions.length === 0 ? (
            <p className="text-sm text-gray-500">No recent sales activity recorded.</p>
          ) : (
            <div className="divide-y divide-gray-100">
              {intelligence.recentTransactions.map((tx) => (
                <div key={tx.id} className="flex items-center justify-between py-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-gray-900">{tx.reference}</p>
                    <p className="mt-0.5 text-xs text-gray-500">{tx.customerName || 'Walk-in customer'} · {new Date(tx.date).toLocaleDateString()}</p>
                  </div>
                  <p className="text-sm font-bold text-gray-900">{formatCurrency(tx.amount, currency)}</p>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-amber-200 bg-amber-50 p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-semibold text-amber-950">Unresolved alerts</h2>
            <span className="rounded-full bg-white px-2 py-1 text-[10px] font-bold uppercase tracking-wide text-amber-700">{unresolvedAlerts.length}</span>
          </div>
          {unresolvedAlerts.length === 0 ? (
            <p className="text-sm text-amber-900">No unresolved inventory alerts.</p>
          ) : (
            <div className="space-y-3">
              {highSeverityAlerts.length > 0 && (
                <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 mb-3">
                  <p className="text-xs font-bold text-red-800">{highSeverityAlerts.length} high-severity alert(s) need immediate attention.</p>
                </div>
              )}
              {unresolvedAlerts.slice(0, 6).map((alert) => (
                <div key={alert.id} className="rounded-lg border border-gray-200 bg-white p-3">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-bold text-gray-900">{alert.title}</p>
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${alert.severity === 'critical' || alert.severity === 'high' ? 'bg-red-100 text-red-700' : alert.severity === 'medium' ? 'bg-amber-100 text-amber-700' : 'bg-green-100 text-green-700'}`}>
                      {alert.severity}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-gray-600">{alert.message}</p>
                </div>
              ))}
              {unresolvedAlerts.length > 6 && (
                <p className="mt-2 text-xs text-amber-700">+{unresolvedAlerts.length - 6} more alerts</p>
              )}
            </div>
          )}
          <Link to="/inventory" className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-amber-800">Manage inventory <ArrowRight className="h-3.5 w-3.5" /></Link>
        </div>
      </section>

      <section className="grid gap-4 lg:grid-cols-3" aria-label="Quick actions">
        {[
          { label: 'Record a sale', to: '/sales', icon: ShoppingCart, permission: 'sales.create' },
          { label: 'Review purchases', to: '/purchases', icon: Truck, permission: 'purchase.read' },
          { label: 'Manage stock', to: '/inventory', icon: Boxes, permission: 'inventory.view' },
          { label: 'View customers', to: '/customers', icon: Users, permission: 'customers.view' },
          { label: 'Record expense', to: '/expenses', icon: WalletCards, permission: 'expenses.create' },
          { label: 'View suppliers', to: '/suppliers', icon: Truck, permission: 'purchase.read' },
        ].filter((item) => user?.permissions?.includes(item.permission)).map((action) => (
          <Link
            key={action.to}
            to={action.to}
            className="flex items-center gap-3 rounded-xl border border-gray-200 bg-white p-4 text-sm font-medium text-gray-700 hover:border-indigo-200 hover:text-indigo-700"
          >
            <action.icon className="h-5 w-5 text-indigo-600" />
            <span>{action.label}</span>
            <ArrowRight className="h-4 w-4 text-gray-400" />
          </Link>
        ))}
      </section>

      <section className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm" aria-label="Period comparison">
        <h2 className="font-semibold text-gray-900 mb-4">Period comparison</h2>
        <div className="grid grid-cols-3 gap-4">
          {[
            ['Revenue', intelligence.kpis.salesRevenue, intelligence.comparison.previousPeriod.salesRevenue, intelligence.comparison.salesRevenue],
            ['Expenses', intelligence.kpis.operatingExpenses, intelligence.comparison.previousPeriod.operatingExpenses, intelligence.comparison.operatingExpenses],
          ].map(([label, current, previous, change]) => (
            <div key={label} className="rounded-lg border border-gray-100 bg-gray-50 p-3">
              <p className="text-[10px] font-bold uppercase text-gray-400">{label}</p>
              <p className="mt-1 text-sm font-bold text-gray-900">{formatCurrency(Number(current), currency)}</p>
              <p className="mt-1 text-[11px] text-gray-500">Prior {formatCurrency(Number(previous), currency)}</p>
              <p className={`mt-2 text-xs font-bold ${Number(change) > 0 ? 'text-emerald-700' : Number(change) < 0 ? 'text-red-700' : 'text-gray-500'}`}>
                {change === null ? 'No baseline' : `${Number(change) > 0 ? '+' : ''}${Number(change).toFixed(1)}%`}
              </p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

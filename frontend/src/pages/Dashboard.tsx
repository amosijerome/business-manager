import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { isAxiosError } from 'axios';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowRight,
  Boxes,
  DollarSign,
  Package,
  RefreshCw,
  ShoppingCart,
  TrendingDown,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';
import { riskAssessmentService, type RetailProductRisk, type RetailRiskAssessment } from '../services/riskAssessment.service';
import { formatCurrency } from '../utils/format';
import { aiForecastService, type AiForecastResult } from '../services/aiForecast.service';
import { dashboardService } from '../services/dashboard.service';
import api, { getCached } from '../services/api';
import type { ApiResponse } from '../types';
import {
  BarChart,
  Bar,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

type PeriodDays = 7 | 30 | 90 | 365;

const riskStyles = {
  high: 'bg-red-100 text-red-800',
  medium: 'bg-amber-100 text-amber-800',
  low: 'bg-green-100 text-green-800',
};

const performanceStyles = {
  good: 'bg-green-100 text-green-800',
  average: 'bg-blue-100 text-blue-800',
  poor: 'bg-red-100 text-red-800',
};

function getErrorMessage(error: unknown): string {
  if (isAxiosError<{ message?: string }>(error)) {
    return error.response?.data?.message || 'The risk assessment could not be loaded.';
  }
  return error instanceof Error ? error.message : 'The risk assessment could not be loaded.';
}

function getProductRiskLabel(product: RetailProductRisk): string {
  if (product.riskReasons.length === 0) return 'No immediate signals';
  return product.riskReasons[0];
}

export function Dashboard() {
  const user = useAuthStore((state) => state.user);
  const [period, setPeriod] = useState<PeriodDays>(30);
  const [assessment, setAssessment] = useState<RetailRiskAssessment | null>(null);
  const [aiForecast, setAiForecast] = useState<AiForecastResult | null>(null);
  const [aiForecastLoading, setAiForecastLoading] = useState(false);
  const [detailedRisk, setDetailedRisk] = useState<Awaited<ReturnType<typeof riskAssessmentService.getDetailedRisk>> | null>(null);
  const [profitLossForecast, setProfitLossForecast] = useState<Awaited<ReturnType<typeof aiForecastService.profitLoss>> | null>(null);
  const [intelligence, setIntelligence] = useState<Awaited<ReturnType<typeof dashboardService.getIntelligence>> | null>(null);
  const [categories, setCategories] = useState<Array<{ id: number; name: string }>>([]);
  const [categoryId, setCategoryId] = useState<number | undefined>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showAll, setShowAll] = useState(false);
  const [hiddenKpis, setHiddenKpis] = useState<string[]>([]);
  const [customizeKpis, setCustomizeKpis] = useState(false);
  const retryTimer = useRef<number | null>(null);
  const retryCount = useRef(0);
  const canViewReports = user?.permissions?.includes('reports.view') === true;

  const loadAssessment = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [assessmentResult, detailedResult] = await Promise.all([
        riskAssessmentService.getAssessment(period),
        riskAssessmentService.getDetailedRisk(
          period === 7 ? 'weekly' : period === 90 ? 'quarterly' : period === 365 ? 'yearly' : 'monthly'
        ),
      ]);
      retryCount.current = 0;
      setAssessment(assessmentResult);
      setDetailedRisk(detailedResult);
    } catch (requestError: unknown) {
      setError(getErrorMessage(requestError));
      if (retryCount.current < 2) {
        retryCount.current += 1;
        retryTimer.current = window.setTimeout(() => void loadAssessment(), 1500);
      }
    } finally {
      setLoading(false);
    }
  }, [period]);

  useEffect(() => {
    if (canViewReports) void loadAssessment();
    else setLoading(false);
  }, [canViewReports, loadAssessment]);

  useEffect(() => () => {
    if (retryTimer.current !== null) window.clearTimeout(retryTimer.current);
  }, []);

  useEffect(() => {
    if (!canViewReports) return;
    let active = true;
    getCached('/dashboard/categories', () => api.get<ApiResponse<{ data: Array<{ id: number; name: string }> }>>('/categories'), 30000)
      .then((response) => {
        if (active) setCategories(response.data.data.data ?? []);
      })
      .catch(() => {
        if (active) setCategories([]);
      });
    return () => { active = false; };
  }, [canViewReports]);

  useEffect(() => {
    if (!canViewReports) return;
    let active = true;
    dashboardService.getIntelligence(period, categoryId)
      .then((result) => {
        if (active) setIntelligence(result);
      })
      .catch(() => {
        if (active) setIntelligence(null);
      });
    return () => { active = false; };
  }, [canViewReports, period, categoryId]);

  useEffect(() => {
    if (!canViewReports) return;
    let active = true;
    setAiForecastLoading(true);
    const horizon = period === 7 ? 7 : period === 90 ? 90 : period === 365 ? 180 : 30;
    Promise.all([
      aiForecastService.forecast(horizon),
      aiForecastService.profitLoss(horizon),
    ])
      .then(([forecastResult, profitLossResult]) => {
        if (active) {
          setAiForecast(forecastResult);
          setProfitLossForecast(profitLossResult);
        }
      })
      .catch(() => {
        if (active) {
          setAiForecast(null);
          setProfitLossForecast(null);
        }
      })
      .finally(() => {
        if (active) setAiForecastLoading(false);
      });
    return () => { active = false; };
  }, [canViewReports, period]);

  const visibleProducts = useMemo(() => {
    if (!assessment) return [];
    return showAll ? assessment.products : assessment.products.slice(0, 10);
  }, [assessment, showAll]);

  if (!canViewReports) {
    const workspaces = [
      { label: 'Products', to: '/products', permission: 'products.view' },
      { label: 'Sales', to: '/sales', permission: 'sales.view' },
      { label: 'Inventory', to: '/inventory', permission: 'inventory.view' },
      { label: 'Purchases', to: '/purchases', permission: 'purchase.read' },
    ].filter((item) => user?.permissions?.includes(item.permission));

    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-bold text-gray-900">Retail business workspaces</h1>
        <p className="text-sm text-gray-600">Open an assigned workspace. Ask your business owner for risk-assessment access if you need the consolidated analysis.</p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {workspaces.map((item) => (
            <Link key={item.to} to={item.to} className="rounded-xl border border-gray-200 bg-white p-4 font-medium text-gray-800 hover:border-indigo-300 hover:text-indigo-700">
              {item.label}
            </Link>
          ))}
        </div>
      </div>
    );
  }

  if (loading) {
    return <div className="rounded-xl border border-gray-200 bg-white p-8 text-center text-gray-500">Analyzing recorded retail activity…</div>;
  }

  if (!assessment) {
    return (
      <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-6">
        <p className="font-medium text-red-800">{error || 'The risk assessment is unavailable.'}</p>
        <button onClick={() => void loadAssessment()} className="mt-4 inline-flex items-center gap-2 rounded-lg bg-white px-3 py-2 text-sm font-medium text-red-700 shadow-sm">
          <RefreshCw className="h-4 w-4" /> Try again
        </button>
      </div>
    );
  }

  const { summary, products, business, limitations } = assessment;
  const currency = business.currency || 'TZS';
  const prioritizedProducts = products.filter((product) => product.riskLevel !== 'low');
  const liveKpis = intelligence?.kpis;
  const cards = [
    { id: 'revenue', title: `Revenue · ${period} days`, value: liveKpis ? formatCurrency(liveKpis.salesRevenue, currency) : 'Unavailable', detail: liveKpis && intelligence?.comparison.salesRevenue != null ? `${intelligence.comparison.salesRevenue > 0 ? '+' : ''}${intelligence.comparison.salesRevenue.toFixed(1)}% vs prior period` : 'No prior-period comparison', icon: ShoppingCart, color: 'bg-indigo-600' },
    { id: 'purchases', title: 'Purchases', value: liveKpis ? formatCurrency(liveKpis.purchases, currency) : 'Unavailable', detail: liveKpis && intelligence?.comparison.purchases != null ? `${intelligence.comparison.purchases > 0 ? '+' : ''}${intelligence.comparison.purchases.toFixed(1)}% vs prior period` : 'Recorded purchase orders', icon: Package, color: 'bg-sky-600' },
    { id: 'expenses', title: 'Approved expenses', value: liveKpis ? formatCurrency(liveKpis.operatingExpenses, currency) : 'Unavailable', detail: liveKpis && intelligence?.comparison.operatingExpenses != null ? `${intelligence.comparison.operatingExpenses > 0 ? '+' : ''}${intelligence.comparison.operatingExpenses.toFixed(1)}% vs prior period` : 'No prior-period comparison', icon: TrendingDown, color: 'bg-orange-600' },
    { id: 'gross', title: 'Gross profit', value: liveKpis?.grossProfit === null ? 'Insufficient cost history' : liveKpis ? formatCurrency(liveKpis.grossProfit ?? 0, currency) : 'Unavailable', detail: 'Profit after recorded sale-time cost', icon: DollarSign, color: 'bg-emerald-600' },
    { id: 'net', title: 'Net profit', value: liveKpis?.netProfit === null ? 'Insufficient cost history' : liveKpis ? formatCurrency(liveKpis.netProfit ?? 0, currency) : 'Unavailable', detail: 'Gross profit less approved expenses', icon: DollarSign, color: 'bg-green-600' },
    { id: 'inventory', title: 'Inventory value', value: liveKpis ? formatCurrency(liveKpis.inventoryValue, currency) : 'Unavailable', detail: liveKpis?.inventoryValue === 0 ? 'No valued inventory recorded' : 'Filtered product inventory at cost', icon: Boxes, color: 'bg-blue-600' },
    { id: 'debts', title: 'Outstanding debts', value: liveKpis ? formatCurrency(liveKpis.outstandingDebts, currency) : 'Unavailable', detail: liveKpis ? `Customer ${formatCurrency(liveKpis.customerDebt, currency)} · Supplier ${formatCurrency(liveKpis.supplierDebt, currency)}` : 'Customer and supplier balances', icon: AlertTriangle, color: 'bg-rose-600' },
    { id: 'risk', title: 'Current business risk', value: `${assessment.overallRisk.score}/100 · ${assessment.overallRisk.level}`, detail: 'Weighted recorded risk assessment', icon: AlertTriangle, color: 'bg-red-600' },
  ].filter((card) => !hiddenKpis.includes(card.id));

  return (
    <div className="space-y-6">
      <header className="surface-card flex flex-wrap items-end justify-between gap-4 p-5 md:p-6">
        <div>
          <p className="muted-label text-blue-600">Retail decision support</p>
          <h1 className="page-heading mt-2">Smart Business Risk Assessment</h1>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-500">
            Review product sales velocity, estimated profitability, slow-moving stock, and operational signals for {business.name || 'your shop'}.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="risk-period" className="text-sm font-medium text-gray-700">Analysis period</label>
          <select
            id="risk-period"
            value={period}
            onChange={(event) => setPeriod(Number(event.target.value) as PeriodDays)}
            className="field-input max-w-[120px] py-2"
          >
            <option value={7}>7 days</option>
            <option value={30}>30 days</option>
            <option value={90}>90 days</option>
            <option value={365}>1 year</option>
          </select>
          <label htmlFor="dashboard-category" className="text-sm font-medium text-gray-700">Category</label>
          <select
            id="dashboard-category"
            value={categoryId ?? ''}
            onChange={(event) => setCategoryId(event.target.value ? Number(event.target.value) : undefined)}
            className="field-input max-w-[180px] py-2"
          >
            <option value="">All categories</option>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>{category.name}</option>
            ))}
          </select>
          <button onClick={() => void loadAssessment()} className="secondary-button">
            <RefreshCw className="h-4 w-4" /> Refresh
          </button>
          <button type="button" onClick={() => setCustomizeKpis((value) => !value)} className="secondary-button" aria-expanded={customizeKpis}>
            Customize KPIs
          </button>
        </div>
      </header>

      {error && <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

      {customizeKpis && (
        <section className="surface-card p-4" aria-label="Customize dashboard KPI cards">
          <div className="flex flex-wrap items-center gap-2">
            {[
              ['revenue', 'Revenue'],
              ['purchases', 'Purchases'],
              ['expenses', 'Expenses'],
              ['gross', 'Gross profit'],
              ['net', 'Net profit'],
              ['inventory', 'Inventory'],
              ['debts', 'Outstanding debts'],
              ['risk', 'Business risk'],
            ].map(([id, label]) => {
              const visible = !hiddenKpis.includes(id);
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setHiddenKpis((current) => visible ? [...current, id] : current.filter((item) => item !== id))}
                  className={`rounded-full border px-3 py-1.5 text-xs font-semibold ${visible ? 'border-blue-200 bg-blue-50 text-blue-700' : 'border-slate-200 bg-white text-slate-500'}`}
                >
                  {visible ? 'Hide' : 'Show'} {label}
                </button>
              );
            })}
          </div>
        </section>
      )}

      <section aria-label="Retail risk summary" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
        {cards.map((card) => (
          <div key={card.title} className="surface-card p-5">
            <div className="mb-3 flex items-center justify-between gap-3">
              <p className="text-xs font-medium uppercase tracking-wide text-gray-500">{card.title}</p>
              <span className={`rounded-lg p-2 ${card.color}`}><card.icon className="h-4 w-4 text-white" /></span>
            </div>
            <p className="text-xl font-bold text-gray-900">{card.value}</p>
            <p className="mt-1 text-xs text-gray-500">{card.detail}</p>
          </div>
        ))}
      </section>

      {intelligence && (
        <section className="grid gap-4 xl:grid-cols-3" aria-label="Interactive retail intelligence">
          <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm xl:col-span-2">
            <div className="mb-4">
              <h2 className="font-semibold text-gray-900">Sales and expenses trend</h2>
              <p className="text-xs text-gray-500">Daily totals for the selected period and category.</p>
            </div>
            {Array.isArray(intelligence.trend) && intelligence.trend.length > 0 ? (
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={intelligence.trend}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="date" />
                    <YAxis />
                    <Tooltip />
                    <Legend />
                    <Line type="monotone" dataKey="sales" stroke="#4f46e5" name="Sales" />
                    <Line type="monotone" dataKey="expenses" stroke="#ea580c" name="Expenses" />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <p className="py-16 text-center text-sm text-gray-500">No transaction trend is available for this filter.</p>
            )}
          </div>
          <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
            <h2 className="font-semibold text-gray-900">Retail movement</h2>
            <p className="text-xs text-gray-500">Product movement and risk counts.</p>
            <div className="mt-4 h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={[
                  { name: 'Fast', value: intelligence.movement.fastMoving },
                  { name: 'Slow', value: intelligence.movement.slowMoving },
                  { name: 'Locked', value: intelligence.movement.capitalLocked },
                  { name: 'Loss', value: intelligence.movement.lossProducts },
                  { name: 'High risk', value: intelligence.movement.highRiskProducts },
                ]}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="name" />
                  <YAxis allowDecimals={false} />
                  <Tooltip />
                  <Bar dataKey="value" fill="#4f46e5" name="Products" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
          <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm xl:col-span-3">
            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <h3 className="font-semibold text-gray-900">Best-performing products</h3>
                {!Array.isArray(intelligence.bestProducts) || intelligence.bestProducts.length === 0 ? (
                  <p className="mt-3 text-sm text-gray-500">No complete profitability ranking is available.</p>
                ) : (
                  <ul className="mt-3 divide-y divide-gray-100">
                    {intelligence.bestProducts.map((product) => (
                      <li key={product.productId} className="flex items-center justify-between py-2 text-sm">
                        <span className="font-medium text-gray-800">{product.name}</span>
                        <span className="text-emerald-700">{formatCurrency(product.grossProfit, currency)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div>
                <h3 className="font-semibold text-gray-900">Worst-performing products</h3>
                {!Array.isArray(intelligence.worstProducts) || intelligence.worstProducts.length === 0 ? (
                  <p className="mt-3 text-sm text-gray-500">No complete profitability ranking is available.</p>
                ) : (
                  <ul className="mt-3 divide-y divide-gray-100">
                    {intelligence.worstProducts.map((product) => (
                      <li key={product.productId} className="flex items-center justify-between py-2 text-sm">
                        <span className="font-medium text-gray-800">{product.name}</span>
                        <span className={product.grossProfit < 0 ? 'text-red-700' : 'text-gray-700'}>{formatCurrency(product.grossProfit, currency)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
            {Array.isArray(intelligence.limitations) && intelligence.limitations.length > 0 && (
              <p className="mt-3 text-xs text-gray-500">{intelligence.limitations.join(' ')}</p>
            )}
          </div>
        </section>
      )}

      {intelligence && (
        <section className="grid gap-4 lg:grid-cols-3" aria-label="AI insights, alerts, and recent activity">
          <div className="rounded-2xl border border-violet-200 bg-violet-50 p-5">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold text-violet-950">AI insights</h2>
              <span className="rounded-full bg-white px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-violet-700">Evidence based</span>
            </div>
            {intelligence.insights.length === 0 ? (
              <p className="mt-4 text-sm text-violet-800">No insight is available until sufficient sales, cost, or profit records exist.</p>
            ) : (
              <div className="mt-4 space-y-3">
                {intelligence.insights.map((insight) => (
                  <div key={insight.title} className="rounded-xl border border-violet-100 bg-white p-3">
                    <p className="text-xs font-bold text-violet-900">{insight.title}</p>
                    <p className="mt-1 text-xs leading-5 text-slate-600">{insight.message}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold text-amber-950">Alerts</h2>
              <span className="rounded-full bg-white px-2.5 py-1 text-xs font-bold text-amber-700">{intelligence.alerts.length}</span>
            </div>
            {intelligence.alerts.length === 0 ? (
              <p className="mt-4 text-sm text-amber-900">No unread operational alerts are available.</p>
            ) : (
              <div className="mt-4 space-y-2">
                {intelligence.alerts.slice(0, 5).map((alert, index) => (
                  <div key={`${alert.source}-${alert.id ?? index}`} className="rounded-xl border border-amber-100 bg-white p-3">
                    <p className="text-xs font-bold text-slate-900">{alert.title}</p>
                    <p className="mt-1 text-xs leading-5 text-slate-600">{alert.message}</p>
                  </div>
                ))}
              </div>
            )}
            <Link to="/notifications" className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-amber-800">Open notifications <ArrowRight className="h-3.5 w-3.5" /></Link>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <h2 className="font-semibold text-slate-900">Recent transactions</h2>
            {intelligence.recentTransactions.length === 0 ? (
              <p className="mt-4 text-sm text-slate-500">No completed sales are available for this branch.</p>
            ) : (
              <div className="mt-3 divide-y divide-slate-100">
                {intelligence.recentTransactions.map((transaction) => (
                  <Link key={transaction.id} to="/sales" className="flex items-center justify-between gap-3 py-3 hover:text-blue-700">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-slate-800">{transaction.reference}</p>
                      <p className="mt-0.5 truncate text-[11px] text-slate-500">{transaction.customerName || 'Walk-in customer'} · {new Date(transaction.date).toLocaleDateString()}</p>
                    </div>
                    <p className="shrink-0 text-xs font-bold text-slate-900">{formatCurrency(transaction.amount, currency)}</p>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      {intelligence && (
        <section className="grid gap-4 lg:grid-cols-2" aria-label="Slow-moving and comparative product analytics">
          <div className="surface-card p-5">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-semibold text-slate-900">Slow-moving products</h2>
                <p className="mt-1 text-xs text-slate-500">Products with low activity in the selected period.</p>
              </div>
              <Link to="/inventory" className="text-xs font-bold text-blue-700">View inventory</Link>
            </div>
            {intelligence.slowMovingProducts.length === 0 ? (
              <p className="mt-5 text-sm text-slate-500">No slow-moving product signal is available.</p>
            ) : (
              <div className="mt-4 divide-y divide-slate-100">
                {intelligence.slowMovingProducts.map((product) => (
                  <Link key={product.productId} to="/inventory" className="flex items-center justify-between gap-3 py-3">
                    <div><p className="text-sm font-bold text-slate-800">{product.name}</p><p className="mt-0.5 text-xs text-slate-500">{product.currentStock} units in stock</p></div>
                    <p className="text-sm font-bold text-slate-900">{formatCurrency(product.inventoryValue, currency)}</p>
                  </Link>
                ))}
              </div>
            )}
          </div>
          <div className="surface-card p-5">
            <h2 className="font-semibold text-slate-900">Comparative analytics</h2>
            <p className="mt-1 text-xs text-slate-500">Selected period versus the immediately preceding comparable period.</p>
            <div className="mt-4 grid grid-cols-3 gap-3">
              {[
                ['Revenue', intelligence.kpis.salesRevenue, intelligence.comparison.previousPeriod.salesRevenue, intelligence.comparison.salesRevenue],
                ['Purchases', intelligence.kpis.purchases, intelligence.comparison.previousPeriod.purchases, intelligence.comparison.purchases],
                ['Expenses', intelligence.kpis.operatingExpenses, intelligence.comparison.previousPeriod.operatingExpenses, intelligence.comparison.operatingExpenses],
              ].map(([label, current, previous, change]) => (
                <div key={String(label)} className="rounded-xl border border-slate-100 bg-slate-50 p-3">
                  <p className="text-[10px] font-bold uppercase text-slate-400">{String(label)}</p>
                  <p className="mt-2 text-sm font-bold text-slate-900">{formatCurrency(Number(current), currency)}</p>
                  <p className="mt-1 text-[11px] text-slate-500">Prior {formatCurrency(Number(previous), currency)}</p>
                  <p className={`mt-2 text-xs font-bold ${Number(change) > 0 ? 'text-emerald-700' : Number(change) < 0 ? 'text-red-700' : 'text-slate-500'}`}>
                    {change === null ? 'No baseline' : `${Number(change) > 0 ? '+' : ''}${Number(change).toFixed(1)}%`}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      <section className="rounded-xl border border-blue-200 bg-blue-50 p-5" aria-label="Sales trend projection">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-semibold text-blue-950">Sales trend projection</h2>
            <p className="mt-1 text-sm text-blue-900">
              {assessment.salesForecast.available
                ? assessment.salesForecast.method
                : assessment.salesForecast.reason}
            </p>
          </div>
          {assessment.salesForecast.available && assessment.salesForecast.trendPercent !== null && (
            <span className="rounded-full bg-white px-3 py-1 text-sm font-medium text-blue-800">
              Recent trend: {assessment.salesForecast.trendPercent > 0 ? '+' : ''}{assessment.salesForecast.trendPercent}%
            </span>
          )}
        </div>
        {assessment.salesForecast.available && (
          <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {assessment.salesForecast.weeks.map((week) => (
              <div key={week.weekStart} className="rounded-lg border border-blue-100 bg-white p-3">
                <p className="text-xs text-gray-500">Week of {week.weekStart}</p>
                <p className="mt-1 font-semibold text-gray-900">{formatCurrency(week.sales, currency)}</p>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="rounded-xl border border-violet-200 bg-violet-50 p-5" aria-label="Machine learning sales forecast">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-semibold text-violet-950">AI sales forecast</h2>
            {aiForecastLoading ? (
              <p className="mt-1 text-sm text-violet-800">Evaluating recorded sales with chronological holdout...</p>
            ) : aiForecast ? (
              <p className="mt-1 text-sm text-violet-900">
                {aiForecast.available
                  ? `${aiForecast.method?.replace('_', ' ')} · ${aiForecast.horizon_days}-day horizon`
                  : aiForecast.reason}
              </p>
            ) : (
              <p className="mt-1 text-sm text-violet-900">The AI forecast could not be evaluated.</p>
            )}
          </div>
          {aiForecast?.available && aiForecast.metrics && (
            <div className="flex flex-wrap gap-2 text-xs">
              <span className="rounded-full bg-white px-3 py-1 text-violet-800">MAE {aiForecast.metrics.mae}</span>
              <span className="rounded-full bg-white px-3 py-1 text-violet-800">RMSE {aiForecast.metrics.rmse}</span>
              <span className="rounded-full bg-white px-3 py-1 text-violet-800">MAPE {aiForecast.metrics.mape_percent}%</span>
            </div>
          )}
        </div>
        {aiForecast?.available && aiForecast.forecasts.length > 0 && (
          <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {aiForecast.forecasts.slice(0, 4).map((forecast) => (
              <div key={forecast.date} className="rounded-lg border border-violet-100 bg-white p-3">
                <p className="text-xs text-gray-500">{forecast.date}</p>
                <p className="mt-1 font-semibold text-gray-900">{formatCurrency(forecast.sales, currency)}</p>
                <p className="mt-1 text-[11px] text-gray-500">
                  Range {formatCurrency(forecast.lower_bound, currency)} – {formatCurrency(forecast.upper_bound, currency)}
                </p>
              </div>
            ))}
          </div>
        )}
        {aiForecast?.limitations && aiForecast.limitations.length > 0 && (
          <p className="mt-3 text-xs text-violet-800">{aiForecast.limitations.join(' ')}</p>
        )}
      </section>

      {profitLossForecast && (
        <section className="rounded-xl border border-emerald-200 bg-emerald-50 p-5" aria-label="Future profit and loss forecast">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-semibold text-emerald-950">Future profit and loss forecast</h2>
              <p className="mt-1 text-sm text-emerald-900">
                {profitLossForecast.forecast.available
                  ? `Predicted for the next ${profitLossForecast.horizonDays} days`
                  : profitLossForecast.forecast.reason}
              </p>
            </div>
            {profitLossForecast.forecast.potentialLoss > 0 && (
              <span className="rounded-full bg-white px-3 py-1 text-sm font-semibold text-red-700">
                Potential loss {formatCurrency(profitLossForecast.forecast.potentialLoss, currency)}
              </span>
            )}
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {[
              ['Sales revenue', profitLossForecast.forecast.expectedSalesRevenue],
              ['Cost of goods', profitLossForecast.forecast.expectedCostOfGoodsSold],
              ['Gross profit', profitLossForecast.forecast.expectedGrossProfit],
              ['Operating expenses', profitLossForecast.forecast.expectedOperatingExpenses],
              ['Net profit', profitLossForecast.forecast.expectedNetProfit],
            ].map(([label, value]) => (
              <div key={String(label)} className="rounded-lg border border-emerald-100 bg-white p-3">
                <p className="text-xs text-gray-500">{label}</p>
                <p className="mt-1 font-semibold text-gray-900">
                  {typeof value === 'number' ? formatCurrency(value, currency) : 'Unavailable'}
                </p>
              </div>
            ))}
          </div>
          <p className="mt-3 text-xs text-emerald-900">{profitLossForecast.forecast.limitations.join(' ')}</p>
        </section>
      )}

      {detailedRisk && (
        <section className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm" aria-label="Detailed retail risk assessment">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-semibold text-gray-900">Detailed risk assessment</h2>
              <p className="mt-1 text-sm text-gray-500">{detailedRisk.overallRisk.method}</p>
            </div>
            <span className="rounded-full bg-red-50 px-3 py-1 text-sm font-semibold text-red-700">
              {detailedRisk.overallRisk.riskScore}/100 · {detailedRisk.overallRisk.riskLevel}
            </span>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            {Object.entries(detailedRisk.categoryRisks).map(([category, result]) => (
              <div key={category} className="rounded-lg border border-gray-100 bg-gray-50 p-3">
                <p className="text-xs capitalize text-gray-500">{category}</p>
                <p className="mt-1 text-lg font-bold text-gray-900">{result.riskScore}/100</p>
                <p className="text-xs capitalize text-gray-600">{result.riskLevel}</p>
              </div>
            ))}
          </div>
          {detailedRisk.products.length > 0 && (
            <div className="mt-4 grid gap-3 lg:grid-cols-2">
              {[...detailedRisk.products].sort((a, b) => b.riskScore - a.riskScore).slice(0, 6).map((product) => (
                <div key={product.productId} className="rounded-lg border border-gray-200 p-3">
                  <div className="flex items-start justify-between gap-3">
                    <p className="font-medium text-gray-900">{product.name}</p>
                    <span className="text-sm font-semibold text-gray-700">{product.riskScore}/100 · {product.riskLevel}</span>
                  </div>
                  {product.factors.length > 0 && (
                    <p className="mt-1 text-xs text-gray-500">{product.factors.join(' · ')}</p>
                  )}
                  <p className="mt-2 text-xs font-medium text-indigo-700">{product.recommendation}</p>
                </div>
              ))}
            </div>
          )}
          <p className="mt-3 text-xs text-gray-500">{detailedRisk.limitations.join(' ')}</p>
        </section>
      )}

      <section className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
        <Link to="/inventory" className="flex items-center justify-between gap-4 rounded-xl border border-gray-200 bg-white p-4 hover:border-indigo-300">
          <div className="flex items-center gap-3">
            <Package className="h-5 w-5 text-indigo-600" />
            <div><p className="font-semibold text-gray-900">Reorder attention</p><p className="text-sm text-gray-500">{summary.lowStockProducts} products at or below reorder level</p></div>
          </div>
          <ArrowRight className="h-4 w-4 text-gray-400" />
        </Link>
        <div className="flex items-center gap-3 rounded-xl border border-gray-200 bg-white p-4">
          <TrendingDown className="h-5 w-5 text-amber-600" />
          <div><p className="font-semibold text-gray-900">Slow-moving stock</p><p className="text-sm text-gray-500">{summary.slowMovingProducts} products with low sales relative to stock/category</p></div>
        </div>
        <div className="flex items-center gap-3 rounded-xl border border-gray-200 bg-white p-4">
          <ArrowDownRight className="h-5 w-5 text-red-600" />
          <div><p className="font-semibold text-gray-900">Declining sales</p><p className="text-sm text-gray-500">{summary.decliningProducts} products down at least 20% vs. the prior period</p></div>
        </div>
        {user?.permissions?.includes('purchase.read') && (
          <Link to="/purchases" className="flex items-center justify-between gap-4 rounded-xl border border-gray-200 bg-white p-4 hover:border-indigo-300">
            <div className="flex items-center gap-3">
              <ShoppingCart className="h-5 w-5 text-indigo-600" />
              <div><p className="font-semibold text-gray-900">Record a purchase</p><p className="text-sm text-gray-500">Capture supplier cost, delivery cost, and received stock</p></div>
            </div>
            <ArrowRight className="h-4 w-4 text-gray-400" />
          </Link>
        )}
        {user?.permissions?.includes('expenses.view') && (
          <Link to="/expenses" className="flex items-center justify-between gap-4 rounded-xl border border-gray-200 bg-white p-4 hover:border-indigo-300">
            <div className="flex items-center gap-3">
              <DollarSign className="h-5 w-5 text-orange-600" />
              <div><p className="font-semibold text-gray-900">Operating expenses</p><p className="text-sm text-gray-500">Review expenses and their approval status</p></div>
            </div>
            <ArrowRight className="h-4 w-4 text-gray-400" />
          </Link>
        )}
      </section>

      <section className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm" aria-labelledby="risk-register-title">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 p-5">
          <div>
            <h2 id="risk-register-title" className="font-semibold text-gray-900">Product risk register</h2>
            <p className="mt-1 text-xs text-gray-500">Sales quantity is for the selected period; stock is current for your assigned branch or all branches.</p>
          </div>
          <Link to="/products" className="text-sm font-medium text-indigo-700 hover:underline">Manage products</Link>
        </div>

        {products.length === 0 ? (
          <div className="p-8 text-center">
            <Package className="mx-auto h-8 w-8 text-gray-300" />
            <p className="mt-3 font-medium text-gray-800">No active products to assess</p>
            <p className="mt-1 text-sm text-gray-500">Add products and record sales and stock movements to generate risk signals.</p>
            {user?.permissions?.includes('products.create') && <Link to="/products" className="mt-4 inline-flex text-sm font-medium text-indigo-700 hover:underline">Add a product <ArrowRight className="ml-1 h-4 w-4" /></Link>}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-100 text-sm">
              <thead className="bg-gray-50 text-left text-xs uppercase tracking-wide text-gray-500">
                <tr>
                  <th className="px-5 py-3 font-medium">Product</th>
                  <th className="px-5 py-3 text-right font-medium">Sold</th>
                  <th className="px-5 py-3 text-right font-medium">Stock</th>
                  <th className="px-5 py-3 text-right font-medium">Stock value*</th>
                  <th className="px-5 py-3 text-right font-medium">Gross profit*</th>
                  <th className="px-5 py-3 font-medium">Performance</th>
                  <th className="px-5 py-3 font-medium">Risk signal / suggested review</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {visibleProducts.map((product) => (
                  <tr key={product.productId} className="align-top">
                    <td className="px-5 py-4">
                      <p className="font-medium text-gray-900">{product.name}</p>
                      <p className="mt-0.5 text-xs text-gray-500">{product.categoryName || 'Uncategorized'} · {product.sku || 'No SKU'}</p>
                    </td>
                    <td className="px-5 py-4 text-right text-gray-800">{product.unitsSold.toLocaleString()} {product.unit}<p className="mt-0.5 text-xs text-gray-500">{product.averageDailySales.toFixed(1)} / day</p></td>
                    <td className="px-5 py-4 text-right text-gray-800">{product.currentStock.toLocaleString()} {product.unit}<p className="mt-0.5 text-xs text-gray-500">{product.stockCoverDays === null ? 'No sales recorded' : `${product.stockCoverDays.toFixed(0)} days of cover`}</p></td>
                    <td className="px-5 py-4 text-right text-gray-800">{product.stockValueAtCost === null ? '—' : formatCurrency(product.stockValueAtCost, currency)}</td>
                    <td className="px-5 py-4 text-right text-gray-800">
                      {product.estimatedGrossProfit === null ? '—' : formatCurrency(product.estimatedGrossProfit, currency)}
                      <p className="mt-0.5 text-xs text-gray-500">{product.grossProfitPerUnit === null ? 'Unit profit unavailable' : `${formatCurrency(product.grossProfitPerUnit, currency)} / ${product.unit}`}</p>
                    </td>
                    <td className="px-5 py-4"><span className={`rounded-full px-2 py-1 text-xs font-medium capitalize ${performanceStyles[product.performance]}`}>{product.performance}</span></td>
                    <td className="max-w-sm px-5 py-4">
                      <span className={`rounded-full px-2 py-1 text-xs font-medium capitalize ${riskStyles[product.riskLevel]}`}>{product.riskLevel} risk</span>
                      <p className="mt-2 text-xs text-gray-700">{getProductRiskLabel(product)}</p>
                      <p className="mt-1 text-xs text-gray-500">{product.recommendation}</p>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 px-5 py-3 text-xs text-gray-500">
              <span>Showing {visibleProducts.length} of {products.length} active products · *Estimated using current unit cost</span>
              {products.length > 10 && (
                <button onClick={() => setShowAll((value) => !value)} className="font-medium text-indigo-700 hover:underline">
                  {showAll ? 'Show priority products' : 'Show all products'}
                </button>
              )}
            </div>
          </div>
        )}
      </section>

      {prioritizedProducts.length > 0 && (
        <section className="rounded-xl border border-amber-200 bg-amber-50 p-5" aria-label="Decision support">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 text-amber-700" />
            <h2 className="font-semibold text-amber-950">Recommended reviews</h2>
          </div>
          <ul className="mt-3 space-y-2">
            {prioritizedProducts.slice(0, 4).map((product) => (
              <li key={product.productId} className="text-sm text-amber-950">
                <span className="font-medium">{product.name}:</span> {product.recommendation}
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-amber-800">Recommendations are advisory; the shop operator makes the final purchasing decision.</p>
        </section>
      )}

      <details className="rounded-xl border border-gray-200 bg-white p-4">
        <summary className="cursor-pointer text-sm font-semibold text-gray-800">How to interpret this analysis</summary>
        <ul className="mt-3 list-disc space-y-1 pl-5 text-xs text-gray-600">
          {limitations.map((limitation) => <li key={limitation}>{limitation}</li>)}
          <li>Slow-moving signals compare sales within a product category and flag unsold stock for the selected period; thresholds are not treated as universal.</li>
          <li>Machine-learning forecasts are not shown here. Forecasting should be enabled only after sufficient, reliable history is available and the model has been evaluated.</li>
        </ul>
      </details>

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" aria-label="Retail operations">
        {[
          { label: 'Record a sale', to: '/sales', permission: 'sales.create' },
          { label: 'Review purchases', to: '/purchases', permission: 'purchase.read' },
          { label: 'Manage stock', to: '/inventory', permission: 'inventory.view' },
          { label: 'Review risk insights', to: '/assistant', permission: 'reports.view' },
        ].filter((item) => user?.permissions?.includes(item.permission)).map((item) => (
          <Link key={item.to} to={item.to} className="flex items-center justify-between rounded-lg border border-gray-200 bg-white p-4 text-sm font-medium text-gray-700 hover:border-indigo-200 hover:text-indigo-700">
            {item.label}<ArrowRight className="h-4 w-4" />
          </Link>
        ))}
      </section>
      <p className="text-right text-xs text-gray-400">Updated {new Date(assessment.generatedAt).toLocaleString()}</p>
    </div>
  );
}

import { useCallback, useEffect, useMemo, useState } from 'react';
import { isAxiosError } from 'axios';
import {
  Box,
  Download,
  Package,
  RefreshCw,
  ShieldAlert,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';
import { productPerformanceService, type ProductPerformanceResult } from '../services/productPerformance.service';
import { formatCurrency } from '../utils/format';

type PerformancePeriod = 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'yearly';

interface ProductClassificationsResult {
  periodDays: number;
  generatedAt: string;
  counts: Record<string, number>;
  method: string;
  limitations: string[];
}

export function ProductIntelligence() {
  const user = useAuthStore((state) => state.user);
  const [period, setPeriod] = useState<PerformancePeriod>('monthly');
  const [results, setResults] = useState<ProductPerformanceResult | null>(null);
  const [classifications, setClassifications] = useState<ProductClassificationsResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const canViewProducts = user?.permissions?.includes('products.view') === true;

  const loadData = useCallback(async () => {
    if (!user?.businessId || !canViewProducts) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const [resultResult, classificationResult] = await Promise.allSettled([
        productPerformanceService.getAll(period),
        productPerformanceService.getClassifications(period),
      ]);
      if (resultResult.status === 'fulfilled') setResults(resultResult.value);
      if (classificationResult.status === 'fulfilled') setClassifications(classificationResult.value);
    } catch (requestError) {
      setError(isAxiosError(requestError)
        ? requestError.response?.data?.message || 'Product performance data could not be loaded.'
        : requestError instanceof Error ? requestError.message : 'Product performance data could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, [user?.businessId, canViewProducts, period, setResults, setClassifications, setLoading, setError]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const products = useMemo(() => results?.products ?? [], [results]);
  const classCounts = classifications?.counts ?? {};
  const totalRevenue = useMemo(() => products.reduce((sum, p) => sum + p.revenue, 0), [products]);
  const totalGrossProfit = useMemo(() => products.reduce((sum, p) => sum + (p.grossProfit ?? 0), 0), [products]);
  const totalInventoryValue = useMemo(() => products.reduce((sum, p) => sum + p.inventoryValue, 0), [products]);
  const totalCapitalLocked = useMemo(() => products.filter((p) => p.capitalLocked).length, [products]);

  if (!canViewProducts) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-bold text-gray-900">Product Intelligence</h1>
        <p className="text-sm text-gray-500">Request products.view access from your business administrator to see product performance intelligence.</p>
      </div>
    );
  }

  if (loading) {
    return <div className="rounded-xl border border-gray-200 bg-white p-8 text-center text-gray-500">Analyzing product performance…</div>;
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

  const highPerforming = products.filter((p) => p.movementLabel === 'fast_moving' && p.profitStatus === 'profit');
  const slowMoving = products.filter((p) => p.slowMoving);
  const atRisk = products.filter((p) => p.capitalLocked);
  const lossMaking = products.filter((p) => p.profitStatus === 'loss');

  return (
    <div className="space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Product Intelligence</h1>
          <p className="mt-1 text-sm text-gray-500">Product performance, margin analysis, and classification across your inventory.</p>
        </div>
        <div className="flex gap-2">
          <select
            value={period}
            onChange={(event) => setPeriod(event.target.value as PerformancePeriod)}
            className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm"
          >
            <option value="daily">Daily</option>
            <option value="weekly">Weekly</option>
            <option value="monthly">Monthly</option>
            <option value="quarterly">Quarterly</option>
            <option value="yearly">Yearly</option>
          </select>
          <button onClick={() => void loadData()} className="rounded-lg bg-indigo-600 px-3 py-2 text-sm font-medium text-white hover:bg-indigo-700">
            <RefreshCw className="h-4 w-4" />
          </button>
          <Link to="/products" className="rounded-lg border border-gray-200 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50">
            Manage products
          </Link>
        </div>
      </header>

      {error && <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

      <section aria-label="Product performance summary" className="grid gap-4 sm:grid-cols-3 lg:grid-cols-6">
        <div className="rounded-xl border border-gray-200 bg-white p-5">
          <p className="text-xs font-medium uppercase tracking-wide text-gray-500">Products analyzed</p>
          <p className="text-2xl font-bold text-gray-900">{products.length}</p>
        </div>
        <div className="rounded-xl border border-green-200 bg-green-50 p-5">
          <p className="text-xs font-medium uppercase tracking-wide text-green-500">Total revenue</p>
          <p className="text-2xl font-bold text-green-800">{formatCurrency(totalRevenue, user?.currency || 'TZS')}</p>
        </div>
        <div className="rounded-xl border border-blue-200 bg-blue-50 p-5">
          <p className="text-xs font-medium uppercase tracking-wide text-blue-500">Gross profit</p>
          <p className="text-2xl font-bold text-blue-800">{formatCurrency(totalGrossProfit, user?.currency || 'TZS')}</p>
        </div>
        <div className="rounded-xl border border-orange-200 bg-orange-50 p-5">
          <p className="text-xs font-medium uppercase tracking-wide text-orange-500">Inventory value</p>
          <p className="text-2xl font-bold text-orange-800">{formatCurrency(totalInventoryValue, user?.currency || 'TZS')}</p>
        </div>
        <div className="rounded-xl border border-red-200 bg-red-50 p-5">
          <p className="text-xs font-medium uppercase tracking-wide text-red-500">Slow-moving</p>
          <p className="text-2xl font-bold text-red-800">{slowMoving.length}</p>
        </div>
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-5">
          <p className="text-xs font-medium uppercase tracking-wide text-rose-500">Capital locked</p>
          <p className="text-2xl font-bold text-rose-800">{totalCapitalLocked}</p>
        </div>
      </section>

      <section className="grid gap-4 lg:grid-cols-3" aria-label="Product classification">
        <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm lg:col-span-2">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-semibold text-gray-900">Product classification</h2>
            <p className="text-xs text-gray-500">{products.length} product(s) classified</p>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            {[
              { key: 'high_performing' as const, label: 'High performing', color: 'bg-green-100 text-green-800', icon: TrendingUp },
              { key: 'stable_performing' as const, label: 'Stable performing', color: 'bg-blue-100 text-blue-800', icon: Box },
              { key: 'low_performing' as const, label: 'Low performing', color: 'bg-amber-100 text-amber-800', icon: TrendingDown },
              { key: 'high_risk' as const, label: 'High risk', color: 'bg-red-100 text-red-800', icon: ShieldAlert },
            ].map(({ key, label, color, icon: Icon }) => {
              const count = classCounts[key] ?? 0;
              return (
                <div key={key} className="rounded-lg border border-gray-100 bg-gray-50 p-3">
                  <div className="flex items-center justify-between mb-1">
                    <p className="text-xs font-medium text-gray-600">{label}</p>
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${color}`}>{count}</span>
                  </div>
                  <Icon className="h-4 w-4 text-gray-400" />
                </div>
              );
            })}
          </div>
        </div>

        <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-semibold text-gray-900">Performance distribution</h2>
            <span className="text-xs text-gray-500">{classifications?.method ?? 'Rule-based'} classification</span>
          </div>
          {classifications?.limitations?.length ? (
            <ul className="space-y-2 text-xs text-gray-500">
              {classifications.limitations.map((limitation, i) => (
                <li key={i} className="flex items-center gap-1">
                  <ShieldAlert className="h-3 w-3 text-amber-500" /> {limitation}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-gray-500">No classification limitations reported.</p>
          )}
        </div>
      </section>

      <section className="grid gap-4 lg:grid-cols-3" aria-label="Attention areas">
        <div className="rounded-xl border border-orange-200 bg-orange-50 p-5 shadow-sm lg:col-span-2">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-semibold text-orange-950">Slow-moving products</h2>
            <span className="rounded-full bg-white px-2 py-1 text-[10px] font-bold uppercase tracking-wide text-orange-700">{slowMoving.length}</span>
          </div>
          {slowMoving.length === 0 ? (
            <p className="text-sm text-orange-800">No slow-moving products detected.</p>
          ) : (
            <div className="space-y-2">
              {slowMoving.slice(0, 8).map((product) => (
                <div key={product.productId} className="flex items-center justify-between p-2 rounded-lg border border-orange-100 bg-white">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-gray-900">{product.name}</p>
                    <p className="mt-0.5 text-xs text-gray-500">SKU: {product.sku ?? 'N/A'} · Stock: {product.currentStock}</p>
                  </div>
                  <p className="text-sm font-bold text-orange-700">{formatCurrency(product.revenue, user?.currency || 'TZS')}</p>
                </div>
              ))}
              {slowMoving.length > 8 && <p className="mt-2 text-xs text-orange-700">+{slowMoving.length - 8} more slow-moving products</p>}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-rose-200 bg-rose-50 p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-semibold text-rose-950">Capital locked in stock</h2>
            <span className="rounded-full bg-white px-2 py-1 text-[10px] font-bold uppercase tracking-wide text-rose-700">{totalCapitalLocked}</span>
          </div>
          {atRisk.length === 0 ? (
            <p className="text-sm text-rose-800">No products with capital locked.</p>
          ) : (
            <div className="space-y-2">
              {atRisk.slice(0, 6).map((product) => (
                <div key={product.productId} className="flex items-center justify-between p-2 rounded-lg border border-rose-100 bg-white">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-gray-900">{product.name}</p>
                    <p className="mt-0.5 text-xs text-gray-500">Inventory value: {formatCurrency(product.inventoryValue, user?.currency || 'TZS')}</p>
                  </div>
                  <p className="text-sm font-bold text-rose-700">{product.inventoryTurnover?.toFixed(1) ?? 'N/A'} turns</p>
                </div>
              ))}
              {atRisk.length > 6 && <p className="mt-2 text-xs text-rose-700">+{atRisk.length - 6} more products</p>}
            </div>
          )}
        </div>
      </section>

      <section className="rounded-xl border border-gray-200 bg-white shadow-sm" aria-label="Product performance table">
        <div className="border-b border-gray-200 px-6 py-4 flex items-center justify-between">
          <h2 className="font-semibold text-gray-900">Product performance detail</h2>
          <button className="flex items-center gap-1 rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50">
            <Download className="h-3.5 w-3.5" /> Export CSV
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-6 py-3 text-left text-[10px] font-bold uppercase tracking-wider text-gray-400">Product</th>
                <th className="px-6 py-3 text-left text-[10px] font-bold uppercase tracking-wider text-gray-400">Category</th>
                <th className="px-6 py-3 text-left text-[10px] font-bold uppercase tracking-wider text-gray-400">Revenue</th>
                <th className="px-6 py-3 text-left text-[10px] font-bold uppercase tracking-wider text-gray-400">Gross profit</th>
                <th className="px-6 py-3 text-left text-[10px] font-bold uppercase tracking-wider text-gray-400">Margin</th>
                <th className="px-6 py-3 text-left text-[10px] font-bold uppercase tracking-wider text-gray-400">Stock</th>
                <th className="px-6 py-3 text-left text-[10px] font-bold uppercase tracking-wider text-gray-400">Movement</th>
                <th className="px-6 py-3 text-left text-[10px] font-bold uppercase tracking-wider text-gray-400">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {products.slice(0, 25).map((product) => (
                <tr key={product.productId} className="hover:bg-gray-50 transition-colors">
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-3">
                      <Package className="h-4 w-4 text-gray-400" />
                      <div>
                        <p className="text-sm font-medium text-gray-900">{product.name}</p>
                        <p className="text-xs text-gray-500">#{product.productId} · SKU {product.sku ?? '—'}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <span className="text-xs text-gray-600">{product.categoryName ?? 'Uncategorized'}</span>
                  </td>
                  <td className="px-6 py-4 text-sm font-medium text-gray-900">{formatCurrency(product.revenue, user?.currency || 'TZS')}</td>
                  <td className="px-6 py-4 text-sm font-medium text-gray-900">{formatCurrency(product.grossProfit ?? 0, user?.currency || 'TZS')}</td>
                  <td className="px-6 py-4 text-sm font-medium">
                    <span className={`font-bold ${product.grossMarginPercent === null ? 'text-gray-500' : product.grossMarginPercent > 0 ? 'text-green-600' : 'text-red-600'}`}>
                      {product.grossMarginPercent === null ? 'N/A' : product.grossMarginPercent.toFixed(1)}%
                    </span>
                  </td>
                  <td className="px-6 py-4 text-sm text-gray-900">{product.currentStock}</td>
                  <td className="px-6 py-4 text-sm text-gray-600 capitalize">{product.movementLabel.replace('_', ' ')}</td>
                  <td className="px-6 py-4">
                    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${product.profitStatus === 'profit' ? 'bg-green-100 text-green-700' : product.profitStatus === 'loss' ? 'bg-red-100 text-red-700' : 'bg-gray-100 text-gray-700'}`}>
                      {product.profitStatus.replace(/_/g, ' ')}
                    </span>
                  </td>
                </tr>
              ))}
              {products.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-6 py-8 text-center text-gray-500">No product performance data available for this period.</td>
                </tr>
              )}
              {products.length > 25 && (
                <tr>
                  <td colSpan={8} className="px-6 py-4 text-center text-xs text-gray-500">Showing first 25 of {products.length} products</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm" aria-label="Recommendations">
        <h2 className="font-semibold text-gray-900 mb-3">Recommendations</h2>
        <ul className="list-disc space-y-2 pl-5 text-sm text-gray-600">
          {slowMoving.length > 0 && (
            <li>Review pricing or run promotions for {slowMoving.length} slow-moving product(s) to free up working capital.</li>
          )}
          {lossMaking.length > 0 && (
            <li>{lossMaking.length} product(s) are selling at a loss. Review cost prices and supplier terms.</li>
          )}
          {totalCapitalLocked > 0 && (
            <li>{totalCapitalLocked} product(s) have capital locked in slow inventory. Consider markdowns or supplier returns.</li>
          )}
          {highPerforming.length > 0 && (
            <li>{highPerforming.length} product(s) are high-performing and profitable. Consider increasing reorder levels.</li>
          )}
          {slowMoving.length === 0 && lossMaking.length === 0 && totalCapitalLocked === 0 && (
            <li>Product portfolio looks balanced. Monitor trends quarterly.</li>
          )}
        </ul>
      </section>

      <p className="text-xs text-gray-400 mt-2">
        Generated at {results?.generatedAt} · Period: {period} · {results?.periodDays} days
      </p>
    </div>
  );
}

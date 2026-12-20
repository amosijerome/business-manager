import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDownCircle,
  ArrowUpCircle,
  DollarSign,
  Download,
  FileText,
  Package,
  Receipt,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import {
  reportsService,
  type FinancialSummary,
  type InventoryReportData,
  type SalesReportData,
  type TopSellingProduct,
} from '../services/reports.service';
import api from '../services/api';
import type { ApiResponse, Expense } from '../types';
import { formatCurrency } from '../utils/format';
import { exportToCSV } from '../utils/exportCSV';

// ── Types ─────────────────────────────────────────────────────────────────────

type PeriodKey = 'week' | 'month' | 'quarter' | 'year';
type TabKey = 'overview' | 'pl' | 'cashflow' | 'vat' | 'aging' | 'byProduct' | 'byCustomer';
type CustomRange = { start: string; end: string };
type SalesByProduct = { productName: string; unitsSold: number; revenue: number; profitMargin: number | null };
type SalesByCustomer = { customerName: string; ordersCount: number; totalSpent: number; lastOrderDate: string };

type AgingRow = {
  customerName: string;
  totalOutstanding: number;
  days0to30: number;
  days31to60: number;
  days61to90: number;
  days90plus: number;
};

type ChartPoint = { date: string; total: number; count: number };
type ReportListPayload<T> = T[] | { data?: T[] };

type AgingReportDto = {
  customerName?: string;
  customer_name?: string;
  name?: string;
  totalOutstanding?: number | string;
  total_outstanding?: number | string;
  days0to30?: number | string;
  days_0_30?: number | string;
  days31to60?: number | string;
  days_31_60?: number | string;
  days61to90?: number | string;
  days_61_90?: number | string;
  days90plus?: number | string;
  days_90_plus?: number | string;
};

type InvoiceAgingCandidate = {
  balance?: number | string | null;
  dueDate?: string | null;
  invoiceDate: string;
  customerId: number;
  customer?: { companyName?: string | null; fullName?: string | null } | null;
};

type SalesByProductDto = {
  productName?: string;
  product_name?: string;
  unitsSold?: number | string;
  units_sold?: number | string;
  revenue?: number | string;
  profitMargin?: number | string | null;
  profit_margin?: number | string | null;
};

type SalesByCustomerDto = {
  customerName?: string;
  customer_name?: string;
  ordersCount?: number | string;
  orders_count?: number | string;
  totalSpent?: number | string;
  total_spent?: number | string;
  lastOrderDate?: string;
  last_order_date?: string;
};

const normalizeList = <T,>(payload: ReportListPayload<T> | undefined): T[] =>
  Array.isArray(payload) ? payload : payload?.data ?? [];

// ── Constants ─────────────────────────────────────────────────────────────────

const periodDays: Record<PeriodKey, number> = {
  week: 7,
  month: 30,
  quarter: 90,
  year: 365,
};

// ── Helpers ───────────────────────────────────────────────────────────────────

const formatISODate = (value: Date) => value.toISOString().slice(0, 10);

const getDateRange = (period: PeriodKey): { startDate: string; endDate: string } => {
  const end = new Date();
  const start = new Date();
  start.setDate(end.getDate() - (periodDays[period] - 1));
  return { startDate: formatISODate(start), endDate: formatISODate(end) };
};

const getMonthRange = (monthsAgo = 0): { startDate: string; endDate: string } => {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth() - monthsAgo;
  const start = new Date(year, month, 1);
  const end = new Date(year, month + 1, 0);
  return { startDate: formatISODate(start), endDate: formatISODate(end) };
};

const groupSalesByDay = (dailyBreakdown: SalesReportData['dailyBreakdown']): ChartPoint[] => {
  if (!dailyBreakdown || dailyBreakdown.length === 0) return [];
  return dailyBreakdown.map((item) => ({
    date: item.date
      ? new Date(item.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
      : item.month ?? 'N/A',
    total: Number(item.total ?? 0),
    count: Number(item.count ?? 0),
  }));
};

// ── Sub-components ────────────────────────────────────────────────────────────

function ExportButton({ data, filename }: { data: Record<string, unknown>[]; filename: string }) {
  return (
    <button
      onClick={() => exportToCSV(data, filename)}
      disabled={data.length === 0}
      className="flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-medium text-gray-600 hover:border-indigo-300 hover:text-indigo-700 disabled:cursor-not-allowed disabled:opacity-40"
    >
      <Download className="h-3.5 w-3.5" /> Export CSV
    </button>
  );
}

// ── Main component ────────────────────────────────────────────────────────────

export function Reports() {
  const [period, setPeriod] = useState<PeriodKey>('month');
  const [activeTab, setActiveTab] = useState<TabKey>('overview');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Overview / existing state
  const [salesReport, setSalesReport] = useState<SalesReportData | null>(null);
  const [financialSummary, setFinancialSummary] = useState<FinancialSummary | null>(null);
  const [inventoryReport, setInventoryReport] = useState<InventoryReportData | null>(null);
  const [topProducts, setTopProducts] = useState<TopSellingProduct[]>([]);

  // P&L tab
  type PLPeriod = 'thisMonth' | 'lastMonth' | 'custom';
  const [plPeriod, setPlPeriod] = useState<PLPeriod>('thisMonth');
  const [plCustom, setPlCustom] = useState<CustomRange>({
    start: formatISODate(new Date(new Date().getFullYear(), new Date().getMonth(), 1)),
    end: formatISODate(new Date()),
  });
  const [plData, setPlData] = useState<FinancialSummary | null>(null);
  const [plExpenses, setPlExpenses] = useState<Expense[]>([]);
  const [plLoading, setPlLoading] = useState(false);

  // Cash Flow tab
  type CFPeriod = 'thisMonth' | 'lastMonth';
  const [cfPeriod, setCfPeriod] = useState<CFPeriod>('thisMonth');
  const [cfData, setCfData] = useState<FinancialSummary | null>(null);
  const [cfExpenses, setCfExpenses] = useState<Expense[]>([]);
  const [cfLoading, setCfLoading] = useState(false);

  // Aging tab
  const [agingData, setAgingData] = useState<AgingRow[]>([]);
  const [agingLoading, setAgingLoading] = useState(false);

  // By Product tab
  const [byProductData, setByProductData] = useState<SalesByProduct[]>([]);
  const [byProductLoading, setByProductLoading] = useState(false);

  // By Customer tab
  const [byCustomerData, setByCustomerData] = useState<SalesByCustomer[]>([]);
  const [byCustomerLoading, setByCustomerLoading] = useState(false);

  // ── Load overview ───────────────────────────────────────────────────────────

  const loadReports = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { startDate, endDate } = getDateRange(period);
      const [salesResponse, financialResponse, inventoryResponse, topProductsResponse] = await Promise.all([
        reportsService.getSalesReport(startDate, endDate),
        reportsService.getFinancialSummary(startDate, endDate),
        reportsService.getInventoryReport(),
        reportsService.getTopSellingProducts(startDate, endDate, 5),
      ]);
      setSalesReport(salesResponse.data ?? null);
      setFinancialSummary(financialResponse.data ?? null);
      setInventoryReport(inventoryResponse.data ?? null);
      setTopProducts(topProductsResponse.data ?? []);
    } catch (requestError) {
      console.error('Failed to load report data:', requestError);
      setError('Financial and operational reports could not be loaded. Please try again.');
    } finally {
      setLoading(false);
    }
  }, [period]);

  useEffect(() => {
    void loadReports();
  }, [loadReports]);

  // ── Load P&L ────────────────────────────────────────────────────────────────

  const loadPL = useCallback(async () => {
    setPlLoading(true);
    try {
      const range =
        plPeriod === 'thisMonth'
          ? getMonthRange(0)
          : plPeriod === 'lastMonth'
          ? getMonthRange(1)
          : { startDate: plCustom.start, endDate: plCustom.end };

      const [finResp, expResp] = await Promise.allSettled([
        reportsService.getFinancialSummary(range.startDate, range.endDate),
        api.get<ApiResponse<ReportListPayload<Expense>>>(`/expenses?limit=200&startDate=${range.startDate}&endDate=${range.endDate}&approvalStatus=approved`),
      ]);

      setPlData(finResp.status === 'fulfilled' ? finResp.value.data : null);

      if (expResp.status === 'fulfilled') {
        setPlExpenses(normalizeList(expResp.value.data?.data));
      } else {
        setPlExpenses([]);
      }
    } catch (err) {
      console.error('Failed to load P&L data', err);
    } finally {
      setPlLoading(false);
    }
  }, [plPeriod, plCustom]);

  useEffect(() => {
    if (activeTab === 'pl') void loadPL();
  }, [activeTab, loadPL]);

  // ── Load Cash Flow ──────────────────────────────────────────────────────────

  const loadCashFlow = useCallback(async () => {
    setCfLoading(true);
    try {
      const range = cfPeriod === 'thisMonth' ? getMonthRange(0) : getMonthRange(1);

      const [finResp, expResp] = await Promise.allSettled([
        reportsService.getFinancialSummary(range.startDate, range.endDate),
        api.get<ApiResponse<ReportListPayload<Expense>>>(`/expenses?limit=200&startDate=${range.startDate}&endDate=${range.endDate}&approvalStatus=approved`),
      ]);

      setCfData(finResp.status === 'fulfilled' ? finResp.value.data : null);

      if (expResp.status === 'fulfilled') {
        setCfExpenses(normalizeList(expResp.value.data?.data));
      } else {
        setCfExpenses([]);
      }
    } catch (err) {
      console.error('Failed to load cash flow data', err);
    } finally {
      setCfLoading(false);
    }
  }, [cfPeriod]);

  useEffect(() => {
    if (activeTab === 'cashflow') void loadCashFlow();
  }, [activeTab, loadCashFlow]);

  // ── Load Aging ──────────────────────────────────────────────────────────────

  useEffect(() => {
    if (activeTab !== 'aging') return;

    setAgingLoading(true);

    const buildAgingFromInvoices = async () => {
      // Fetch unpaid/partial/overdue/sent invoices (up to 500)
      const resp = await api.get<ApiResponse<ReportListPayload<InvoiceAgingCandidate>>>('/invoices?limit=500&status=overdue');
      const invoices = normalizeList(resp.data.data);

      const today = new Date();
      const map: Record<string, AgingRow> = {};

      for (const inv of invoices) {
        if (!inv.balance || Number(inv.balance) <= 0) continue;
        const dueDate = inv.dueDate ? new Date(inv.dueDate) : new Date(inv.invoiceDate);
        const daysPastDue = Math.max(0, Math.floor((today.getTime() - dueDate.getTime()) / 86_400_000));
        const balance = Number(inv.balance);
        const name: string = inv.customer?.companyName ?? inv.customer?.fullName ?? `Customer #${inv.customerId}`;

        if (!map[name]) {
          map[name] = { customerName: name, totalOutstanding: 0, days0to30: 0, days31to60: 0, days61to90: 0, days90plus: 0 };
        }

        map[name].totalOutstanding += balance;
        if (daysPastDue <= 30) map[name].days0to30 += balance;
        else if (daysPastDue <= 60) map[name].days31to60 += balance;
        else if (daysPastDue <= 90) map[name].days61to90 += balance;
        else map[name].days90plus += balance;
      }

      return Object.values(map).sort((a, b) => b.totalOutstanding - a.totalOutstanding);
    };

    api.get<ApiResponse<ReportListPayload<AgingReportDto>>>('/reports/customer-aging')
      .then((r) => {
      const rows = normalizeList(r.data.data);
        if (rows.length > 0) {
          setAgingData(
          rows.map((row) => ({
              customerName: row.customerName ?? row.customer_name ?? row.name ?? '',
              totalOutstanding: Number(row.totalOutstanding ?? row.total_outstanding ?? 0),
              days0to30: Number(row.days0to30 ?? row.days_0_30 ?? 0),
              days31to60: Number(row.days31to60 ?? row.days_31_60 ?? 0),
              days61to90: Number(row.days61to90 ?? row.days_61_90 ?? 0),
              days90plus: Number(row.days90plus ?? row.days_90_plus ?? 0),
            }))
          );
          setAgingLoading(false);
        } else {
          return buildAgingFromInvoices().then(setAgingData).finally(() => setAgingLoading(false));
        }
      })
      .catch(() => {
        buildAgingFromInvoices()
          .then(setAgingData)
          .catch(() => setAgingData([]))
          .finally(() => setAgingLoading(false));
      });
  }, [activeTab]);

  // ── Load By Product ──────────────────────────────────────────────────────────

  useEffect(() => {
    if (activeTab !== 'byProduct') return;
    setByProductLoading(true);
    const { startDate, endDate } = getDateRange(period);
    api.get<ApiResponse<ReportListPayload<SalesByProductDto>>>(`/reports/sales-by-product?startDate=${startDate}&endDate=${endDate}`)
      .then((r) => {
        const rows = normalizeList(r.data.data);
        if (rows.length > 0) {
          setByProductData(
            rows.map((row) => ({
              productName: row.productName || row.product_name || 'Unknown',
              unitsSold: Number(row.unitsSold ?? row.units_sold ?? 0),
              revenue: Number(row.revenue ?? 0),
              profitMargin: row.profitMargin == null && row.profit_margin == null
                ? null
                : Number(row.profitMargin ?? row.profit_margin),
            })).sort((a, b) => b.revenue - a.revenue)
          );
        } else {
          // Fallback: use topProducts if endpoint not available
          setByProductData(
            topProducts.map((p) => ({
              productName: p.product_name,
              unitsSold: Number(p.total_quantity ?? 0),
              revenue: Number(p.total_amount ?? 0),
              profitMargin: null,
            }))
          );
        }
        setByProductLoading(false);
      })
      .catch(() => {
        setByProductData(
          topProducts.map((p) => ({
            productName: p.product_name,
            unitsSold: Number(p.total_quantity ?? 0),
            revenue: Number(p.total_amount ?? 0),
            profitMargin: 0,
          }))
        );
        setByProductLoading(false);
      });
  }, [activeTab, period, topProducts]);

  // ── Load By Customer ──────────────────────────────────────────────────────────

  useEffect(() => {
    if (activeTab !== 'byCustomer') return;
    setByCustomerLoading(true);
    const { startDate, endDate } = getDateRange(period);
    api.get<ApiResponse<ReportListPayload<SalesByCustomerDto>>>(`/reports/sales-by-customer?startDate=${startDate}&endDate=${endDate}`)
      .then((r) => {
        const rows = normalizeList(r.data.data);
        setByCustomerData(
          rows.map((row) => ({
            customerName: row.customerName || row.customer_name || 'Unknown',
            ordersCount: Number(row.ordersCount ?? row.orders_count ?? 0),
            totalSpent: Number(row.totalSpent ?? row.total_spent ?? 0),
            lastOrderDate: row.lastOrderDate ?? row.last_order_date ?? '',
          })).sort((a, b) => b.totalSpent - a.totalSpent)
        );
        setByCustomerLoading(false);
      })
      .catch(() => {
        setByCustomerData([]);
        setByCustomerLoading(false);
      });
  }, [activeTab, period]);

  // ── Derived overview values ─────────────────────────────────────────────────

  const chartData = useMemo(() => groupSalesByDay(salesReport?.dailyBreakdown), [salesReport]);
  const maxRevenue = Math.max(...chartData.map((item) => Number(item.total ?? 0)), 1);

  const totalRevenue = Number(financialSummary?.revenue ?? 0);
  const totalExpenses = Number(financialSummary?.expenses ?? 0);
  const netProfit = financialSummary?.profit == null ? null : Number(financialSummary.profit);
  const profitMargin = financialSummary?.profitMargin == null ? null : Number(financialSummary.profitMargin);

  const reportCurrency = financialSummary?.currency ?? 'TZS';
  const kpis = [
    { label: 'Total revenue', value: formatCurrency(totalRevenue, reportCurrency), icon: DollarSign, color: 'bg-indigo-500', note: 'Net sales excl. tax', positive: totalRevenue >= 0 },
    { label: 'Operating expenses', value: formatCurrency(totalExpenses, reportCurrency), icon: TrendingDown, color: 'bg-red-500', note: 'Approved operating costs', positive: totalExpenses === 0 },
    { label: 'Net profit', value: netProfit === null ? 'Unavailable' : formatCurrency(netProfit, reportCurrency), icon: TrendingUp, color: netProfit !== null && netProfit < 0 ? 'bg-red-500' : 'bg-green-500', note: netProfit === null ? 'Missing cost history' : (netProfit >= 0 ? 'Profitable period' : 'Loss recorded'), positive: netProfit !== null && netProfit >= 0 },
    { label: 'Profit margin', value: profitMargin === null ? 'Unavailable' : `${profitMargin.toFixed(1)}%`, icon: FileText, color: profitMargin !== null && profitMargin < 0 ? 'bg-red-500' : 'bg-purple-500', note: profitMargin === null ? 'Missing cost history' : (profitMargin >= 0 ? 'Positive margin' : 'Negative margin'), positive: profitMargin !== null && profitMargin >= 0 },
  ];

  // ── P&L derived ─────────────────────────────────────────────────────────────

  const plRevenue = Number(plData?.revenue ?? 0);

  // Group expenses by category
  const plExpenseByCategory = useMemo(() => {
    const map: Record<string, number> = {};
    plExpenses.forEach((e) => {
      const cat = e.category?.name ?? 'Uncategorized';
      map[cat] = (map[cat] ?? 0) + Number(e.amount ?? 0);
    });
    return Object.entries(map).map(([category, amount]) => ({ category, amount }));
  }, [plExpenses]);

  const plTotalExpenses = plExpenseByCategory.reduce((s, r) => s + r.amount, 0);
  const plNetProfit = plData == null || plData.profit == null
    ? null
    : Number(plData.profit);

  // ── Cash Flow derived ───────────────────────────────────────────────────────

  const cfInflows = Number(cfData?.paymentsReceived ?? 0);
  const cfOutflows = cfExpenses.reduce((s, e) => s + Number(e.amount ?? 0), 0);
  const cfNet = cfInflows - cfOutflows;

  // ── VAT derived ─────────────────────────────────────────────────────────────

  const taxableSales = Number(financialSummary?.taxableSales ?? 0);
  const taxCollected = Number(financialSummary?.taxCollected ?? 0);

  // ── Tabs ─────────────────────────────────────────────────────────────────────

  const tabs: { key: TabKey; label: string }[] = [
    { key: 'overview', label: 'Overview' },
    { key: 'pl', label: 'Profit & Loss' },
    { key: 'cashflow', label: 'Cash Flow' },
    { key: 'vat', label: 'VAT / Tax' },
    { key: 'aging', label: 'Aging' },
    { key: 'byProduct', label: 'By Product' },
    { key: 'byCustomer', label: 'By Customer' },
  ];

  if (loading) {
    return <div className="rounded-xl border border-gray-200 bg-white p-8 text-center text-gray-500">Loading analytics...</div>;
  }

  if (error) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-red-700">
        <p className="font-medium">{error}</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* ── Header ────────────────────────────────────────────────────────── */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Reports & Analytics</h1>
          <p className="text-sm text-gray-500">Operational performance across sales, expenses, and inventory.</p>
        </div>
        {activeTab === 'overview' && (
          <div className="flex gap-2">
            {(['week', 'month', 'quarter', 'year'] as PeriodKey[]).map((item) => (
              <button
                key={item}
                onClick={() => setPeriod(item)}
                className={`rounded-lg px-3 py-1.5 text-sm font-medium capitalize ${period === item ? 'bg-indigo-600 text-white' : 'bg-white text-gray-600 border border-gray-200 hover:bg-gray-50'}`}
              >
                {item}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* ── Tab nav ───────────────────────────────────────────────────────── */}
      <div className="flex gap-1 rounded-xl border border-gray-200 bg-gray-50 p-1">
        {tabs.map((tab) => (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key)}
            className={`flex-1 rounded-lg px-3 py-2 text-sm font-medium transition ${
              activeTab === tab.key
                ? 'bg-white text-indigo-700 shadow-sm'
                : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* ════════════════════════════════════════════════════════════════════
          TAB: OVERVIEW
      ════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'overview' && (
        <>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            {kpis.map((kpi) => (
              <div key={kpi.label} className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
                <div className="mb-2 flex items-center justify-between">
                  <p className="text-sm text-gray-500">{kpi.label}</p>
                  <span className={`rounded-lg p-2 ${kpi.color}`}><kpi.icon className="h-4 w-4 text-white" /></span>
                </div>
                <p className="text-2xl font-bold text-gray-900">{kpi.value}</p>
                <p className={`mt-1 text-xs font-medium ${kpi.positive ? 'text-green-600' : 'text-red-500'}`}>
                  {kpi.note}
                </p>
              </div>
            ))}
          </div>

          <div className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
            <div className="mb-6 flex items-center justify-between">
              <h2 className="font-semibold text-gray-900">Revenue trend</h2>
              <span className="text-xs text-gray-500">{chartData.length} reporting days</span>
            </div>
            {chartData.length === 0 ? (
              <p className="text-sm text-gray-500">No sales activity was recorded in this period.</p>
            ) : (
              <div className="flex h-52 items-end gap-3">
                {chartData.map((item) => (
                  <div key={`${item.date}-${item.total}`} className="flex flex-1 flex-col items-center gap-2">
                    <div className="flex h-40 w-full items-end justify-center gap-1">
                      <div
                        className="w-full rounded-t-lg bg-indigo-500 transition-all hover:bg-indigo-600"
                        style={{ height: `${(Number(item.total) / maxRevenue) * 100}%` }}
                        title={`${item.date}: ${formatCurrency(Number(item.total))}`}
                      />
                    </div>
                    <span className="text-[10px] text-gray-500">{item.date}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
              <div className="mb-4 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Package className="h-5 w-5 text-indigo-600" />
                  <h2 className="font-semibold text-gray-900">Top-selling products</h2>
                </div>
                <ExportButton
                  filename="top-products"
                  data={topProducts.map((p) => ({
                    Product: p.product_name,
                    'Qty Sold': p.total_quantity,
                    Revenue: p.total_amount,
                  }))}
                />
              </div>
              <div className="space-y-4">
                {topProducts.length === 0 ? (
                  <p className="text-sm text-gray-500">No product sales yet for this period.</p>
                ) : (
                  topProducts.map((product, index) => {
                    const maxValue = Math.max(...topProducts.map((item) => Number(item.total_amount ?? 0)), 1);
                    const value = Number(product.total_amount ?? 0);
                    return (
                      <div key={`${product.product_id}-${index}`}>
                        <div className="mb-1 flex items-center justify-between gap-3 text-sm">
                          <span className="font-medium text-gray-800">{product.product_name}</span>
                          <span className="text-gray-500">{product.total_quantity} sold</span>
                        </div>
                        <div className="h-2 rounded-full bg-gray-100">
                          <div className="h-2 rounded-full bg-indigo-500" style={{ width: `${(value / maxValue) * 100}%` }} />
                        </div>
                        <p className="mt-1 text-xs text-gray-500">{formatCurrency(value)}</p>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            <div className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
              <div className="mb-4 flex items-center gap-2">
                <TrendingDown className="h-5 w-5 text-red-500" />
                <h2 className="font-semibold text-gray-900">Inventory health</h2>
              </div>
              <div className="space-y-4">
                {[
                  { label: 'Total stock value', value: formatCurrency(Number(inventoryReport?.totalValue ?? 0)) },
                  { label: 'Total items tracked', value: inventoryReport?.totalItems ?? 0 },
                  { label: 'Low-stock alerts', value: inventoryReport?.lowStockItems ?? 0 },
                  { label: 'Units on hand', value: inventoryReport?.totalQuantity ?? 0 },
                ].map((row) => (
                  <div key={row.label} className="flex items-center justify-between rounded-lg bg-gray-50 p-3">
                    <span className="text-sm text-gray-600">{row.label}</span>
                    <span className={`font-semibold ${row.label === 'Low-stock alerts' ? 'text-red-600' : 'text-gray-900'}`}>{row.value}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-semibold text-gray-900">Summary</h2>
              <span className="text-xs text-gray-500">{salesReport?.summary?.totalSales ?? 0} sales in period</span>
            </div>
            <div className="grid gap-4 md:grid-cols-3">
              <div className="rounded-lg bg-gray-50 p-4">
                <p className="text-sm text-gray-500">Gross revenue</p>
                <p className="mt-2 text-xl font-bold text-gray-900">{formatCurrency(Number(salesReport?.summary?.total ?? 0))}</p>
              </div>
              <div className="rounded-lg bg-gray-50 p-4">
                <p className="text-sm text-gray-500">Payments received</p>
                <p className="mt-2 text-xl font-bold text-gray-900">{formatCurrency(Number(financialSummary?.paymentsReceived ?? 0))}</p>
              </div>
              <div className="rounded-lg bg-gray-50 p-4">
                <p className="text-sm text-gray-500">Outstanding balance</p>
                <p className="mt-2 text-xl font-bold text-gray-900">{formatCurrency(Number(financialSummary?.outstandingInvoices ?? 0))}</p>
              </div>
            </div>
          </div>
        </>
      )}

      {/* ════════════════════════════════════════════════════════════════════
          TAB: PROFIT & LOSS
      ════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'pl' && (
        <div className="space-y-6">
          {/* Period selector */}
          <div className="flex flex-wrap items-center gap-3">
            {(['thisMonth', 'lastMonth', 'custom'] as PLPeriod[]).map((p) => (
              <button
                key={p}
                onClick={() => setPlPeriod(p)}
                className={`rounded-lg px-3 py-1.5 text-sm font-medium ${plPeriod === p ? 'bg-indigo-600 text-white' : 'border border-gray-200 bg-white text-gray-600 hover:bg-gray-50'}`}
              >
                {p === 'thisMonth' ? 'This month' : p === 'lastMonth' ? 'Last month' : 'Custom'}
              </button>
            ))}
            {plPeriod === 'custom' && (
              <div className="flex items-center gap-2">
                <input
                  type="date"
                  value={plCustom.start}
                  onChange={(e) => setPlCustom((c) => ({ ...c, start: e.target.value }))}
                  className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm"
                />
                <span className="text-gray-400">→</span>
                <input
                  type="date"
                  value={plCustom.end}
                  onChange={(e) => setPlCustom((c) => ({ ...c, end: e.target.value }))}
                  className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm"
                />
              </div>
            )}
          </div>

          {plLoading ? (
            <div className="rounded-xl border border-gray-200 bg-white p-8 text-center text-gray-500">Loading P&amp;L data...</div>
          ) : (
            <>
              {/* Net profit banner */}
              <div className={`rounded-xl border p-5 ${plNetProfit === null ? 'border-amber-200 bg-amber-50' : plNetProfit >= 0 ? 'border-green-200 bg-green-50' : 'border-red-200 bg-red-50'}`}>
                <p className="text-sm font-medium text-gray-500">Net Profit / Loss</p>
                <p className={`mt-1 text-3xl font-bold ${plNetProfit === null ? 'text-amber-700' : plNetProfit >= 0 ? 'text-green-700' : 'text-red-700'}`}>
                  {plNetProfit === null ? 'Unavailable' : `${plNetProfit >= 0 ? '+' : ''}${formatCurrency(plNetProfit)}`}
                </p>
                <p className="mt-1 text-sm text-gray-500">
                  {plNetProfit === null
                    ? `Profit is unavailable because sale cost history is incomplete (${plData?.missingCostUnits ?? 0} units lack recorded cost).`
                    : `Revenue less cost of goods sold and approved expenses (${formatCurrency(plTotalExpenses)}).`}
                </p>
              </div>

              {/* Revenue section */}
              <div className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
                <div className="mb-4 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <ArrowUpCircle className="h-5 w-5 text-green-500" />
                    <h2 className="font-semibold text-gray-900">Revenue</h2>
                  </div>
                  <ExportButton
                    filename="pl-revenue"
                    data={[{ Category: 'Total Sales Revenue', Amount: plRevenue }]}
                  />
                </div>
                <div className="rounded-lg bg-gray-50 p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-gray-600">Total sales revenue</span>
                    <span className="font-bold text-green-700">{formatCurrency(plRevenue)}</span>
                  </div>
                </div>
              </div>

              {/* Expenses section */}
              <div className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
                <div className="mb-4 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <ArrowDownCircle className="h-5 w-5 text-red-500" />
                    <h2 className="font-semibold text-gray-900">Expenses by category</h2>
                  </div>
                  <ExportButton
                    filename="pl-expenses"
                    data={plExpenseByCategory.map((r) => ({ Category: r.category, Amount: r.amount }))}
                  />
                </div>
                {plExpenseByCategory.length === 0 ? (
                  <p className="text-sm text-gray-500">No expense data for this period.</p>
                ) : (
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-gray-100">
                        <th className="py-2 text-left font-semibold text-gray-600">Category</th>
                        <th className="py-2 text-right font-semibold text-gray-600">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-50">
                      {plExpenseByCategory.map((row) => (
                        <tr key={row.category}>
                          <td className="py-2 text-gray-700">{row.category}</td>
                          <td className="py-2 text-right font-medium text-red-600">{formatCurrency(row.amount)}</td>
                        </tr>
                      ))}
                      <tr className="border-t border-gray-200 font-bold">
                        <td className="py-2 text-gray-900">Total expenses</td>
                        <td className="py-2 text-right text-red-700">{formatCurrency(plTotalExpenses)}</td>
                      </tr>
                    </tbody>
                  </table>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════════
          TAB: CASH FLOW
      ════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'cashflow' && (
        <div className="space-y-6">
          <div className="flex gap-3">
            {(['thisMonth', 'lastMonth'] as CFPeriod[]).map((p) => (
              <button
                key={p}
                onClick={() => setCfPeriod(p)}
                className={`rounded-lg px-3 py-1.5 text-sm font-medium ${cfPeriod === p ? 'bg-indigo-600 text-white' : 'border border-gray-200 bg-white text-gray-600 hover:bg-gray-50'}`}
              >
                {p === 'thisMonth' ? 'This month' : 'Last month'}
              </button>
            ))}
          </div>

          {cfLoading ? (
            <div className="rounded-xl border border-gray-200 bg-white p-8 text-center text-gray-500">Loading cash flow data...</div>
          ) : (
            <>
              {/* Net cash flow banner */}
              <div className={`rounded-xl border p-5 ${cfNet >= 0 ? 'border-blue-200 bg-blue-50' : 'border-orange-200 bg-orange-50'}`}>
                <p className="text-sm font-medium text-gray-500">Net Cash Flow</p>
                <p className={`mt-1 text-3xl font-bold ${cfNet >= 0 ? 'text-blue-700' : 'text-orange-700'}`}>
                  {cfNet >= 0 ? '+' : ''}{formatCurrency(cfNet)}
                </p>
                <p className="mt-1 text-sm text-gray-500">
                  Inflows {formatCurrency(cfInflows)} − Outflows {formatCurrency(cfOutflows)}
                </p>
              </div>

              <div className="grid gap-6 md:grid-cols-2">
                {/* Inflows */}
                <div className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
                  <div className="mb-4 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <ArrowUpCircle className="h-5 w-5 text-green-500" />
                      <h2 className="font-semibold text-gray-900">Inflows</h2>
                    </div>
                    <ExportButton
                      filename="cashflow-inflows"
                      data={[
                        { Source: 'Sales / Payments received', Amount: cfInflows },
                      ]}
                    />
                  </div>
                  <div className="rounded-lg bg-gray-50 p-4">
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-gray-600">Sales / Payments received</span>
                      <span className="font-bold text-green-700">{formatCurrency(cfInflows)}</span>
                    </div>
                  </div>
                </div>

                {/* Outflows */}
                <div className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
                  <div className="mb-4 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <ArrowDownCircle className="h-5 w-5 text-red-500" />
                      <h2 className="font-semibold text-gray-900">Outflows</h2>
                    </div>
                    <ExportButton
                      filename="cashflow-outflows"
                      data={cfExpenses.map((e) => ({
                        Description: e.description,
                        Category: e.category?.name ?? 'Uncategorized',
                        Amount: e.amount,
                        Date: e.expenseDate,
                      }))}
                    />
                  </div>
                  {cfExpenses.length === 0 ? (
                    <p className="text-sm text-gray-500">No outflow records for this period.</p>
                  ) : (
                    <div className="max-h-64 space-y-2 overflow-y-auto">
                      {cfExpenses.slice(0, 20).map((e, idx) => (
                        <div key={`${e.id ?? idx}`} className="flex items-center justify-between rounded-lg bg-gray-50 px-3 py-2 text-sm">
                          <span className="truncate text-gray-700">{e.description}</span>
                          <span className="ml-3 shrink-0 font-medium text-red-600">{formatCurrency(Number(e.amount ?? 0))}</span>
                        </div>
                      ))}
                      {cfExpenses.length > 20 && (
                        <p className="text-xs text-gray-400">Showing first 20 of {cfExpenses.length} records.</p>
                      )}
                    </div>
                  )}
                  <div className="mt-3 flex items-center justify-between border-t border-gray-100 pt-3 font-bold">
                    <span className="text-gray-900">Total outflows</span>
                    <span className="text-red-700">{formatCurrency(cfOutflows)}</span>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════════
          TAB: VAT / TAX
      ════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'vat' && (
        <div className="space-y-6">
          <div className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Receipt className="h-5 w-5 text-indigo-600" />
                <h2 className="font-semibold text-gray-900">VAT / Tax Summary</h2>
              </div>
              <ExportButton
                filename="vat-summary"
                data={[
                  { Item: 'Taxable sales total', Amount: taxableSales },
                  { Item: 'Tax recorded on sales', Amount: taxCollected },
                ]}
              />
            </div>

            <div className="space-y-4">
              <div className="flex items-center justify-between rounded-lg bg-gray-50 p-4">
                <div>
                  <p className="text-sm font-medium text-gray-700">Taxable sales total</p>
                  <p className="text-xs text-gray-400">Sales before recorded transaction tax and after discounts</p>
                </div>
                <p className="text-xl font-bold text-gray-900">{formatCurrency(taxableSales, reportCurrency)}</p>
              </div>

              <div className="flex items-center justify-between rounded-lg bg-indigo-50 p-4">
                <div>
                  <p className="text-sm font-medium text-indigo-700">Tax recorded on sales</p>
                  <p className="text-xs text-indigo-400">Sum of tax amounts recorded on completed sales</p>
                </div>
                <p className="text-xl font-bold text-indigo-700">{formatCurrency(taxCollected, reportCurrency)}</p>
              </div>
            </div>

            <div className="mt-4 rounded-lg border border-dashed border-gray-300 p-4">
              <p className="text-xs text-gray-500">
                Tax figures are taken from completed sales in the selected overview period. This is an operational summary, not a tax filing or payable calculation; it does not include purchase tax credits, refunds, or tax adjustments.
              </p>
            </div>
          </div>
        </div>
      )}
      {/* ════════════════════════════════════════════════════════════════════
          TAB: CUSTOMER AGING
      ════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'aging' && (
        <div className="space-y-6">
          <div className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Receipt className="h-5 w-5 text-orange-500" />
                <h2 className="font-semibold text-gray-900">Customer Aging Report</h2>
              </div>
              <ExportButton
                filename="customer-aging"
                data={agingData.map((row) => ({
                  'Customer': row.customerName,
                  'Total Outstanding': row.totalOutstanding,
                  '0-30 Days': row.days0to30,
                  '31-60 Days': row.days31to60,
                  '61-90 Days': row.days61to90,
                  '90+ Days': row.days90plus,
                }))}
              />
            </div>

            {agingLoading ? (
              <p className="text-sm text-gray-500">Loading aging data...</p>
            ) : agingData.length === 0 ? (
              <p className="text-sm text-gray-500">No outstanding invoices found.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-gray-200">
                      <th className="py-3 text-left font-semibold text-gray-600">Customer</th>
                      <th className="py-3 text-right font-semibold text-gray-600">Total Outstanding</th>
                      <th className="py-3 text-right font-semibold text-gray-600">0–30 Days</th>
                      <th className="py-3 text-right font-semibold text-gray-600">31–60 Days</th>
                      <th className="py-3 text-right font-semibold text-gray-600">61–90 Days</th>
                      <th className="py-3 text-right font-semibold text-gray-600">90+ Days</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50">
                    {agingData.map((row) => (
                      <tr key={row.customerName} className="hover:bg-gray-50">
                        <td className="py-3 font-medium text-gray-800">{row.customerName}</td>
                        <td className="py-3 text-right font-semibold text-gray-900">{formatCurrency(row.totalOutstanding)}</td>
                        <td className="py-3 text-right text-green-700">{formatCurrency(row.days0to30)}</td>
                        <td className="py-3 text-right text-yellow-700">{formatCurrency(row.days31to60)}</td>
                        <td className="py-3 text-right text-orange-600">{formatCurrency(row.days61to90)}</td>
                        <td className="py-3 text-right text-red-700">{formatCurrency(row.days90plus)}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 border-gray-200 font-bold">
                      <td className="py-3 text-gray-900">Totals</td>
                      <td className="py-3 text-right text-gray-900">{formatCurrency(agingData.reduce((s, r) => s + r.totalOutstanding, 0))}</td>
                      <td className="py-3 text-right text-green-700">{formatCurrency(agingData.reduce((s, r) => s + r.days0to30, 0))}</td>
                      <td className="py-3 text-right text-yellow-700">{formatCurrency(agingData.reduce((s, r) => s + r.days31to60, 0))}</td>
                      <td className="py-3 text-right text-orange-600">{formatCurrency(agingData.reduce((s, r) => s + r.days61to90, 0))}</td>
                      <td className="py-3 text-right text-red-700">{formatCurrency(agingData.reduce((s, r) => s + r.days90plus, 0))}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
      {/* ════════════════════════════════════════════════════════════════════
          TAB: BY PRODUCT
      ════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'byProduct' && (
        <div className="space-y-6">
          <div className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Package className="h-5 w-5 text-indigo-600" />
                <h2 className="font-semibold text-gray-900">Sales by Product</h2>
              </div>
              <ExportButton
                filename="sales-by-product"
                data={byProductData.map((row) => ({
                  'Product': row.productName,
                  'Units Sold': row.unitsSold,
                  'Revenue': row.revenue,
                  'Profit Margin %': row.profitMargin,
                }))}
              />
            </div>
            {byProductLoading ? (
              <p className="text-sm text-gray-500">Loading data...</p>
            ) : byProductData.length === 0 ? (
              <p className="text-sm text-gray-500">No product sales data for this period.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-gray-200">
                      <th className="py-3 text-left font-semibold text-gray-600">Product Name</th>
                      <th className="py-3 text-right font-semibold text-gray-600">Units Sold</th>
                      <th className="py-3 text-right font-semibold text-gray-600">Revenue</th>
                      <th className="py-3 text-right font-semibold text-gray-600">Profit Margin %</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50">
                    {byProductData.map((row) => (
                      <tr key={row.productName} className="hover:bg-gray-50">
                        <td className="py-3 font-medium text-gray-800">{row.productName}</td>
                        <td className="py-3 text-right text-gray-700">{row.unitsSold}</td>
                        <td className="py-3 text-right font-semibold text-gray-900">{formatCurrency(row.revenue)}</td>
                        <td className={`py-3 text-right font-medium ${row.profitMargin === null ? 'text-gray-500' : row.profitMargin >= 20 ? 'text-green-600' : row.profitMargin >= 10 ? 'text-yellow-600' : 'text-red-600'}`}>
                          {row.profitMargin === null ? 'N/A' : `${row.profitMargin.toFixed(1)}%`}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════════
          TAB: BY CUSTOMER
      ════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'byCustomer' && (
        <div className="space-y-6">
          <div className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FileText className="h-5 w-5 text-indigo-600" />
                <h2 className="font-semibold text-gray-900">Sales by Customer</h2>
              </div>
              <ExportButton
                filename="sales-by-customer"
                data={byCustomerData.map((row) => ({
                  'Customer Name': row.customerName,
                  'Orders Count': row.ordersCount,
                  'Total Spent': row.totalSpent,
                  'Last Order Date': row.lastOrderDate,
                }))}
              />
            </div>
            {byCustomerLoading ? (
              <p className="text-sm text-gray-500">Loading data...</p>
            ) : byCustomerData.length === 0 ? (
              <p className="text-sm text-gray-500">No customer sales data for this period.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-gray-200">
                      <th className="py-3 text-left font-semibold text-gray-600">Customer Name</th>
                      <th className="py-3 text-right font-semibold text-gray-600">Orders Count</th>
                      <th className="py-3 text-right font-semibold text-gray-600">Total Spent</th>
                      <th className="py-3 text-right font-semibold text-gray-600">Last Order Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50">
                    {byCustomerData.map((row) => (
                      <tr key={row.customerName} className="hover:bg-gray-50">
                        <td className="py-3 font-medium text-gray-800">{row.customerName}</td>
                        <td className="py-3 text-right text-gray-700">{row.ordersCount}</td>
                        <td className="py-3 text-right font-semibold text-gray-900">{formatCurrency(row.totalSpent)}</td>
                        <td className="py-3 text-right text-gray-500">{row.lastOrderDate ? new Date(row.lastOrderDate).toLocaleDateString() : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

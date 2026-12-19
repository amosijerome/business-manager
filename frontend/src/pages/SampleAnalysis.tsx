import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, BookOpen, HelpCircle, Info, RotateCcw, Sparkles } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';
import { formatCurrency } from '../utils/format';

type ProductField = 'unitsSold' | 'sellingPrice' | 'unitCost' | 'stockOnHand' | 'reorderLevel' | 'previousRevenue';
type ProductSample = {
  name: string;
  category: string;
  unit: string;
  unitsSold: number;
  sellingPrice: number;
  unitCost: number;
  stockOnHand: number;
  reorderLevel: number;
  previousRevenue: number;
};
type ProductDraft = Omit<ProductSample, ProductField> & Record<ProductField, string>;
type ExpenseField = 'amount';
type ExpenseSample = { category: string; description: string; amount: number };
type ExpenseDraft = Omit<ExpenseSample, ExpenseField> & Record<ExpenseField, string>;
type PurchaseSample = { reference: string; supplier: string; receivedOn: string; amount: number };

const scenarios = {
  grocery: {
    label: 'Neighborhood grocery',
    description: 'Everyday products with steady sales, a low-stock item, and one slow-moving item.',
    products: [
      { name: 'Rice · 5 kg', category: 'Staple foods', unit: 'bags', unitsSold: 32, sellingPrice: 28500, unitCost: 22000, stockOnHand: 15, reorderLevel: 12, previousRevenue: 684000 },
      { name: 'Fresh milk · 1 L', category: 'Dairy', unit: 'cartons', unitsSold: 90, sellingPrice: 2300, unitCost: 1500, stockOnHand: 18, reorderLevel: 24, previousRevenue: 184000 },
      { name: 'Cooking oil · 2 L', category: 'Staple foods', unit: 'bottles', unitsSold: 24, sellingPrice: 14500, unitCost: 10500, stockOnHand: 10, reorderLevel: 8, previousRevenue: 348000 },
      { name: 'Laundry detergent', category: 'Household', unit: 'packs', unitsSold: 6, sellingPrice: 9500, unitCost: 6500, stockOnHand: 20, reorderLevel: 5, previousRevenue: 76000 },
    ],
    expenses: [
      { category: 'Rent', description: 'Shop rent', amount: 180000 },
      { category: 'Utilities', description: 'Electricity and water', amount: 48000 },
      { category: 'Transport', description: 'Local deliveries', amount: 35000 },
    ],
    purchases: [
      { reference: 'PO-1042', supplier: 'Jambo Wholesale', receivedOn: 'Day 4 of sample period', amount: 420000 },
      { reference: 'PO-1051', supplier: 'Coast Food Suppliers', receivedOn: 'Day 12 of sample period', amount: 175000 },
    ],
    customerReceivables: 215000,
    supplierPayables: 350000,
  },
  fashion: {
    label: 'Fashion boutique',
    description: 'Clothing and accessories with seasonal demand and different stock levels.',
    products: [
      { name: 'Classic shirt', category: 'Clothing', unit: 'pieces', unitsSold: 22, sellingPrice: 32000, unitCost: 21000, stockOnHand: 16, reorderLevel: 8, previousRevenue: 576000 },
      { name: 'Summer dress', category: 'Clothing', unit: 'pieces', unitsSold: 8, sellingPrice: 65000, unitCost: 40000, stockOnHand: 4, reorderLevel: 6, previousRevenue: 390000 },
      { name: 'Everyday sneakers', category: 'Footwear', unit: 'pairs', unitsSold: 12, sellingPrice: 85000, unitCost: 62000, stockOnHand: 9, reorderLevel: 5, previousRevenue: 850000 },
      { name: 'Canvas tote bag', category: 'Accessories', unit: 'pieces', unitsSold: 3, sellingPrice: 24000, unitCost: 17000, stockOnHand: 25, reorderLevel: 5, previousRevenue: 120000 },
    ],
    expenses: [
      { category: 'Rent', description: 'Shop rent', amount: 320000 },
      { category: 'Staff', description: 'Staff wages', amount: 240000 },
      { category: 'Marketing', description: 'Social media promotion', amount: 60000 },
    ],
    purchases: [
      { reference: 'PO-2210', supplier: 'Urban Apparel Supply', receivedOn: 'Day 6 of sample period', amount: 680000 },
      { reference: 'PO-2234', supplier: 'Eastline Footwear', receivedOn: 'Day 14 of sample period', amount: 395000 },
    ],
    customerReceivables: 480000,
    supplierPayables: 295000,
  },
  electronics: {
    label: 'Electronics shop',
    description: 'Electronics with a sample pricing issue, showing how cost and stock affect review flags.',
    products: [
      { name: 'USB-C charger', category: 'Accessories', unit: 'pieces', unitsSold: 9, sellingPrice: 18000, unitCost: 21000, stockOnHand: 0, reorderLevel: 3, previousRevenue: 180000 },
      { name: 'Wireless headphones', category: 'Audio', unit: 'pieces', unitsSold: 14, sellingPrice: 95000, unitCost: 68000, stockOnHand: 7, reorderLevel: 4, previousRevenue: 950000 },
      { name: 'Power bank · 10,000 mAh', category: 'Accessories', unit: 'pieces', unitsSold: 5, sellingPrice: 52000, unitCost: 38000, stockOnHand: 8, reorderLevel: 4, previousRevenue: 260000 },
      { name: 'Bluetooth speaker', category: 'Audio', unit: 'pieces', unitsSold: 2, sellingPrice: 78000, unitCost: 51000, stockOnHand: 12, reorderLevel: 3, previousRevenue: 390000 },
    ],
    expenses: [
      { category: 'Rent', description: 'Shop rent', amount: 450000 },
      { category: 'Utilities', description: 'Electricity and internet', amount: 95000 },
      { category: 'Service', description: 'Equipment servicing', amount: 35000 },
    ],
    purchases: [
      { reference: 'PO-3408', supplier: 'Jambo Tech Distributors', receivedOn: 'Day 3 of sample period', amount: 1450000 },
      { reference: 'PO-3426', supplier: 'Brightline Electronics', receivedOn: 'Day 11 of sample period', amount: 870000 },
    ],
    customerReceivables: 920000,
    supplierPayables: 760000,
  },
} satisfies Record<string, {
  label: string;
  description: string;
  products: ProductSample[];
  expenses: ExpenseSample[];
  purchases: PurchaseSample[];
  customerReceivables: number;
  supplierPayables: number;
}>;

type ScenarioKey = keyof typeof scenarios;

const productFields: Array<{ key: ProductField; label: string }> = [
  { key: 'unitsSold', label: 'Units sold · sample period' },
  { key: 'sellingPrice', label: 'Selling price · each' },
  { key: 'unitCost', label: 'Cost to buy · each' },
  { key: 'stockOnHand', label: 'Stock left' },
  { key: 'reorderLevel', label: 'Reorder when at' },
  { key: 'previousRevenue', label: 'Sales · previous period' },
];

function toProductDraft(product: ProductSample): ProductDraft {
  return {
    ...product,
    unitsSold: String(product.unitsSold),
    sellingPrice: String(product.sellingPrice),
    unitCost: String(product.unitCost),
    stockOnHand: String(product.stockOnHand),
    reorderLevel: String(product.reorderLevel),
    previousRevenue: String(product.previousRevenue),
  };
}

function toExpenseDraft(expense: ExpenseSample): ExpenseDraft {
  return { ...expense, amount: String(expense.amount) };
}

function numericValue(value: string): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

function reviewSignals(product: ProductSample, revenue: number, grossProfit: number): string[] {
  const signals: string[] = [];
  if (product.unitsSold > 0 && product.stockOnHand === 0) signals.push('Sales recorded, but no stock remains');
  if (grossProfit < 0) signals.push('Sample selling price is below unit cost');
  if (product.reorderLevel > 0 && product.stockOnHand <= product.reorderLevel) signals.push('Stock is at or below the reorder point');
  if (product.unitsSold === 0 && product.stockOnHand > 0) signals.push('No sales recorded while stock remains');
  if (product.previousRevenue > 0 && revenue <= product.previousRevenue * 0.8) signals.push('Sales are down at least 20% vs the previous period');
  return signals;
}

function fieldClassName(): string {
  return 'mt-1.5 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-4 focus:ring-blue-100';
}

export function SampleAnalysis() {
  const user = useAuthStore((state) => state.user);
  const currency = user?.currency || 'TZS';
  const [scenarioKey, setScenarioKey] = useState<ScenarioKey>('grocery');
  const [products, setProducts] = useState<ProductDraft[]>(() =>
    scenarios.grocery.products.map(toProductDraft)
  );
  const [expenses, setExpenses] = useState<ExpenseDraft[]>(() =>
    scenarios.grocery.expenses.map(toExpenseDraft)
  );
  const scenario = scenarios[scenarioKey];

  useEffect(() => {
    document.title = 'Sample Business Analysis | Smart Risk';
  }, []);

  const calculatedProducts = useMemo(() => products.map((draft) => {
    const product = {
      ...draft,
      unitsSold: numericValue(draft.unitsSold),
      sellingPrice: numericValue(draft.sellingPrice),
      unitCost: numericValue(draft.unitCost),
      stockOnHand: numericValue(draft.stockOnHand),
      reorderLevel: numericValue(draft.reorderLevel),
      previousRevenue: numericValue(draft.previousRevenue),
    };
    const revenue = product.unitsSold * product.sellingPrice;
    const costOfGoods = product.unitsSold * product.unitCost;
    const grossProfit = revenue - costOfGoods;
    return {
      ...product,
      revenue,
      costOfGoods,
      grossProfit,
      margin: revenue > 0 ? (grossProfit / revenue) * 100 : null,
      stockValue: product.stockOnHand * product.unitCost,
      signals: reviewSignals(product, revenue, grossProfit),
    };
  }), [products]);

  const calculatedExpenses = useMemo(() => expenses.map((draft) => ({
    ...draft,
    amount: numericValue(draft.amount),
  })), [expenses]);

  const summary = useMemo(() => {
    const revenue = calculatedProducts.reduce((total, product) => total + product.revenue, 0);
    const costOfGoods = calculatedProducts.reduce((total, product) => total + product.costOfGoods, 0);
    const grossProfit = revenue - costOfGoods;
    const operatingExpenses = calculatedExpenses.reduce((total, expense) => total + expense.amount, 0);
    const reviewCount = calculatedProducts.filter((product) => product.signals.length > 0).length;
    const previousRevenue = calculatedProducts.reduce((total, product) => total + product.previousRevenue, 0);
    return {
      revenue,
      costOfGoods,
      grossProfit,
      grossMargin: revenue > 0 ? (grossProfit / revenue) * 100 : null,
      operatingExpenses,
      netProfit: grossProfit - operatingExpenses,
      stockValue: calculatedProducts.reduce((total, product) => total + product.stockValue, 0),
      reviewCount,
      purchaseTotal: scenario.purchases.reduce((total, purchase) => total + purchase.amount, 0),
      customerReceivables: scenario.customerReceivables,
      supplierPayables: scenario.supplierPayables,
      previousRevenue,
      revenueChangePercent: previousRevenue > 0 ? ((revenue - previousRevenue) / previousRevenue) * 100 : null,
    };
  }, [calculatedExpenses, calculatedProducts, scenario]);

  const selectScenario = (key: ScenarioKey) => {
    setScenarioKey(key);
    setProducts(scenarios[key].products.map(toProductDraft));
    setExpenses(scenarios[key].expenses.map(toExpenseDraft));
  };

  const updateProduct = (index: number, field: ProductField, value: string) => {
    setProducts((current) => current.map((product, productIndex) =>
      productIndex === index ? { ...product, [field]: value } : product
    ));
  };

  const updateExpense = (index: number, value: string) => {
    setExpenses((current) => current.map((expense, expenseIndex) =>
      expenseIndex === index ? { ...expense, amount: value } : expense
    ));
  };

  const resetScenario = () => selectScenario(scenarioKey);

  return (
    <div className="mx-auto max-w-[1320px] space-y-6 pb-8">
      <header className="surface-card overflow-hidden">
        <div className="grid gap-6 bg-gradient-to-br from-slate-950 via-blue-950 to-blue-800 p-6 text-white md:grid-cols-[1fr_auto] md:items-center md:p-9">
          <div className="max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-semibold">
                <Sparkles className="h-4 w-4" /> Sample preview · no records saved
              </span>
              <span className="rounded-full bg-emerald-300/15 px-3 py-1.5 text-xs font-semibold text-emerald-100">
                {currency} · sample currency
              </span>
            </div>
            <h1 className="mt-4 text-3xl font-bold tracking-tight sm:text-4xl">See how business data becomes decisions</h1>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-blue-100 sm:text-base">
              Try realistic examples for different types of shops. Change the sample values and see revenue, profit, stock value, and review signals update immediately.
            </p>
            <p className="mt-3 text-xs leading-5 text-blue-100/80">
              This is a learning preview, not your business data or a saved transaction. Amounts use your business currency format; sample values are not converted between currencies.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 md:justify-end">
            {user ? (
              <Link to="/dashboard" className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-blue-950 hover:bg-blue-50">
                Back to dashboard <ArrowRight className="h-4 w-4" />
              </Link>
            ) : (
              <>
                <Link to="/login" className="inline-flex min-h-11 items-center rounded-xl border border-white/30 px-4 py-2.5 text-sm font-semibold text-white hover:bg-white/10">
                  Sign in
                </Link>
                <Link to="/register" className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-blue-950 hover:bg-blue-50">
                  Create account <ArrowRight className="h-4 w-4" />
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <section className="grid gap-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(280px,.7fr)]">
        <div className="surface-card p-5 md:p-6">
          <div className="flex items-start gap-3">
            <span className="rounded-xl bg-blue-50 p-2.5 text-blue-700"><BookOpen className="h-5 w-5" /></span>
            <div>
              <h2 className="text-lg font-bold text-slate-950">Choose an example business</h2>
              <p className="mt-1 text-sm leading-6 text-slate-600">The same calculations work for different retail categories. Choose one to load its sample products and costs.</p>
            </div>
          </div>
          <label htmlFor="sample-scenario" className="mt-5 block text-sm font-semibold text-slate-800">Business example</label>
          <div className="mt-1.5 flex flex-col gap-3 sm:flex-row">
            <select
              id="sample-scenario"
              value={scenarioKey}
              onChange={(event) => selectScenario(event.target.value as ScenarioKey)}
              className={fieldClassName()}
            >
              {Object.entries(scenarios).map(([key, item]) => (
                <option key={key} value={key}>{item.label}</option>
              ))}
            </select>
            <button type="button" onClick={resetScenario} className="secondary-button min-h-11 shrink-0">
              <RotateCcw className="h-4 w-4" /> Reset example
            </button>
          </div>
          <p className="mt-3 text-sm text-slate-600">{scenario.description}</p>
        </div>

        <aside className="surface-card border-blue-100 bg-blue-50/60 p-5 md:p-6" aria-labelledby="sample-steps-title">
          <h2 id="sample-steps-title" className="font-bold text-slate-950">How to use this preview</h2>
          <ol className="mt-3 space-y-2.5 text-sm leading-5 text-slate-700">
            <li><span className="font-semibold text-blue-800">1.</span> Choose a shop example above.</li>
            <li><span className="font-semibold text-blue-800">2.</span> Change any sample sales, costs, stock, or expense values.</li>
            <li><span className="font-semibold text-blue-800">3.</span> Review the updated results and the reasons behind each signal.</li>
          </ol>
          <p className="mt-3 text-xs leading-5 text-slate-600">Sample entries recalculate in the browser; changes are not sent to the server or saved.</p>
        </aside>
      </section>

      <section aria-labelledby="sample-results-title">
        <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
          <div>
            <p className="muted-label text-blue-700">Calculated from the sample inputs</p>
            <h2 id="sample-results-title" className="mt-1 text-xl font-bold text-slate-950">Business snapshot</h2>
          </div>
          <p className="text-xs text-slate-500">Sample period: 30 days · estimates, not accounting statements</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[
            { label: 'Sales revenue', value: formatCurrency(summary.revenue, currency), note: summary.revenueChangePercent === null
              ? 'Units sold × selling price'
              : `${summary.revenueChangePercent >= 0 ? '+' : ''}${summary.revenueChangePercent.toFixed(1)}% vs previous sample period` },
            { label: 'Estimated gross profit', value: formatCurrency(summary.grossProfit, currency), note: 'Revenue − estimated cost of goods' },
            { label: 'Estimated net profit', value: formatCurrency(summary.netProfit, currency), note: 'Gross profit − sample expenses' },
            { label: 'Inventory value at cost', value: formatCurrency(summary.stockValue, currency), note: 'Remaining units × unit cost' },
          ].map((metric) => (
            <article key={metric.label} className="surface-card min-w-0 p-4 md:p-5">
              <p className="text-sm font-medium text-slate-600">{metric.label}</p>
              <p className="mt-2 break-words text-xl font-bold tracking-tight text-slate-950 sm:text-2xl">{metric.value}</p>
              <p className="mt-2 text-xs leading-5 text-slate-500">{metric.note}</p>
            </article>
          ))}
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {[
            { label: 'Cost of goods sold', value: formatCurrency(summary.costOfGoods, currency) },
            { label: 'Sample purchases received', value: formatCurrency(summary.purchaseTotal, currency) },
            { label: 'Operating expenses', value: formatCurrency(summary.operatingExpenses, currency) },
            { label: 'Customer balances due', value: formatCurrency(summary.customerReceivables, currency) },
            { label: 'Supplier balances due', value: formatCurrency(summary.supplierPayables, currency) },
            { label: 'Gross margin', value: summary.grossMargin === null ? 'No sales entered' : `${summary.grossMargin.toFixed(1)}%` },
          ].map((metric) => (
            <div key={metric.label} className="rounded-xl border border-slate-200 bg-white px-4 py-3">
              <p className="text-xs font-medium text-slate-500">{metric.label}</p>
              <p className="mt-1 break-words text-base font-bold text-slate-900">{metric.value}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="surface-card p-5 md:p-6" aria-labelledby="sample-products-title">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="muted-label text-blue-700">Products · sales · inventory</p>
            <h2 id="sample-products-title" className="mt-1 text-xl font-bold text-slate-950">Try changing product details</h2>
            <p className="mt-1 max-w-3xl text-sm leading-6 text-slate-600">Edit the examples to see their revenue, estimated profit, margin, stock value, and review signals recalculate.</p>
          </div>
          <div className="rounded-xl bg-slate-50 px-3 py-2 text-sm text-slate-700" aria-live="polite">
            <span className="font-bold">{summary.reviewCount}</span> of {calculatedProducts.length} products have a sample review signal
          </div>
        </div>

        <div className="mt-5 grid gap-4 xl:grid-cols-2">
          {calculatedProducts.map((product, index) => (
            <article key={`${scenarioKey}-${product.name}`} className="rounded-2xl border border-slate-200 p-4 md:p-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{product.category}</p>
                  <h3 className="mt-1 text-base font-bold text-slate-950">{product.name}</h3>
                </div>
                {product.signals.length ? (
                  <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-900">Review suggested</span>
                ) : (
                  <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-900">No sample flags</span>
                )}
              </div>

              <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {productFields.map(({ key, label }) => {
                  const inputLabel = key === 'unitsSold' ? `${label} (${product.unit})` : label;
                  return (
                    <label key={key} className="block text-xs font-semibold leading-5 text-slate-700">
                      {inputLabel}
                      <input
                        type="number"
                        min="0"
                        step="any"
                        inputMode="decimal"
                        value={products[index][key]}
                        onChange={(event) => updateProduct(index, key, event.target.value)}
                        className={fieldClassName()}
                        aria-label={`${inputLabel} for ${product.name}`}
                      />
                    </label>
                  );
                })}
              </div>

              <dl className="mt-4 grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-3 sm:grid-cols-4">
                <div>
                  <dt className="text-xs text-slate-500">Revenue</dt>
                  <dd className="mt-1 break-words text-sm font-bold text-slate-900">{formatCurrency(product.revenue, currency)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Gross profit</dt>
                  <dd className={`mt-1 break-words text-sm font-bold ${product.grossProfit < 0 ? 'text-red-700' : 'text-slate-900'}`}>{formatCurrency(product.grossProfit, currency)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Gross margin</dt>
                  <dd className="mt-1 text-sm font-bold text-slate-900">{product.margin === null ? 'No sales entered' : `${product.margin.toFixed(1)}%`}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Stock value at cost</dt>
                  <dd className="mt-1 break-words text-sm font-bold text-slate-900">{formatCurrency(product.stockValue, currency)}</dd>
                </div>
              </dl>

              {product.signals.length > 0 && (
                <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3">
                  <p className="text-xs font-bold uppercase tracking-wide text-amber-950">Why this item is flagged</p>
                  <ul className="mt-1 list-inside list-disc space-y-1 text-sm leading-5 text-amber-900">
                    {product.signals.map((signal) => <li key={signal}>{signal}</li>)}
                  </ul>
                </div>
              )}
            </article>
          ))}
        </div>
        {summary.reviewCount === 0 && (
          <p className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900" role="status">
            No sample review signals are present. Try reducing stock below the reorder level or changing sales and costs to see how the explanation changes.
          </p>
        )}
      </section>

      <section className="grid gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(280px,.85fr)]">
        <div className="surface-card p-5 md:p-6" aria-labelledby="sample-purchases-title">
          <p className="muted-label text-blue-700">Purchases and suppliers</p>
          <h2 id="sample-purchases-title" className="mt-1 text-xl font-bold text-slate-950">Example goods received</h2>
          <p className="mt-1 text-sm leading-6 text-slate-600">These sample purchase records contribute to the purchases total above.</p>
          <ul className="mt-4 divide-y divide-slate-100">
            {scenario.purchases.map((purchase) => (
              <li key={purchase.reference} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <p className="text-sm font-semibold text-slate-900">{purchase.supplier}</p>
                  <p className="mt-0.5 text-xs text-slate-500">{purchase.reference} · received {purchase.receivedOn}</p>
                </div>
                <p className="text-sm font-bold text-slate-900">{formatCurrency(purchase.amount, currency)}</p>
              </li>
            ))}
          </ul>
          <p className="mt-3 rounded-xl bg-slate-50 p-3 text-sm text-slate-700">
            Received purchase total: <strong>{formatCurrency(summary.purchaseTotal, currency)}</strong>
          </p>
          <p className="mt-3 text-xs leading-5 text-slate-500">A purchase is not subtracted again from profit here. The estimated cost of sold items is already used in gross profit.</p>
        </div>

        <aside className="surface-card p-5 md:p-6" aria-labelledby="sample-balances-title">
          <p className="muted-label text-blue-700">Customer and supplier balances</p>
          <h2 id="sample-balances-title" className="mt-1 text-xl font-bold text-slate-950">Example outstanding amounts</h2>
          <dl className="mt-4 space-y-3">
            <div className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 p-3">
              <dt className="text-sm text-slate-700">Customers owe the shop</dt>
              <dd className="text-sm font-bold text-slate-950">{formatCurrency(summary.customerReceivables, currency)}</dd>
            </div>
            <div className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 p-3">
              <dt className="text-sm text-slate-700">The shop owes suppliers</dt>
              <dd className="text-sm font-bold text-slate-950">{formatCurrency(summary.supplierPayables, currency)}</dd>
            </div>
          </dl>
          <p className="mt-3 text-xs leading-5 text-slate-600">These balances are shown separately for cash-flow awareness. They are not added to or deducted from this sample profit estimate.</p>
        </aside>
      </section>

      <section className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(280px,.8fr)]">
        <div className="surface-card p-5 md:p-6" aria-labelledby="sample-expenses-title">
          <p className="muted-label text-blue-700">Expenses</p>
          <h2 id="sample-expenses-title" className="mt-1 text-xl font-bold text-slate-950">See how costs affect net profit</h2>
          <p className="mt-1 text-sm leading-6 text-slate-600">These example operating expenses are treated as approved for this preview. Change an amount to update the net profit above.</p>
          <div className="mt-4 space-y-3">
            {calculatedExpenses.map((expense, index) => (
              <label key={expense.description} className="flex flex-col gap-2 rounded-xl border border-slate-200 p-3 sm:flex-row sm:items-center sm:justify-between">
                <span>
                  <span className="block text-sm font-semibold text-slate-900">{expense.description}</span>
                  <span className="block text-xs text-slate-500">{expense.category}</span>
                </span>
                <span className="w-full sm:max-w-56">
                  <span className="sr-only">Expense amount for {expense.description}</span>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    inputMode="decimal"
                    value={expenses[index].amount}
                    onChange={(event) => updateExpense(index, event.target.value)}
                    className={fieldClassName()}
                    aria-label={`Expense amount for ${expense.description}`}
                  />
                </span>
              </label>
            ))}
          </div>
          <p className="mt-3 rounded-lg bg-slate-50 p-3 text-sm text-slate-700">
            Sample operating expenses: <strong>{formatCurrency(summary.operatingExpenses, currency)}</strong>
          </p>
        </div>

        <aside className="surface-card p-5 md:p-6" aria-labelledby="sample-formula-title">
          <div className="flex items-center gap-2">
            <HelpCircle className="h-5 w-5 text-blue-700" />
            <h2 id="sample-formula-title" className="text-lg font-bold text-slate-950">What do these results mean?</h2>
          </div>
          <dl className="mt-4 space-y-4 text-sm leading-6">
            <div>
              <dt className="font-semibold text-slate-900">Sales revenue</dt>
              <dd className="text-slate-600">Units sold multiplied by the selling price entered for each product.</dd>
            </div>
            <div>
              <dt className="font-semibold text-slate-900">Gross profit</dt>
              <dd className="text-slate-600">Sales revenue minus estimated product cost for the units sold.</dd>
            </div>
            <div>
              <dt className="font-semibold text-slate-900">Net profit estimate</dt>
              <dd className="text-slate-600">Gross profit minus the example operating expenses on this page.</dd>
            </div>
            <div>
              <dt className="font-semibold text-slate-900">Inventory value</dt>
              <dd className="text-slate-600">Current sample stock multiplied by the entered unit cost. It is not cash or profit.</dd>
            </div>
          </dl>
          <p className="mt-4 rounded-xl border border-blue-100 bg-blue-50 p-3 text-xs leading-5 text-blue-950">
            <Info className="mr-1 inline h-4 w-4 align-text-bottom" />
            These examples exclude tax, discounts, returns, unpaid invoices, and other adjustments. Sample review flags explain basic sales, cost, and stock signals; they are not a forecast or the live risk score.
          </p>
        </aside>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 md:p-6" aria-labelledby="sample-next-title">
        <h2 id="sample-next-title" className="text-lg font-bold text-slate-950">Ready to use your own business records?</h2>
        <p className="mt-1 text-sm leading-6 text-slate-600">Sample changes are not transferred. Enter real business data in the appropriate workspace to have the system analyze it.</p>
        <div className="mt-4 flex flex-wrap gap-2">
          {user ? (
            <>
              <Link to="/products" className="secondary-button min-h-11">Add products <ArrowRight className="h-4 w-4" /></Link>
              <Link to="/pos" className="secondary-button min-h-11">Record a sale <ArrowRight className="h-4 w-4" /></Link>
              <Link to="/expenses" className="secondary-button min-h-11">Record an expense <ArrowRight className="h-4 w-4" /></Link>
              <Link to="/reports" className="secondary-button min-h-11">View reports <ArrowRight className="h-4 w-4" /></Link>
            </>
          ) : (
            <>
              <Link to="/register" className="primary-button min-h-11">Create an account <ArrowRight className="h-4 w-4" /></Link>
              <Link to="/login" className="secondary-button min-h-11">Sign in <ArrowRight className="h-4 w-4" /></Link>
            </>
          )}
        </div>
      </section>
    </div>
  );
}

export interface WeeklySales {
  weekStart: string;
  sales: number;
  collections: number;
  count: number;
}

export interface ForecastWeek {
  weekStart: string;
  sales: number;
  collections: number;
}

export interface SalesForecast {
  history: WeeklySales[];
  forecast: ForecastWeek[];
  trendPercent: number;
  collectionRate: number;
  confidence: 'low' | 'medium' | 'high';
}

export interface ReorderSuggestionInput {
  productId: number;
  productName: string;
  sku: string;
  currentStock: number;
  reorderLevel: number;
  averageDailySales?: number;
}

export interface ReorderSuggestion {
  productId: number;
  productName: string;
  sku: string;
  currentStock: number;
  reorderLevel: number;
  averageDailySales: number;
  suggestedOrderQty: number;
  urgency: 'high' | 'medium' | 'low';
  reason: string;
}

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

export function startOfUtcWeek(date: Date): Date {
  const result = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const daysSinceMonday = (result.getUTCDay() + 6) % 7;
  result.setUTCDate(result.getUTCDate() - daysSinceMonday);
  return result;
}

export function nextScheduledAt(cadence: 'weekly' | 'monthly', from: Date): Date {
  const next = new Date(from);
  if (cadence === 'weekly') {
    next.setUTCDate(next.getUTCDate() + 7);
    return next;
  }

  const day = next.getUTCDate();
  next.setUTCDate(1);
  next.setUTCMonth(next.getUTCMonth() + 1);
  const lastDayOfMonth = new Date(Date.UTC(next.getUTCFullYear(), next.getUTCMonth() + 1, 0)).getUTCDate();
  next.setUTCDate(Math.min(day, lastDayOfMonth));
  return next;
}

export function buildSalesForecast(
  weeklySales: WeeklySales[],
  currentWeekStart: Date,
  collectedSales: number,
  grossSales: number
): SalesForecast {
  const historyStart = new Date(currentWeekStart.getTime() - 12 * WEEK_MS);
  const byWeek = new Map(weeklySales.map((week) => [week.weekStart, week]));
  const history = Array.from({ length: 12 }, (_, index) => {
    const date = new Date(historyStart.getTime() + index * WEEK_MS);
    const weekStart = date.toISOString().slice(0, 10);
    return byWeek.get(weekStart) ?? { weekStart, sales: 0, collections: 0, count: 0 };
  });
  const values = history.map((week) => week.sales);
  const meanIndex = (values.length - 1) / 2;
  const meanSales = values.reduce((total, value) => total + value, 0) / values.length;
  const numerator = values.reduce((total, value, index) => total + (index - meanIndex) * (value - meanSales), 0);
  const denominator = values.reduce((total, _value, index) => total + (index - meanIndex) ** 2, 0);
  const slope = denominator ? numerator / denominator : 0;
  const collectionRate = grossSales > 0 ? Math.min(1, Math.max(0, collectedSales / grossSales)) : 0;

  const forecast = Array.from({ length: 4 }, (_, index) => {
    const predicted = Math.max(0, meanSales + slope * (values.length + index - meanIndex));
    const weekStart = new Date(currentWeekStart.getTime() + index * WEEK_MS).toISOString().slice(0, 10);
    return {
      weekStart,
      sales: Math.round(predicted * 100) / 100,
      collections: Math.round(predicted * collectionRate * 100) / 100,
    };
  });

  const priorFourWeeks = values.slice(0, 4).reduce((total, value) => total + value, 0);
  const recentFourWeeks = values.slice(-4).reduce((total, value) => total + value, 0);
  const trendPercent = priorFourWeeks > 0
    ? ((recentFourWeeks - priorFourWeeks) / priorFourWeeks) * 100
    : recentFourWeeks > 0 ? 100 : 0;
  const activeWeeks = history.filter((week) => week.count > 0).length;

  return {
    history,
    forecast,
    trendPercent: Math.round(trendPercent * 10) / 10,
    collectionRate: Math.round(collectionRate * 1000) / 10,
    confidence: activeWeeks >= 8 ? 'high' : activeWeeks >= 4 ? 'medium' : 'low',
  };
}

export function buildReorderSuggestions(
  products: ReorderSuggestionInput[]
): ReorderSuggestion[] {
  return products
    .filter((product) => product.reorderLevel > 0)
    .map((product) => {
      const averageDailySales = Math.max(product.averageDailySales ?? Math.max(1, product.reorderLevel / 3), 0.1);
      const leadDays = Math.max(7, Math.ceil(product.reorderLevel / Math.max(averageDailySales, 1)));
      const targetStock = Math.max(product.reorderLevel, Math.ceil(averageDailySales * leadDays));
      const suggestedOrderQty = Math.max(0, targetStock - product.currentStock);
      const urgency: ReorderSuggestion['urgency'] = product.currentStock <= product.reorderLevel * 0.5 ? 'high'
        : product.currentStock <= product.reorderLevel ? 'medium' : 'low';

      return {
        productId: product.productId,
        productName: product.productName,
        sku: product.sku,
        currentStock: product.currentStock,
        reorderLevel: product.reorderLevel,
        averageDailySales,
        suggestedOrderQty,
        urgency,
        reason: `${product.currentStock} units on hand against a reorder level of ${product.reorderLevel} and projected demand of ${averageDailySales.toFixed(1)} units/day.`,
      };
    })
    .filter((product) => product.suggestedOrderQty > 0)
    .sort((left, right) => {
      const urgencyOrder: Record<ReorderSuggestion['urgency'], number> = { high: 0, medium: 1, low: 2 };
      const urgencyGap = urgencyOrder[left.urgency] - urgencyOrder[right.urgency];
      if (urgencyGap !== 0) return urgencyGap;
      return right.suggestedOrderQty - left.suggestedOrderQty;
    });
}

export function unusualAmountThreshold(
  count: number,
  average: number | null,
  standardDeviation: number | null
): number | null {
  if (count < 20 || average === null || standardDeviation === null || !Number.isFinite(average) || !Number.isFinite(standardDeviation)) {
    return null;
  }
  return Math.max(0, average + 3 * standardDeviation);
}

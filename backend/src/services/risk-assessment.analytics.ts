export interface RetailRiskInput {
  productId: number;
  name: string;
  sku: string | null;
  categoryName: string | null;
  unit: string;
  currentStock: number;
  reorderLevel: number;
  costPrice: number;
  sellingPrice: number;
  unitsSold: number;
  revenue: number;
  previousRevenue: number;
}

export interface RetailProductRisk extends RetailRiskInput {
  averageDailySales: number;
  stockCoverDays: number | null;
  stockValueAtCost: number | null;
  estimatedGrossProfit: number | null;
  estimatedGrossMarginPercent: number | null;
  performance: 'good' | 'average' | 'poor';
  riskLevel: 'high' | 'medium' | 'low';
  riskReasons: string[];
  recommendation: string;
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((left, right) => left - right);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[middle - 1] + sorted[middle]) / 2
    : sorted[middle];
}

export function assessRetailProductRisks(
  products: RetailRiskInput[],
  periodDays: number
): RetailProductRisk[] {
  const categoryBenchmarks = new Map<string, { velocities: number[]; stockValues: number[] }>();

  for (const product of products) {
    const category = product.categoryName ?? 'Uncategorized';
    const benchmark = categoryBenchmarks.get(category) ?? { velocities: [], stockValues: [] };
    if (product.unitsSold > 0) benchmark.velocities.push(product.unitsSold);
    if (product.currentStock > 0 && product.costPrice > 0) {
      benchmark.stockValues.push(product.currentStock * product.costPrice);
    }
    categoryBenchmarks.set(category, benchmark);
  }

  return products.map((product) => {
    const averageDailySales = product.unitsSold / periodDays;
    const stockCoverDays = averageDailySales > 0
      ? product.currentStock / averageDailySales
      : null;
    const stockValueAtCost = product.costPrice > 0
      ? product.currentStock * product.costPrice
      : null;
    const estimatedGrossProfit = product.costPrice > 0
      ? product.revenue - (product.unitsSold * product.costPrice)
      : null;
    const estimatedGrossMarginPercent = product.revenue > 0 && estimatedGrossProfit !== null
      ? (estimatedGrossProfit / product.revenue) * 100
      : null;

    const benchmark = categoryBenchmarks.get(product.categoryName ?? 'Uncategorized');
    const medianVelocity = median(benchmark?.velocities ?? []);
    const medianStockValue = median(benchmark?.stockValues ?? []);
    const belowCategoryVelocity = medianVelocity !== null &&
      product.unitsSold > 0 &&
      product.unitsSold < medianVelocity;
    const highCapitalSlowMover = belowCategoryVelocity &&
      stockValueAtCost !== null &&
      medianStockValue !== null &&
      stockValueAtCost > medianStockValue;
    const noSalesWithStock = product.currentStock > 0 && product.unitsSold === 0;
    const decliningSales = product.previousRevenue > 0 &&
      product.revenue <= product.previousRevenue * 0.8;
    const outOfStockWithSales = product.currentStock === 0 && product.unitsSold > 0;

    const riskReasons: string[] = [];
    if (outOfStockWithSales) riskReasons.push('Recorded sales in this period, but no stock is currently available.');
    else if (product.reorderLevel > 0 && product.currentStock <= product.reorderLevel) {
      riskReasons.push('Stock is at or below the product reorder level.');
    }
    if (noSalesWithStock) {
      riskReasons.push(`No sales were recorded in the selected ${periodDays}-day period.`);
    } else if (highCapitalSlowMover) {
      riskReasons.push('Sales are below the category median while above-median capital remains in stock.');
    } else if (belowCategoryVelocity && product.currentStock > 0) {
      riskReasons.push('Sales are below the median for products in this category.');
    }
    if (decliningSales) riskReasons.push('Recorded sales revenue fell by at least 20% from the previous period.');
    if (estimatedGrossProfit !== null && estimatedGrossProfit < 0) {
      riskReasons.push('Estimated sales revenue is below cost at the currently recorded unit cost.');
    }

    const performance: RetailProductRisk['performance'] =
      noSalesWithStock || highCapitalSlowMover ||
      (estimatedGrossProfit !== null && estimatedGrossProfit < 0)
        ? 'poor'
        : product.unitsSold > 0 &&
          estimatedGrossProfit !== null &&
          estimatedGrossProfit > 0 &&
          (medianVelocity === null || product.unitsSold >= medianVelocity)
          ? 'good'
          : 'average';

    const riskLevel: RetailProductRisk['riskLevel'] =
      outOfStockWithSales || (estimatedGrossProfit !== null && estimatedGrossProfit < 0)
        ? 'high'
        : riskReasons.length > 0
          ? 'medium'
          : 'low';

    let recommendation = 'Continue monitoring sales, margin, and stock levels.';
    if (outOfStockWithSales || (product.reorderLevel > 0 && product.currentStock <= product.reorderLevel)) {
      recommendation = 'Review recent demand and supplier lead time before deciding whether to replenish.';
    } else if (estimatedGrossProfit !== null && estimatedGrossProfit < 0) {
      recommendation = 'Verify the selling price, discounts, and current supplier cost before the next purchase or sale.';
    } else if (noSalesWithStock || highCapitalSlowMover || belowCategoryVelocity) {
      recommendation = 'Review stock age, pricing, placement, and seasonality before reordering.';
    } else if (decliningSales) {
      recommendation = 'Check for seasonality or missing records and compare sales before changing purchase plans.';
    }

    return {
      ...product,
      averageDailySales,
      stockCoverDays,
      stockValueAtCost,
      estimatedGrossProfit,
      estimatedGrossMarginPercent,
      performance,
      riskLevel,
      riskReasons,
      recommendation,
    };
  });
}

import { assessRetailProductRisks, RetailRiskInput } from './risk-assessment.analytics';

const product = (overrides: Partial<RetailRiskInput> = {}): RetailRiskInput => ({
  productId: 1,
  name: 'Rice',
  sku: 'RICE-1',
  categoryName: 'Food',
  unit: 'kg',
  currentStock: 20,
  reorderLevel: 5,
  costPrice: 8,
  sellingPrice: 10,
  unitsSold: 40,
  revenue: 400,
  previousRevenue: 400,
  ...overrides,
});

describe('assessRetailProductRisks', () => {
  it('uses the selected period for sales velocity and reports estimated margin from current cost', () => {
    const [result] = assessRetailProductRisks([product()], 20);

    expect(result.averageDailySales).toBe(2);
    expect(result.stockCoverDays).toBe(10);
    expect(result.estimatedGrossProfit).toBe(80);
    expect(result.estimatedGrossMarginPercent).toBe(20);
    expect(result.performance).toBe('good');
  });

  it('flags unsold stock and avoids treating a missing prior baseline as declining sales', () => {
    const results = assessRetailProductRisks([
      product(),
      product({
        productId: 2,
        name: 'Slow stock',
        currentStock: 200,
        unitsSold: 0,
        revenue: 0,
        previousRevenue: 0,
      }),
    ], 30);
    const slowProduct = results.find((item) => item.productId === 2)!;

    expect(slowProduct.performance).toBe('poor');
    expect(slowProduct.riskReasons).toContain('No sales were recorded in the selected 30-day period.');
    expect(slowProduct.riskReasons).not.toContain('Recorded sales revenue fell by at least 20% from the previous period.');
    expect(slowProduct.recommendation).toMatch(/before reordering/);
  });

  it('flags unavailable stock after sales and losses estimated from current cost', () => {
    const [result] = assessRetailProductRisks([
      product({ currentStock: 0, reorderLevel: 0, costPrice: 12, revenue: 400, unitsSold: 40 }),
    ], 30);

    expect(result.riskLevel).toBe('high');
    expect(result.riskReasons).toContain('Recorded sales in this period, but no stock is currently available.');
    expect(result.estimatedGrossProfit).toBe(-80);
    expect(result.riskReasons).toContain('Estimated sales revenue is below cost at the currently recorded unit cost.');
  });
});

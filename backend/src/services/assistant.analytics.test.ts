import { buildReorderSuggestions, buildSalesForecast, nextScheduledAt, startOfUtcWeek, unusualAmountThreshold } from './assistant.analytics';

describe('assistant analytics', () => {
  it('builds a four-week forecast and reports data coverage', () => {
    const currentWeek = new Date('2026-11-09T00:00:00.000Z');
    const history = Array.from({ length: 12 }, (_, index) => {
      const weekStart = new Date(currentWeek.getTime() - (12 - index) * 7 * 24 * 60 * 60 * 1000)
        .toISOString().slice(0, 10);
      return { weekStart, sales: 100 + index * 10, collections: 80 + index * 8, count: 1 };
    });

    const result = buildSalesForecast(history, currentWeek, 1_320, 1_650);

    expect(result.history).toHaveLength(12);
    expect(result.forecast).toHaveLength(4);
    expect(result.forecast[0].weekStart).toBe('2026-11-09');
    expect(result.forecast[0].sales).toBeGreaterThan(result.history[11].sales);
    expect(result.forecast[0].collections).toBe(result.forecast[0].sales * 0.8);
    expect(result.confidence).toBe('high');
  });

  it('uses UTC Monday boundaries and clamps monthly schedules to month end', () => {
    expect(startOfUtcWeek(new Date('2026-11-11T12:00:00.000Z')).toISOString()).toBe('2026-11-09T00:00:00.000Z');
    expect(nextScheduledAt('monthly', new Date('2026-01-31T09:00:00.000Z')).toISOString()).toBe('2026-02-28T09:00:00.000Z');
  });

  it('does not label small or incomplete samples as unusual', () => {
    expect(unusualAmountThreshold(19, 100, 10)).toBeNull();
    expect(unusualAmountThreshold(25, null, 10)).toBeNull();
    expect(unusualAmountThreshold(25, 100, 10)).toBe(130);
  });

  it('builds reorder suggestions based on current stock and projected demand', () => {
    const suggestions = buildReorderSuggestions([
      { productId: 1, productName: 'Desk Lamp', sku: 'SKU-001', currentStock: 6, reorderLevel: 10, averageDailySales: 2 },
      { productId: 2, productName: 'Notebook', sku: 'SKU-002', currentStock: 10, reorderLevel: 12, averageDailySales: 0.8 },
    ]);

    expect(suggestions).toHaveLength(2);
    expect(suggestions[0]).toMatchObject({ productId: 1, suggestedOrderQty: 8, urgency: 'medium' });
    expect(suggestions[1].productId).toBe(2);
    expect(suggestions[1].suggestedOrderQty).toBeGreaterThan(0);
  });
});

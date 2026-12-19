import api, { getCached } from './api';
import type { ApiResponse, DashboardMetrics } from '../types';

export const dashboardService = {
  async getMetrics(): Promise<DashboardMetrics> {
    const response = await api.get<ApiResponse<DashboardMetrics>>('/reports/dashboard');
    return response.data.data;
  },

  async getIntelligence(days: 7 | 30 | 90 | 365, categoryId?: number, productId?: number) {
    const key = `/dashboard/intelligence:${days}:${categoryId ?? 'all'}:${productId ?? 'all'}`;
    return getCached(key, async () => {
      const params = new URLSearchParams({ days: String(days) });
      if (categoryId) params.set('categoryId', String(categoryId));
      if (productId) params.set('productId', String(productId));
      const response = await api.get<ApiResponse<{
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
        previousPeriod: {
          salesRevenue: number;
          purchases: number;
          operatingExpenses: number;
        };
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
      }>>(`/dashboard/intelligence?${params}`);
      return response.data.data;
    });
  },
};

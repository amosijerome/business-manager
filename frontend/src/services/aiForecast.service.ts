import api, { getCached } from './api';
import type { ApiResponse } from '../types';

export interface AiForecastResult {
  available: boolean;
  reason: string | null;
  method: string | null;
  granularity?: 'daily' | 'weekly';
  horizon_days?: number;
  metrics: {
    mae: number;
    rmse: number;
    mape_percent: number;
    evaluation: string;
  } | null;
  confidence?: string;
  forecasts: Array<{
    date: string;
    sales: number;
    lower_bound: number;
    upper_bound: number;
  }>;
  history: Array<{ date: string; sales: number }>;
  limitations?: string[];
}

export const aiForecastService = {
  async forecast(horizonDays: 7 | 30 | 90 | 180, granularity: 'daily' | 'weekly' = 'weekly') {
    return getCached(`/analytics/ai/forecast:${horizonDays}:${granularity}`, async () => {
      const response = await api.post<ApiResponse<AiForecastResult>>('/analytics/ai/forecast', {
        horizonDays,
        granularity,
      });
      return response.data.data;
    }, 30000);
  },

  async profitLoss(horizonDays: 7 | 30 | 90 | 180, historyDays: 30 | 90 | 365 = 90) {
    return getCached(`/analytics/profit-loss-forecast:${horizonDays}:${historyDays}`, async () => {
      const response = await api.post<ApiResponse<{
      horizonDays: number;
      historyDays: number;
      baseline: Record<string, number | null>;
      forecast: {
        available: boolean;
        method: string;
        modelMethod: string | null;
        metrics: Record<string, number> | null;
        expectedSalesRevenue: number | null;
        expectedCostOfGoodsSold: number | null;
        expectedGrossProfit: number | null;
        expectedOperatingExpenses: number | null;
        expectedNetProfit: number | null;
        potentialLoss: number;
        periodForecasts: Array<{ date: string; sales: number; lower_bound: number; upper_bound: number }>;
        reason: string | null;
        limitations: string[];
      };
      }>>('/analytics/profit-loss-forecast', { horizonDays, historyDays });
      return response.data.data;
    }, 30000);
  },
};
